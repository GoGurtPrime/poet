import JSZip from 'jszip';
import { FONTS } from '@/core/fonts';
import { entityDisplay } from '@/core/richdoc';
import type { Id, RichMark, RichNode } from '@/core/types';
import { trimBlocks } from './html';
import { chaptersOf, coverInfo, esc, num, safeColor, safeHref, type ExportSource, type MediaBytes } from './model';

/**
 * A minimal but real Word document (Office Open XML). Paragraph and run
 * formatting map onto Word's own properties; headings use heading styles so
 * Word's navigation pane and table of contents work; footnotes are real
 * footnotes; images are embedded inline.
 */

export interface DocxOptions {
  titlePage: boolean;
  numberChapters: boolean;
  pageNumbers: boolean;
  sections: 'breaks' | 'titles';
}

export const DEFAULT_DOCX_OPTIONS: DocxOptions = { titlePage: true, numberChapters: true, pageNumbers: true, sections: 'breaks' };

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const GENERIC_TITLE = /^(chapter|page|text|note|untitled)(\s+\d+)?$/i;

const twips = (pt: number) => Math.round(pt * 20);
const mmTwips = (mm: number) => Math.round((mm * 1440) / 25.4);
const EMU_PER_MM = 36000;

/** A colour as RRGGBB, or null when it can't be expressed that simply. */
export function hexColor(c: unknown): string | null {
  const v = safeColor(c);
  if (!v) return null;
  let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v);
  if (m) return m[1].toUpperCase();
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/i.exec(v);
  if (m) return (m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(v);
  if (m) return [m[1], m[2], m[3]].map((x) => Math.min(255, +x).toString(16).padStart(2, '0')).join('').toUpperCase();
  return null;
}

const fontName = (id: unknown) => (FONTS.find((f) => f.id === id) ?? FONTS[0]).label;

interface State {
  src: ExportSource;
  media: MediaBytes;
  rels: { id: string; type: string; target: string; external?: boolean }[];
  footnotes: string[];
  nums: { numId: number; abstract: 0 | 1; start: number }[];
  images: Map<Id, { rId: string; path: string }>;
  drawingId: number;
  zip: JSZip;
  fontSizePt: number;
  indentEm: number;
  textWidthMm: number;
}

function rel(st: State, type: string, target: string, external = false): string {
  const id = `rId${st.rels.length + 1}`;
  st.rels.push({ id, type, target, external });
  return id;
}

/* ----------------------------- runs -------------------------------- */

function rPr(marks: RichMark[] | undefined, style?: string): string {
  const has = (t: string) => marks?.some((m) => m.type === t);
  const ts = marks?.find((m) => m.type === 'textStyle')?.attrs ?? {};
  const hl = marks?.find((m) => m.type === 'highlight');
  let out = '';
  // Children in schema order.
  if (style) out += `<w:rStyle w:val="${style}"/>`;
  if (typeof ts.fontFamily === 'string' && ts.fontFamily) {
    const f = esc(fontName(ts.fontFamily));
    out += `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>`;
  }
  if (has('bold')) out += '<w:b/>';
  if (has('italic')) out += '<w:i/>';
  if (ts.smallCaps) out += '<w:smallCaps/>';
  if (has('strike')) out += '<w:strike/>';
  const color = hexColor(ts.color);
  if (color) out += `<w:color w:val="${color}"/>`;
  const ls = num(ts.letterSpacingEm);
  const size = num(ts.fontSizePt);
  if (ls != null) out += `<w:spacing w:val="${twips(ls * (size ?? 12))}"/>`;
  if (size != null && size > 0) out += `<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>`;
  if (has('underline')) out += '<w:u w:val="single"/>';
  if (hl) out += `<w:shd w:val="clear" w:color="auto" w:fill="${hexColor(hl.attrs?.color) ?? 'FBEAA0'}"/>`;
  if (has('superscript')) out += '<w:vertAlign w:val="superscript"/>';
  else if (has('subscript')) out += '<w:vertAlign w:val="subscript"/>';
  return out ? `<w:rPr>${out}</w:rPr>` : '';
}

const textRun = (text: string, props: string) => {
  // Tabs and line breaks inside text become their own elements.
  const parts = text.split(/(\t|\n)/);
  const body = parts
    .map((p) => (p === '\t' ? '<w:tab/>' : p === '\n' ? '<w:br/>' : p ? `<w:t xml:space="preserve">${esc(p)}</w:t>` : ''))
    .join('');
  return body ? `<w:r>${props}${body}</w:r>` : '';
};

function runs(nodes: RichNode[] | undefined, st: State): string {
  let out = '';
  for (const n of nodes ?? []) {
    if (n.type === 'text' || n.type === 'entityRef') {
      const text = n.type === 'text' ? (n.text ?? '') : entityDisplay(st.src.entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback);
      const link = n.marks?.find((m) => m.type === 'link');
      const href = link ? safeHref(link.attrs?.href) : null;
      if (href && !href.startsWith('#')) {
        const id = rel(st, `${REL}/hyperlink`, href, true);
        out += `<w:hyperlink r:id="${id}">${textRun(text, rPr(n.marks, 'Hyperlink'))}</w:hyperlink>`;
      } else out += textRun(text, rPr(n.marks));
    } else if (n.type === 'hardBreak') out += '<w:r><w:br/></w:r>';
    else if (n.type === 'footnote') {
      const id = st.footnotes.length + 1;
      st.footnotes.push(
        `<w:footnote w:id="${id}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${textRun(
          ' ' + String(n.attrs?.text ?? ''),
          '',
        )}</w:p></w:footnote>`,
      );
      out += `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
    } else if (n.content) out += runs(n.content, st);
  }
  return out;
}

/* ----------------------------- paragraphs -------------------------- */

interface PCtx {
  style?: string;
  /** List membership of the next paragraph. */
  list?: { numId: number; level: number; first: boolean };
  /** Left indent added by enclosing lists, in twips. */
  indentTw: number;
  /** No first-line indent (after a heading or break). */
  noIndent: { value: boolean };
}

const JC: Record<string, string> = { left: 'left', center: 'center', right: 'right', justify: 'both' };

function para(pPrInner: string, content: string): string {
  return `<w:p>${pPrInner ? `<w:pPr>${pPrInner}</w:pPr>` : ''}${content}</w:p>`;
}

function blocks(nodes: RichNode[] | undefined, st: State, c: PCtx): string {
  return (nodes ?? []).map((n) => block(n, st, c)).join('');
}

function block(n: RichNode, st: State, c: PCtx): string {
  const a = n.attrs ?? {};
  switch (n.type) {
    case 'paragraph': {
      let p = '';
      if (c.style) p += `<w:pStyle w:val="${c.style}"/>`;
      const numbered = !!c.list?.first;
      if (c.list && numbered) {
        p += `<w:numPr><w:ilvl w:val="${c.list.level}"/><w:numId w:val="${c.list.numId}"/></w:numPr>`;
        c.list.first = false;
      }
      const before = num(a.spaceBeforePt);
      const after = num(a.spaceAfterPt);
      const lh = num(a.lineHeight);
      if (before != null || after != null || lh != null) {
        p += `<w:spacing${before != null ? ` w:before="${twips(before)}"` : ''}${after != null ? ` w:after="${twips(after)}"` : ''}${
          lh != null ? ` w:line="${Math.round(lh * 240)}" w:lineRule="auto"` : ''
        }/>`;
      }
      const blockIndent = num(a.indent);
      let leftTw = c.indentTw + (blockIndent ? Math.round(blockIndent * 1.5 * st.fontSizePt * 20) : 0);
      let first: number | null = null;
      if (a.firstLine === 'none' || c.noIndent.value || c.style === 'Quote') first = 0;
      if (a.firstLine === 'indent') first = Math.round(st.indentEm * st.fontSizePt * 20);
      if (c.list) {
        // The numbering supplies the hanging indent of the first paragraph;
        // later paragraphs of the item line up with its text.
        if (numbered) {
          leftTw = 0;
          first = null;
        } else {
          leftTw += 720 * (c.list.level + 1);
          first = 0;
        }
      }
      if (leftTw || first != null) p += `<w:ind${leftTw ? ` w:left="${leftTw}"` : ''}${first != null ? ` w:firstLine="${first}"` : ''}/>`;
      if (JC[a.textAlign]) p += `<w:jc w:val="${JC[a.textAlign]}"/>`;
      const body = runs(n.content, st);
      c.noIndent.value = false;
      return para(p, body);
    }
    case 'heading': {
      const level = Math.max(1, Math.min(4, Math.round(num(a.level) ?? 1))) + 1;
      c.noIndent.value = true;
      return para(`<w:pStyle w:val="Heading${level}"/>${JC[a.textAlign] ? `<w:jc w:val="${JC[a.textAlign]}"/>` : ''}`, runs(n.content, st));
    }
    case 'blockquote':
      return blocks(n.content, st, { ...c, style: 'Quote' });
    case 'bulletList':
    case 'orderedList': {
      const level = c.list ? c.list.level + 1 : 0;
      let numId = 1;
      if (n.type === 'orderedList') {
        numId = st.nums.length + 2;
        st.nums.push({ numId, abstract: 1, start: Math.round(num(a.start) ?? 1) });
      }
      return (n.content ?? [])
        .map((li) => blocks(li.content, st, { ...c, list: { numId, level: Math.min(8, level), first: true }, indentTw: c.indentTw }))
        .join('');
    }
    case 'listItem':
      return blocks(n.content, st, c);
    case 'horizontalRule':
      c.noIndent.value = true;
      return para('<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr><w:ind w:left="3600" w:right="3600"/>', '');
    case 'pageBreak':
      c.noIndent.value = true;
      return para('', '<w:r><w:br w:type="page"/></w:r>');
    case 'image': {
      const caption = typeof a.caption === 'string' ? a.caption.trim() : '';
      const img = image(st, a.mediaId, num(a.widthPct) ?? 100, String(a.alt ?? caption));
      const align = String(a.align ?? 'center');
      const jc = align.includes('left') ? 'left' : align.includes('right') ? 'right' : 'center';
      c.noIndent.value = true;
      let out = img ? para(`<w:keepNext/><w:jc w:val="${jc}"/>`, img) : caption ? para('<w:pStyle w:val="Caption"/>', textRun(`[Image: ${caption}]`, '')) : '';
      if (img && caption) out += para(`<w:pStyle w:val="Caption"/><w:jc w:val="${jc}"/>`, textRun(caption, ''));
      return out;
    }
    case 'audio': {
      const title = (typeof a.title === 'string' && a.title.trim()) || st.src.manifest.media[a.mediaId]?.name || 'Audio';
      c.noIndent.value = true;
      return para('<w:pStyle w:val="Caption"/>', textRun(`Audio: ${title}`, ''));
    }
    case 'columns':
    case 'column':
      return blocks(n.content, st, c);
    default:
      return n.content ? blocks(n.content, st, c) : '';
  }
}

const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/bmp': 'bmp' };

function image(st: State, mediaId: Id, widthPct: number, alt: string): string | null {
  const f = st.media[mediaId];
  if (!f || !IMAGE_EXT[f.asset.mime]) return null;
  let entry = st.images.get(mediaId);
  if (!entry) {
    const path = `media/image${st.images.size + 1}.${IMAGE_EXT[f.asset.mime]}`;
    st.zip.file(`word/${path}`, f.bytes);
    entry = { rId: rel(st, `${REL}/image`, path), path };
    st.images.set(mediaId, entry);
  }
  const wMm = (st.textWidthMm * Math.max(10, Math.min(100, widthPct))) / 100;
  const ratio = f.asset.width && f.asset.height ? f.asset.height / f.asset.width : 0.66;
  const cx = Math.round(wMm * EMU_PER_MM);
  const cy = Math.round(wMm * ratio * EMU_PER_MM);
  const id = ++st.drawingId;
  return (
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(alt)}"/>` +
    '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
    `<pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(entry.path.split('/').pop()!)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${entry.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  );
}

/* ----------------------------- package parts ----------------------- */

function stylesXml(src: ExportSource): string {
  const L = src.manifest.layout;
  const f = esc(fontName(L.fontFamily));
  const sz = Math.round(L.fontSizePt * 2);
  const line = Math.round(L.lineHeight * 240);
  const heading = (n: number, size: number, extra = '') =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>` +
    `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${n === 1 ? 0 : 360}" w:after="${n === 1 ? 720 : 160}" w:line="276" w:lineRule="auto"/><w:ind w:firstLine="0"/>${
      n === 1 ? '<w:jc w:val="center"/>' : '<w:jc w:val="left"/>'
    }<w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr>${extra}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  return (
    XML_HEAD +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:after="${twips(L.paragraphSpacingPt)}" w:line="${line}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:widowControl/>${
      L.firstLineIndentEm ? `<w:ind w:firstLine="${Math.round(L.firstLineIndentEm * L.fontSizePt * 20)}"/>` : ''
    }${L.justify ? '<w:jc w:val="both"/>' : ''}</w:pPr></w:style>` +
    `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>` +
    heading(1, Math.round(L.fontSizePt * 3.6)) +
    heading(2, Math.round(L.fontSizePt * 2.7), '<w:b/>') +
    heading(3, Math.round(L.fontSizePt * 2.35), '<w:b/>') +
    heading(4, Math.round(L.fontSizePt * 2.1), '<w:i/>') +
    heading(5, Math.round(L.fontSizePt * 2), '<w:smallCaps/>') +
    `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="2400" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="${Math.round(
      L.fontSizePt * 5,
    )}"/><w:szCs w:val="${Math.round(L.fontSizePt * 5)}"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="${Math.round(
      L.fontSizePt * 2.6,
    )}"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="Author"><w:name w:val="Author"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="1200"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:smallCaps/><w:sz w:val="${Math.round(
      L.fontSizePt * 2.4,
    )}"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="ChapterLabel"><w:name w:val="Chapter Label"/><w:basedOn w:val="Normal"/><w:next w:val="Heading1"/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:spacing w:before="1800" w:after="200"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:smallCaps/><w:spacing w:val="40"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="SceneBreak"><w:name w:val="Scene Break"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="120" w:after="120"/><w:ind w:left="720" w:right="720" w:firstLine="0"/></w:pPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="200"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="${Math.round(
      L.fontSizePt * 1.7,
    )}"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="${Math.round(
      L.fontSizePt * 1.6,
    )}"/></w:rPr></w:style>` +
    `<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>` +
    `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>` +
    '</w:styles>'
  );
}

function numberingXml(st: State): string {
  const lvls = (bullet: boolean) =>
    Array.from({ length: 9 }, (_, i) => {
      const text = bullet ? ['•', '◦', '▪'][i % 3] : `%${i + 1}.`;
      return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3]}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${
        720 * (i + 1)
      }" w:hanging="360"/></w:pPr></w:lvl>`;
    }).join('');
  return (
    XML_HEAD +
    '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(true)}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(false)}</w:abstractNum>` +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
    st.nums
      .map((n) => `<w:num w:numId="${n.numId}"><w:abstractNumId w:val="${n.abstract}"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="${n.start}"/></w:lvlOverride></w:num>`)
      .join('') +
    '</w:numbering>'
  );
}

/** Build a .docx. `media` holds the bytes of images to embed. */
export async function buildDocx(src: ExportSource, opts: DocxOptions, media: MediaBytes, now = new Date()): Promise<Blob> {
  const m = src.manifest;
  const L = m.layout;
  const info = coverInfo(m);
  const zip = new JSZip();
  const st: State = {
    src,
    media,
    rels: [],
    footnotes: [],
    nums: [],
    images: new Map(),
    drawingId: 0,
    zip,
    fontSizePt: L.fontSizePt,
    indentEm: L.firstLineIndentEm,
    textWidthMm: L.widthMm - L.marginMm.left - L.marginMm.right,
  };
  rel(st, `${REL}/styles`, 'styles.xml');
  rel(st, `${REL}/settings`, 'settings.xml');
  rel(st, `${REL}/footnotes`, 'footnotes.xml');
  rel(st, `${REL}/numbering`, 'numbering.xml');
  const footerId = opts.pageNumbers ? rel(st, `${REL}/footer`, 'footer1.xml') : null;

  let body = '';
  if (opts.titlePage) {
    body += para('<w:pStyle w:val="Title"/>', textRun(info.title, ''));
    if (info.subtitle) body += para('<w:pStyle w:val="Subtitle"/>', textRun(info.subtitle, ''));
    if (info.author) body += para('<w:pStyle w:val="Author"/>', textRun(info.author, ''));
  }
  chaptersOf(src).forEach((ch, idx) => {
    const title = ch.page.title.trim();
    const generic = !title || GENERIC_TITLE.test(title);
    const label = opts.numberChapters ? `Chapter ${ch.number}` : '';
    const breakBefore = idx > 0 || opts.titlePage;
    if (label && !generic) {
      body += para(`<w:pStyle w:val="ChapterLabel"/>${breakBefore ? '' : '<w:pageBreakBefore w:val="0"/>'}`, textRun(label, ''));
      body += para('<w:pStyle w:val="Heading1"/>', textRun(title, ''));
    } else {
      body += para(`<w:pStyle w:val="Heading1"/>${breakBefore ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="1800"/>`, textRun(generic ? label || title || `Chapter ${ch.number}` : title, ''));
    }
    const c: PCtx = { indentTw: 0, noIndent: { value: true } };
    [ch.page, ...ch.sections].forEach((page, i) => {
      if (i > 0) {
        c.noIndent.value = true;
        if (opts.sections === 'titles' && page.title.trim()) body += para(`<w:pStyle w:val="Heading${page.depth === 2 ? 3 : 2}"/>`, textRun(page.title.trim(), ''));
        else body += para('<w:pStyle w:val="SceneBreak"/>', textRun('⁂', ''));
      }
      body += blocks(trimBlocks(page.content.content), st, c);
    });
  });

  const M = L.marginMm;
  const sectPr =
    `<w:sectPr>${footerId ? `<w:footerReference w:type="default" r:id="${footerId}"/>` : ''}` +
    `<w:pgSz w:w="${mmTwips(L.widthMm)}" w:h="${mmTwips(L.heightMm)}"${L.widthMm > L.heightMm ? ' w:orient="landscape"' : ''}/>` +
    `<w:pgMar w:top="${mmTwips(M.top)}" w:right="${mmTwips(M.right)}" w:bottom="${mmTwips(M.bottom)}" w:left="${mmTwips(M.left)}" w:header="${mmTwips(M.top / 2)}" w:footer="${mmTwips(
      M.bottom / 2,
    )}" w:gutter="0"/>` +
    `${opts.titlePage && footerId ? '<w:titlePg/>' : ''}</w:sectPr>`;

  zip.file('word/document.xml', `${XML_HEAD}<w:document ${NS}><w:body>${body}${sectPr}</w:body></w:document>`);
  zip.file('word/styles.xml', stylesXml(src));
  zip.file('word/numbering.xml', numberingXml(st));
  zip.file(
    'word/settings.xml',
    `${XML_HEAD}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/>${
      L.hyphenate ? '<w:autoHyphenation/>' : ''
    }<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  );
  zip.file(
    'word/footnotes.xml',
    `${XML_HEAD}<w:footnotes ${NS}>` +
      '<w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote>' +
      '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>' +
      st.footnotes.join('') +
      '</w:footnotes>',
  );
  if (footerId) {
    zip.file(
      'word/footer1.xml',
      `${XML_HEAD}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`,
    );
  }
  zip.file(
    'word/_rels/document.xml.rels',
    `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${st.rels
      .map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`)
      .join('')}</Relationships>`,
  );
  zip.file(
    '_rels/.rels',
    `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/>` +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '</Relationships>',
  );
  const iso = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  zip.file(
    'docProps/core.xml',
    `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${esc(info.title)}</dc:title>${info.author ? `<dc:creator>${esc(info.author)}</dc:creator>` : ''}` +
      `<dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`,
  );
  const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  zip.file(
    '[Content_Types].xml',
    `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/>' +
      `<Override PartName="/word/document.xml" ContentType="${WML}.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="${WML}.styles+xml"/>` +
      `<Override PartName="/word/settings.xml" ContentType="${WML}.settings+xml"/>` +
      `<Override PartName="/word/numbering.xml" ContentType="${WML}.numbering+xml"/>` +
      `<Override PartName="/word/footnotes.xml" ContentType="${WML}.footnotes+xml"/>` +
      (footerId ? `<Override PartName="/word/footer1.xml" ContentType="${WML}.footer+xml"/>` : '') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '</Types>',
  );

  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
