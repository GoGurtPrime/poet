import { fontCss } from '@/core/fonts';
import { entityDisplay } from '@/core/richdoc';
import type { Entity, Id, MediaAsset, RichMark, RichNode } from '@/core/types';
import { esc, num, safeColor, safeHref } from './model';

/**
 * Rich text (docs/FORMAT.md) to HTML. The markup is also well-formed XHTML
 * (void elements self-closed, everything escaped) so EPUB uses it as is.
 */

export interface Note {
  n: number;
  text: string;
  /** Element id of the reference in the text. */
  refId: string;
  /** Element id of the note itself. */
  noteId: string;
  /** File the note lives in (EPUB), for links across files. Empty for same file. */
  file?: string;
}

export interface HtmlContext {
  entities: Record<Id, Entity>;
  media: Record<Id, MediaAsset>;
  /** URL for a media file (data URL, package path, ...), or null to leave it out. */
  mediaSrc(id: Id): string | null;
  /** Called for each footnote in document order; returns the note's number and ids. */
  addNote(text: string): Note;
  /** Write EPUB semantics (epub:type) on note references. */
  epub?: boolean;
  /** CSS value for a first-line indent that follows the layout. */
  indentCss: string;
  /** How audio appears: a player element, or a printed note. */
  audio: 'player' | 'note';
}

/** A note collector that numbers from 1 and makes ids with a prefix. */
export function noteCollector(prefix: string, start = 1, file = '') {
  const notes: Note[] = [];
  let n = start - 1;
  const add = (text: string): Note => {
    n++;
    const note = { n, text, refId: `${prefix}ref-${n}`, noteId: `${prefix}note-${n}`, file };
    notes.push(note);
    return note;
  };
  return { notes, add, get next() {
    return n + 1;
  } };
}

const ALIGN = new Set(['left', 'center', 'right', 'justify']);

/** Inline style for a paragraph's attributes. */
export function paragraphStyle(attrs: Record<string, any> | undefined, indentCss: string): string {
  const a = attrs ?? {};
  const s: string[] = [];
  if (ALIGN.has(a.textAlign)) s.push(`text-align:${a.textAlign}`);
  const lh = num(a.lineHeight);
  if (lh != null && lh > 0) s.push(`line-height:${lh}`);
  const indent = num(a.indent);
  if (indent != null && indent > 0) s.push(`margin-left:${Math.min(8, Math.round(indent)) * 1.5}em`);
  if (a.firstLine === 'none') s.push('text-indent:0');
  else if (a.firstLine === 'indent') s.push(`text-indent:${indentCss}`);
  const before = num(a.spaceBeforePt);
  if (before != null) s.push(`margin-top:${before}pt`);
  const after = num(a.spaceAfterPt);
  if (after != null) s.push(`margin-bottom:${after}pt`);
  return s.join(';');
}

const styleAttr = (s: string) => (s ? ` style="${esc(s)}"` : '');

/** Opening and closing tags for one mark. */
function markTags(m: RichMark): [string, string] {
  const a = m.attrs ?? {};
  switch (m.type) {
    case 'bold':
      return ['<strong>', '</strong>'];
    case 'italic':
      return ['<em>', '</em>'];
    case 'underline':
      return ['<u>', '</u>'];
    case 'strike':
      return ['<s>', '</s>'];
    case 'superscript':
      return ['<sup>', '</sup>'];
    case 'subscript':
      return ['<sub>', '</sub>'];
    case 'link': {
      const href = safeHref(a.href);
      return href ? [`<a href="${esc(href)}">`, '</a>'] : ['', ''];
    }
    case 'highlight': {
      const c = safeColor(a.color) ?? '#fbeaa0';
      return [`<mark style="background-color:${esc(c)}">`, '</mark>'];
    }
    case 'textStyle': {
      const s = textStyleCss(a);
      return s ? [`<span style="${esc(s)}">`, '</span>'] : ['', ''];
    }
    default:
      return ['', ''];
  }
}

export function textStyleCss(a: Record<string, any>): string {
  const s: string[] = [];
  if (typeof a.fontFamily === 'string' && a.fontFamily) s.push(`font-family:${fontCss(a.fontFamily)}`);
  const size = num(a.fontSizePt);
  if (size != null && size > 0) s.push(`font-size:${size}pt`);
  const color = safeColor(a.color);
  if (color) s.push(`color:${color}`);
  const ls = num(a.letterSpacingEm);
  if (ls != null) s.push(`letter-spacing:${ls}em`);
  if (a.smallCaps) s.push('font-variant:small-caps');
  return s.join(';');
}

// Outermost first, so links wrap styled text and not the other way round.
const MARK_ORDER = ['link', 'textStyle', 'highlight', 'bold', 'italic', 'underline', 'strike', 'superscript', 'subscript'];
const markRank = (m: RichMark) => {
  const i = MARK_ORDER.indexOf(m.type);
  return i < 0 ? 99 : i;
};

function wrapMarks(inner: string, marks: RichMark[] | undefined): string {
  if (!marks?.length) return inner;
  const sorted = [...marks].sort((a, b) => markRank(a) - markRank(b));
  let open = '';
  let close = '';
  for (const m of sorted) {
    const [o, c] = markTags(m);
    open += o;
    close = c + close;
  }
  return open + inner + close;
}

export function renderInline(nodes: RichNode[] | undefined, ctx: HtmlContext): string {
  let out = '';
  for (const n of nodes ?? []) {
    switch (n.type) {
      case 'text':
        out += wrapMarks(esc(n.text ?? ''), n.marks);
        break;
      case 'hardBreak':
        out += '<br/>';
        break;
      case 'entityRef':
        out += wrapMarks(esc(entityDisplay(ctx.entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback)), n.marks);
        break;
      case 'footnote': {
        const note = ctx.addNote(String(n.attrs?.text ?? ''));
        const href = `${note.file ?? ''}#${note.noteId}`;
        out += ctx.epub
          ? `<sup><a class="noteref" epub:type="noteref" role="doc-noteref" id="${note.refId}" href="${esc(href)}">${note.n}</a></sup>`
          : `<sup class="noteref"><a id="${note.refId}" href="${esc(href)}">${note.n}</a></sup>`;
        break;
      }
      default:
        if (n.content) out += renderInline(n.content, ctx);
        else if (n.text) out += esc(n.text);
    }
  }
  return out;
}

const IMG_ALIGN = new Set(['left', 'center', 'right', 'float-left', 'float-right']);

function figureStyle(attrs: Record<string, any>): string {
  const pct = Math.max(10, Math.min(100, num(attrs.widthPct) ?? 100));
  const align = IMG_ALIGN.has(attrs.align) ? attrs.align : 'center';
  const s = [`width:${pct}%`];
  if (align === 'center') s.push('margin-left:auto', 'margin-right:auto');
  else if (align === 'left') s.push('margin-left:0', 'margin-right:auto');
  else if (align === 'right') s.push('margin-left:auto', 'margin-right:0');
  else if (align === 'float-left') s.push('float:left', 'margin:0.2em 1.2em 0.6em 0');
  else s.push('float:right', 'margin:0.2em 0 0.6em 1.2em');
  return s.join(';');
}

/** Drop empty paragraphs at the start and end of a document. */
export function trimBlocks(nodes: RichNode[] | undefined): RichNode[] {
  const list = [...(nodes ?? [])];
  const empty = (n: RichNode | undefined) => !!n && n.type === 'paragraph' && !n.content?.length;
  while (empty(list[0])) list.shift();
  while (empty(list[list.length - 1])) list.pop();
  return list;
}

export function renderBlocks(nodes: RichNode[] | undefined, ctx: HtmlContext): string {
  let out = '';
  for (const n of nodes ?? []) out += renderBlock(n, ctx);
  return out;
}

function renderBlock(n: RichNode, ctx: HtmlContext): string {
  const a = n.attrs ?? {};
  switch (n.type) {
    case 'paragraph': {
      const inner = renderInline(n.content, ctx);
      return `<p${styleAttr(paragraphStyle(a, ctx.indentCss))}>${inner || '&#160;'}</p>\n`;
    }
    case 'heading': {
      // h1 is the chapter title; headings inside a page start at h2.
      const level = Math.max(1, Math.min(4, Math.round(num(a.level) ?? 1))) + 1;
      const s = ALIGN.has(a.textAlign) ? `text-align:${a.textAlign}` : '';
      return `<h${level} class="h"${styleAttr(s)}>${renderInline(n.content, ctx)}</h${level}>\n`;
    }
    case 'blockquote':
      return `<blockquote>\n${renderBlocks(n.content, ctx)}</blockquote>\n`;
    case 'bulletList':
      return `<ul>\n${renderBlocks(n.content, ctx)}</ul>\n`;
    case 'orderedList': {
      const start = Math.round(num(a.start) ?? 1);
      return `<ol${start !== 1 ? ` start="${start}"` : ''}>\n${renderBlocks(n.content, ctx)}</ol>\n`;
    }
    case 'listItem':
      return `<li>${renderBlocks(n.content, ctx)}</li>\n`;
    case 'horizontalRule':
      return '<hr/>\n';
    case 'pageBreak':
      return '<div class="page-break"></div>\n';
    case 'image': {
      const id = a.mediaId as Id;
      const src = id ? ctx.mediaSrc(id) : null;
      const caption = typeof a.caption === 'string' && a.caption.trim() ? a.caption.trim() : '';
      if (!src) return caption ? `<p class="missing-media">[${esc(caption)}]</p>\n` : '';
      const asset = ctx.media[id];
      const dims = asset?.width && asset?.height ? ` width="${asset.width}" height="${asset.height}"` : '';
      return (
        `<figure class="figure"${styleAttr(figureStyle(a))}>` +
        `<img src="${esc(src)}" alt="${esc(a.alt ?? caption)}"${dims}/>` +
        (caption ? `<figcaption>${esc(caption)}</figcaption>` : '') +
        '</figure>\n'
      );
    }
    case 'audio': {
      const id = a.mediaId as Id;
      const title = (typeof a.title === 'string' && a.title.trim()) || ctx.media[id]?.name || 'Audio';
      const src = id ? ctx.mediaSrc(id) : null;
      const label = `<span class="audio-label">Audio: ${esc(title)}</span>`;
      if (ctx.audio === 'note' || !src) return `<p class="audio">${label}</p>\n`;
      const type = ctx.media[id]?.mime ? ` type="${esc(ctx.media[id].mime)}"` : '';
      return `<figure class="audio"><audio controls="controls" preload="none"><source src="${esc(src)}"${type}/>${label}</audio><figcaption>${label}</figcaption></figure>\n`;
    }
    case 'columns': {
      const count = a.count === 3 ? 3 : 2;
      return `<div class="columns" style="display:grid;grid-template-columns:repeat(${count},minmax(0,1fr));column-gap:1.5em">\n${renderBlocks(n.content, ctx)}</div>\n`;
    }
    case 'column':
      return `<div class="column">\n${renderBlocks(n.content, ctx)}</div>\n`;
    default:
      // Unknown block: keep its text rather than losing it.
      if (n.content?.length) {
        const inline = n.content.every((c) => c.type === 'text' || c.type === 'hardBreak' || c.type === 'entityRef' || c.type === 'footnote');
        return inline ? `<p>${renderInline(n.content, ctx)}</p>\n` : renderBlocks(n.content, ctx);
      }
      return '';
  }
}

/** A footnote list. `backrefs` links each number back to its reference. */
export function renderNotes(notes: Note[], opts: { epub?: boolean; refFile?: (n: Note) => string } = {}): string {
  if (!notes.length) return '';
  if (opts.epub) {
    return notes
      .map(
        (n) =>
          `<aside class="footnote" epub:type="footnote" role="doc-footnote" id="${n.noteId}"><p><a href="${esc((opts.refFile?.(n) ?? '') + '#' + n.refId)}">${n.n}.</a> ${esc(n.text)}</p></aside>\n`,
      )
      .join('');
  }
  return (
    '<div class="notes-list">\n' +
    notes.map((n) => `<p class="note" id="${n.noteId}"><a class="note-num" href="#${n.refId}">${n.n}.</a> ${esc(n.text)}</p>\n`).join('') +
    '</div>\n'
  );
}
