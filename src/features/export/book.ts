import { fontCss } from '@/core/fonts';
import { docText } from '@/core/richdoc';
import type { Id, Page, PageLayout } from '@/core/types';
import { resolveLayout } from '@/core/units';
import { noteCollector, renderBlocks, renderNotes, trimBlocks, type HtmlContext, type Note } from './html';
import { blankLineParagraphs, chaptersOf, coverInfo, esc, type Chapter, type ExportSource } from './model';

/**
 * The book: one HTML document laid out for print with CSS paged media. The
 * browser's print dialog turns it into a PDF. The same builder makes a
 * self-contained .html file and a paged preview.
 */

export interface BookOptions {
  covers: boolean;
  titlePage: boolean;
  copyright: boolean;
  copyrightText: string;
  contents: boolean;
  pageNumbers: boolean;
  /** Chapters start on a right-hand (odd) page. */
  rightHandChapters: boolean;
  /** Show "Chapter 1" above each chapter title. */
  numberChapters: boolean;
  /** Notes at the end of each chapter, or all together at the end of the book. */
  footnotes: 'chapter' | 'book';
  /** How pages nested in a chapter begin: a centred break, or their own title. */
  sections: 'breaks' | 'titles';
  /** BCP 47 language tag; drives hyphenation. */
  language: string;
}

export const DEFAULT_BOOK_OPTIONS: BookOptions = {
  covers: true,
  titlePage: true,
  copyright: true,
  copyrightText: '',
  contents: true,
  pageNumbers: true,
  rightHandChapters: true,
  numberChapters: true,
  footnotes: 'chapter',
  sections: 'breaks',
  language: 'en',
};

export function defaultCopyright(src: Pick<ExportSource, 'manifest'>, year = new Date().getFullYear()): string {
  const author = coverInfo(src.manifest).author;
  return author ? `© ${year} ${author}. All rights reserved.` : `© ${year}. All rights reserved.`;
}

export interface BookTarget {
  /** print: for the print dialog. file: a downloadable page. preview: paged sheets for the screen. */
  mode: 'print' | 'file' | 'preview';
  /** Data URLs (or other URLs) for media, by id. Missing ids are left out. */
  mediaSrc: Record<Id, string>;
  /** @font-face rules to include (print and preview, where the app's fonts are at hand). */
  fontFaceCss?: string;
}

const MM_PER_PT = 25.4 / 72;

/* ------------------------------------------------------------------ */
/* Pieces                                                             */
/* ------------------------------------------------------------------ */

const GENERIC_TITLE = /^(chapter|page|text|note|untitled)(\s+\d+)?$/i;

function chapterTitle(ch: Chapter): string {
  return ch.page.title.trim();
}

/** Inline style for a page whose layout differs from the project's. */
function pageStyle(base: PageLayout, page: Page): string {
  if (!page.layout) return '';
  const l = resolveLayout(base, page.layout);
  const s = [
    `font-family:${fontCss(l.fontFamily)}`,
    `font-size:${l.fontSizePt}pt`,
    `line-height:${l.lineHeight}`,
    `text-align:${l.justify ? 'justify' : 'left'}`,
    `hyphens:${l.hyphenate ? 'auto' : 'manual'}`,
    `-webkit-hyphens:${l.hyphenate ? 'auto' : 'manual'}`,
    `--indent:${l.firstLineIndentEm}em`,
    `--para:${l.paragraphSpacingPt}pt`,
  ];
  return s.join(';');
}

/** A named @page for a page that changes the paper size or margins. */
function namedPage(base: PageLayout, page: Page): { name: string; rule: string } | null {
  const o = page.layout;
  if (!o || (o.widthMm == null && o.heightMm == null && o.marginMm == null && o.size == null)) return null;
  const l = resolveLayout(base, o);
  if (l.widthMm === base.widthMm && l.heightMm === base.heightMm && JSON.stringify(l.marginMm) === JSON.stringify(base.marginMm)) return null;
  const name = `p-${page.id.replace(/[^a-z0-9_-]/gi, '')}`;
  const m = l.marginMm;
  return { name, rule: `@page ${name} { size: ${l.widthMm}mm ${l.heightMm}mm; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }` };
}

interface Built {
  css: string;
  cover: { front: string; back: string };
  halfTitle: string;
  titlePage: string;
  copyright: string;
  contents: string;
  chapters: { ch: Chapter; html: string; chars: number }[];
  bookNotes: string;
}

function build(src: ExportSource, opts: BookOptions, target: BookTarget, chapterLimit?: number): Built {
  const m = src.manifest;
  const L = m.layout;
  const info = coverInfo(m);
  const chapters = chaptersOf(src).slice(0, chapterLimit);
  const namedRules: string[] = [];
  const bookNoteGroups: { title: string; notes: Note[] }[] = [];
  const bookCollector = noteCollector('bn-');

  const chapterHtml = chapters.map((ch) => {
    const collector = opts.footnotes === 'chapter' ? noteCollector(`c${ch.number}-`) : null;
    const before = bookCollector.notes.length;
    const ctx: HtmlContext = {
      entities: src.entities,
      media: m.media,
      mediaSrc: (id) => target.mediaSrc[id] ?? null,
      addNote: (t) => (collector ? collector.add(t) : bookCollector.add(t)),
      indentCss: 'var(--indent)',
      audio: target.mode === 'file' ? 'player' : 'note',
    };
    const title = chapterTitle(ch);
    const generic = !title || GENERIC_TITLE.test(title);
    const label = opts.numberChapters ? `Chapter ${ch.number}` : '';
    let head = '<header class="chapter-head">';
    if (label && !generic) head += `<p class="chapter-label">${esc(label)}</p>`;
    head += `<h1 class="chapter-title">${esc(generic ? label || title || `Chapter ${ch.number}` : title)}</h1></header>\n`;

    const pageBlock = (page: Page, i: number) => {
      const np = namedPage(L, page);
      if (np) namedRules.push(np.rule);
      const style = [pageStyle(L, page), np ? `page:${np.name}` : ''].filter(Boolean).join(';');
      let lead = '';
      if (i > 0) {
        if (opts.sections === 'titles' && page.title.trim()) {
          const tag = page.depth === 2 ? 'h3' : 'h2';
          lead = `<${tag} class="section-title">${esc(page.title)}</${tag}>\n`;
        } else lead = '<p class="scene-break" aria-hidden="true">⁂</p>\n';
      }
      return `${lead}<div class="pg"${style ? ` style="${esc(style)}"` : ''}>\n${renderBlocks(trimBlocks(page.content.content), ctx)}</div>\n`;
    };

    let body = head + [ch.page, ...ch.sections].map(pageBlock).join('');
    if (collector?.notes.length) body += `<section class="chapter-notes"><h2 class="notes-head">Notes</h2>\n${renderNotes(collector.notes)}</section>\n`;
    const added = bookCollector.notes.slice(before);
    if (added.length) bookNoteGroups.push({ title: generic ? label || `Chapter ${ch.number}` : title, notes: added });
    const chars = [ch.page, ...ch.sections].reduce((n, p) => n + docText(p.content, src.entities).length, 0);
    return { ch, html: `<section class="chapter" id="ch-${ch.number}">\n${body}</section>\n`, chars };
  });

  const bookNotes = bookNoteGroups.length
    ? `<section class="chapter book-notes" id="notes"><header class="chapter-head"><h1 class="chapter-title">Notes</h1></header>\n${bookNoteGroups
        .map((g) => `<h2 class="notes-group">${esc(g.title)}</h2>\n${renderNotes(g.notes)}`)
        .join('')}</section>\n`
    : '';

  // Covers
  const titlePt = Math.max(18, Math.min(60, L.widthMm * 0.27 * Math.min(1, Math.sqrt(18 / Math.max(1, info.title.length)))));
  const img = info.imageMediaId ? target.mediaSrc[info.imageMediaId] : null;
  const coverStyle = `background-color:${info.background};color:${info.foreground}`;
  const front =
    `<section class="cover cover-front${img ? ' has-image' : ''}" style="${esc(coverStyle)}">` +
    `<div class="cover-text"><h1 class="cover-title" style="font-size:${titlePt.toFixed(1)}pt">${esc(info.title)}</h1>` +
    (info.subtitle ? `<p class="cover-sub">${esc(info.subtitle)}</p>` : '') +
    '</div>' +
    (img ? `<div class="cover-img"><img src="${esc(img)}" alt=""/></div>` : '<div class="cover-rule"></div>') +
    (info.author ? `<p class="cover-author">${esc(info.author)}</p>` : '') +
    '</section>\n';
  const blurb = blankLineParagraphs(info.blurb);
  const back =
    `<section class="cover cover-back" style="${esc(coverStyle)}">` +
    `<div class="cover-blurb">${blurb.map((p) => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`).join('')}</div>` +
    `<p class="cover-back-title">${esc(info.title)}${info.author ? ` · ${esc(info.author)}` : ''}</p>` +
    '</section>\n';

  const halfTitle = `<section class="front half-title"><p class="ht-title">${esc(info.title)}</p></section>\n`;
  const titlePage =
    '<section class="front title-page">' +
    `<div class="tp-main"><h1 class="tp-title">${esc(info.title)}</h1>${info.subtitle ? `<p class="tp-sub">${esc(info.subtitle)}</p>` : ''}</div>` +
    (info.author ? `<p class="tp-author">${esc(info.author)}</p>` : '') +
    '</section>\n';
  const copyrightText = opts.copyrightText.trim() || defaultCopyright(src);
  const copyright = `<section class="front copyright-page"><div>${blankLineParagraphs(copyrightText)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`)
    .join('')}</div></section>\n`;
  const contents =
    '<nav class="front toc" id="contents"><h2 class="toc-head">Contents</h2><ol class="toc-list">' +
    chapterHtml
      .map(({ ch }) => {
        const t = chapterTitle(ch);
        const generic = !t || GENERIC_TITLE.test(t);
        const shown = generic ? `Chapter ${ch.number}` : t;
        return `<li><a href="#ch-${ch.number}">${opts.numberChapters && !generic ? `<span class="toc-num">${ch.number}</span>` : ''}<span class="toc-title">${esc(shown)}</span></a></li>`;
      })
      .join('') +
    (bookNotes ? '<li><a href="#notes"><span class="toc-title">Notes</span></a></li>' : '') +
    '</ol></nav>\n';

  return {
    css: bookCss(src, opts, target, namedRules),
    cover: { front, back },
    halfTitle,
    titlePage,
    copyright,
    contents,
    chapters: chapterHtml,
    bookNotes,
  };
}

function bookCss(src: ExportSource, opts: BookOptions, target: BookTarget, namedRules: string[]): string {
  const L = src.manifest.layout;
  const M = L.marginMm;
  const areaH = L.heightMm - M.top - M.bottom;
  const font = fontCss(L.fontFamily);
  const startBreak = opts.rightHandChapters ? 'right' : 'page';
  const folio = opts.pageNumbers
    ? `@bottom-center { content: counter(page); font-family: ${font}; font-size: ${(L.fontSizePt * 0.82).toFixed(2)}pt; color: #444; vertical-align: middle; }`
    : '';
  return `
${target.fontFaceCss ?? ''}
@page { size: ${L.widthMm}mm ${L.heightMm}mm; margin: ${M.top}mm ${M.right}mm ${M.bottom}mm ${M.left}mm; ${folio} }
@page front { @bottom-center { content: none; } }
@page cover { margin: 0; @bottom-center { content: none; } }
${namedRules.join('\n')}
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0; color: #1a1612; background: #fff;
  font-family: ${font}; font-size: ${L.fontSizePt}pt; line-height: ${L.lineHeight};
  text-align: ${L.justify ? 'justify' : 'left'};
  hyphens: ${L.hyphenate ? 'auto' : 'manual'}; -webkit-hyphens: ${L.hyphenate ? 'auto' : 'manual'};
  font-kerning: normal; font-variant-ligatures: common-ligatures; font-variant-numeric: oldstyle-nums proportional-nums;
  text-rendering: optimizeLegibility; overflow-wrap: break-word;
  --indent: ${L.firstLineIndentEm}em; --para: ${L.paragraphSpacingPt}pt;
}
p { margin: 0 0 var(--para); text-indent: var(--indent); orphans: 2; widows: 2; }
.chapter > .pg:first-of-type > p:first-child, .scene-break + .pg > p:first-child, .section-title + .pg > p:first-child,
.h + p, hr + p, figure + p, blockquote + p, ul + p, ol + p, .columns + p, .page-break + p,
blockquote p, li p, .column > p:first-child, td p, .note { text-indent: 0; }
.chapter > .pg:first-of-type > p:first-child::first-line { font-variant-caps: small-caps; letter-spacing: 0.03em; }
a { color: inherit; }
sup, sub { line-height: 0; }
.noteref { font-size: 0.72em; vertical-align: super; line-height: 0; }
.noteref a, a.note-num { text-decoration: none; }
.h { font-weight: 600; line-height: 1.25; text-align: left; hyphens: manual; -webkit-hyphens: manual; break-after: avoid; margin: 1.2em 0 0.5em; text-indent: 0; }
h2.h { font-size: 1.35em; } h3.h { font-size: 1.18em; } h4.h { font-size: 1.05em; font-style: italic; font-weight: 500; }
h5.h { font-size: 1em; font-variant-caps: small-caps; letter-spacing: 0.05em; font-weight: 500; }
blockquote { margin: 0.8em 1.8em; font-size: 0.95em; }
ul, ol { margin: 0.5em 0 0.5em 1.4em; padding: 0 0 0 0.4em; text-align: left; }
li { margin: 0.15em 0; } li p { margin: 0; }
hr { border: 0; border-top: 0.5pt solid currentColor; width: 22%; margin: 1.2em auto; opacity: 0.55; }
.scene-break { text-align: center; text-indent: 0; margin: 0.9em 0; letter-spacing: 0.4em; break-after: avoid; }
.section-title { font-size: 1.15em; font-weight: 600; text-align: left; margin: 1.6em 0 0.6em; break-after: avoid; hyphens: manual; }
h3.section-title { font-size: 1.05em; font-style: italic; font-weight: 500; }
.page-break { break-after: page; height: 0; }
.figure { margin: 0.9em auto; break-inside: avoid; }
.figure img { display: block; width: 100%; height: auto; }
figcaption { font-size: 0.85em; font-style: italic; text-align: center; text-indent: 0; margin-top: 0.4em; line-height: 1.3; }
figure.audio { margin: 0.8em 0; }
figure.audio audio { width: 100%; }
.audio-label { font-size: 0.85em; font-style: italic; }
p.audio { text-indent: 0; text-align: center; }
.columns { margin: 0.6em 0; }
mark { padding: 0 0.08em; color: inherit; }
.missing-media { text-align: center; text-indent: 0; font-style: italic; }

/* chapter openings */
.chapter { break-before: ${startBreak}; }
.chapter-head { text-align: center; padding-top: ${(areaH * 0.2).toFixed(1)}mm; margin-bottom: ${(L.fontSizePt * L.lineHeight * 2.5 * MM_PER_PT).toFixed(1)}mm; hyphens: manual; -webkit-hyphens: manual; }
.chapter-label { text-indent: 0; text-align: center; font-variant-caps: all-small-caps; letter-spacing: 0.18em; font-size: 1.05em; margin: 0 0 0.7em; }
.chapter-title { font-weight: 400; font-size: 1.9em; line-height: 1.15; margin: 0; letter-spacing: 0.01em; }
.chapter-notes { margin-top: 2em; font-size: 0.86em; line-height: 1.4; break-inside: auto; }
.notes-head { font-size: 1em; font-weight: 400; font-variant-caps: all-small-caps; letter-spacing: 0.15em; text-align: left; margin: 0 0 0.6em; border-top: 0.5pt solid #999; padding-top: 0.6em; }
.notes-group { font-size: 1em; font-weight: 600; text-align: left; margin: 1.2em 0 0.4em; break-after: avoid; }
.note { margin: 0 0 0.35em; padding-left: 1.7em; text-indent: -1.7em; text-align: left; hyphens: manual; }
.book-notes .note { font-size: 0.9em; line-height: 1.4; }

/* front matter */
.front { page: front; break-before: ${opts.rightHandChapters ? 'right' : 'page'}; text-indent: 0; hyphens: manual; -webkit-hyphens: manual; }
.copyright-page { break-before: page; }
.half-title, .title-page, .copyright-page { height: ${(areaH * 0.97).toFixed(1)}mm; display: flex; flex-direction: column; text-align: center; }
.ht-title { margin: ${(areaH * 0.22).toFixed(1)}mm 0 0; text-indent: 0; font-variant-caps: all-small-caps; letter-spacing: 0.15em; font-size: 1.25em; }
.tp-main { margin-top: ${(areaH * 0.18).toFixed(1)}mm; flex: 1; }
.tp-title { font-weight: 400; font-size: 2.3em; line-height: 1.12; margin: 0; }
.tp-sub { text-indent: 0; font-style: italic; font-size: 1.2em; margin: 0.8em 0 0; }
.tp-author { text-indent: 0; font-variant-caps: all-small-caps; letter-spacing: 0.14em; font-size: 1.15em; margin: 0 0 ${(areaH * 0.08).toFixed(1)}mm; }
.copyright-page { justify-content: flex-end; text-align: left; font-size: 0.82em; line-height: 1.45; }
.copyright-page p { text-indent: 0; margin: 0 0 0.6em; }
.toc-head { font-weight: 400; font-size: 1.4em; text-align: center; font-variant-caps: all-small-caps; letter-spacing: 0.15em; margin: ${(areaH * 0.12).toFixed(1)}mm 0 1.6em; }
.toc-list { list-style: none; margin: 0; padding: 0; text-align: left; }
.toc-list li { margin: 0 0 0.45em; break-inside: avoid; }
.toc-list a { text-decoration: none; display: flex; gap: 0.8em; }
.toc-num { min-width: 1.6em; text-align: right; font-variant-numeric: lining-nums; }

/* covers */
.cover { page: cover; break-before: page; break-after: page; box-sizing: border-box; width: ${L.widthMm}mm; height: calc(${L.heightMm}mm - 1px); overflow: hidden;
  display: flex; flex-direction: column; align-items: center; text-align: center; padding: ${(L.heightMm * 0.1).toFixed(1)}mm ${(L.widthMm * 0.1).toFixed(1)}mm ${(L.heightMm * 0.07).toFixed(1)}mm;
  hyphens: manual; -webkit-hyphens: manual; text-indent: 0; line-height: 1.2; }
.cover p { text-indent: 0; }
.cover-front:first-child { break-before: auto; }
.cover-text { flex: none; }
.cover-front:not(.has-image) .cover-text { margin-top: ${(L.heightMm * 0.16).toFixed(1)}mm; }
.cover-title { font-weight: 400; margin: 0; line-height: 1.08; letter-spacing: 0.01em; }
.cover-sub { font-style: italic; font-size: ${(L.widthMm * 0.085).toFixed(1)}pt; margin: 0.7em 0 0; opacity: 0.9; }
.cover-rule { flex: 1; width: 100%; display: flex; align-items: center; justify-content: center; }
.cover-rule::before { content: ''; width: 18%; border-top: 0.6pt solid currentColor; opacity: 0.7; }
.cover-img { flex: 1; min-height: 0; width: 100%; margin: ${(L.heightMm * 0.045).toFixed(1)}mm 0; }
.cover-img img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 0.6mm; }
.cover-author { font-variant-caps: all-small-caps; letter-spacing: 0.16em; font-size: ${(L.widthMm * 0.1).toFixed(1)}pt; margin: 0; }
.cover-back { justify-content: center; padding-left: ${(L.widthMm * 0.14).toFixed(1)}mm; padding-right: ${(L.widthMm * 0.14).toFixed(1)}mm; }
.cover-blurb { flex: 1; display: flex; flex-direction: column; justify-content: center; text-align: left; font-size: ${Math.max(9, L.fontSizePt * 0.95).toFixed(1)}pt; line-height: 1.45; }
.cover-blurb p { margin: 0 0 0.8em; }
.cover-back-title { font-variant-caps: all-small-caps; letter-spacing: 0.14em; font-size: 0.9em; margin: 0; opacity: 0.85; }

@media print { figure.audio audio { display: none; } }
`;
}

/* ------------------------------------------------------------------ */
/* Documents                                                          */
/* ------------------------------------------------------------------ */

function doc(title: string, lang: string, css: string, body: string, extraHead = ''): string {
  return `<!DOCTYPE html>
<html lang="${esc(lang || 'en')}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="generator" content="Poet"/>
<title>${esc(title)}</title>
<style>${css}</style>${extraHead}
</head>
<body>
${body}</body>
</html>
`;
}

/** The whole book as one HTML document, for printing or saving. */
export function buildBookHtml(src: ExportSource, opts: BookOptions, target: BookTarget): string {
  const b = build(src, opts, target);
  const info = coverInfo(src.manifest);
  let body = '';
  if (opts.covers) body += b.cover.front;
  if (opts.titlePage) body += b.halfTitle + b.titlePage;
  if (opts.copyright) body += b.copyright;
  if (opts.contents && b.chapters.length) body += b.contents;
  body += b.chapters.map((c) => c.html).join('');
  body += b.bookNotes;
  if (opts.covers) body += b.cover.back;
  // A saved page is also read on screen: show it as a column of paper.
  const screen =
    target.mode === 'file'
      ? `<style>@media screen {
  html { background: #e9e4da; }
  body { max-width: ${src.manifest.layout.widthMm}mm; margin: 6mm auto; padding: ${src.manifest.layout.marginMm.top}mm ${src.manifest.layout.marginMm.right}mm; box-shadow: 0 1px 6px rgb(0 0 0 / 0.2); }
  .cover { margin: -${src.manifest.layout.marginMm.top}mm -${src.manifest.layout.marginMm.right}mm 10mm; width: auto; }
  .front, .chapter { margin-top: 14mm; }
}</style>`
      : '';
  return doc(info.title, opts.language, b.css, body, screen);
}

export interface BookPreview {
  html: string;
  /** Natural size of the preview document, in mm. */
  widthMm: number;
  heightMm: number;
  pages: number;
}

type Sheet = { kind: 'blank' } | { kind: 'cover'; html: string } | { kind: 'page'; html: string; folio: boolean; offsetMm?: number; bodyMm?: number };

const GAP_MM = 8;
const PAD_MM = 6;

/** The first spreads of the book, drawn as separate sheets for the screen. */
export function buildBookPreview(src: ExportSource, opts: BookOptions, target: BookTarget): BookPreview {
  const b = build(src, opts, { ...target, mode: 'preview' }, 3);
  const L = src.manifest.layout;
  const M = L.marginMm;
  const areaW = L.widthMm - M.left - M.right;
  const areaH = L.heightMm - M.top - M.bottom;
  const lineMm = L.fontSizePt * L.lineHeight * MM_PER_PT;
  const bodyMm = Math.max(lineMm, Math.floor(areaH / lineMm) * lineMm);

  const sheets: Sheet[] = [];
  const right = () => {
    if (opts.rightHandChapters && sheets.length % 2 === 1) sheets.push({ kind: 'blank' });
  };
  if (opts.covers) sheets.push({ kind: 'cover', html: b.cover.front });
  if (opts.titlePage) {
    right();
    sheets.push({ kind: 'page', html: b.halfTitle, folio: false });
    right();
    sheets.push({ kind: 'page', html: b.titlePage, folio: false });
  }
  if (opts.copyright) sheets.push({ kind: 'page', html: b.copyright, folio: false });
  if (opts.contents && b.chapters.length) {
    right();
    sheets.push({ kind: 'page', html: b.contents, folio: false });
  }
  // Rough page count per chapter, to avoid drawing empty continuation sheets.
  const charsPerLine = areaW / (L.fontSizePt * MM_PER_PT * 0.48);
  const charsPerPage = Math.max(1, charsPerLine * (bodyMm / lineMm));
  b.chapters.forEach((c, i) => {
    if (sheets.length >= 12) return;
    right();
    const estimate = Math.ceil(c.chars / charsPerPage + 0.45);
    const pages = Math.max(1, Math.min(i === 0 ? 3 : 2, estimate));
    for (let k = 0; k < pages; k++) sheets.push({ kind: 'page', html: c.html, folio: k > 0, offsetMm: k * bodyMm, bodyMm });
  });

  const sheetHtml = (s: Sheet | null, n: number) => {
    if (!s) return '<div class="slot"></div>';
    if (s.kind === 'blank') return '<div class="slot sheet"></div>';
    if (s.kind === 'cover') return `<div class="slot sheet bleed">${s.html}</div>`;
    const inner = s.bodyMm
      ? `<div class="sheet-body" style="height:${s.bodyMm.toFixed(2)}mm"><div style="margin-top:-${(s.offsetMm ?? 0).toFixed(2)}mm">${s.html}</div></div>`
      : s.html;
    const folio = opts.pageNumbers && s.folio ? `<div class="folio">${n}</div>` : '';
    return `<div class="slot sheet">${inner}${folio}</div>`;
  };

  // Page 1 is a right-hand page: it sits alone on the first spread.
  const slots: (Sheet | null)[] = [null, ...sheets];
  if (slots.length % 2) slots.push(null);
  let body = '';
  for (let i = 0; i < slots.length; i += 2) body += `<div class="spread">${sheetHtml(slots[i], i)}${sheetHtml(slots[i + 1], i + 1)}</div>\n`;
  const spreads = slots.length / 2;

  const css =
    b.css +
    `
html, body { background: transparent; }
body { padding: ${PAD_MM}mm; width: ${2 * L.widthMm}mm; }
.spread { display: flex; margin-bottom: ${GAP_MM}mm; }
.slot { width: ${L.widthMm}mm; height: ${L.heightMm}mm; flex: none; position: relative; }
.sheet { box-sizing: border-box; background: #fff; padding: ${M.top}mm ${M.right}mm ${M.bottom}mm ${M.left}mm; overflow: hidden;
  box-shadow: 0 0 0 0.3mm rgb(120 90 60 / 0.18), 0 1mm 3mm rgb(90 60 30 / 0.18); }
.spread .slot + .slot.sheet { box-shadow: 0 0 0 0.3mm rgb(120 90 60 / 0.18), 0 1mm 3mm rgb(90 60 30 / 0.18), inset 3mm 0 3mm -3mm rgb(0 0 0 / 0.12); }
.sheet.bleed { padding: 0; }
.sheet-body { overflow: hidden; }
.folio { position: absolute; left: 0; right: 0; bottom: ${(M.bottom / 2 - 2).toFixed(1)}mm; text-align: center; font-size: ${(L.fontSizePt * 0.82).toFixed(2)}pt; color: #444; }
.front { height: auto; }
.half-title, .title-page, .copyright-page { height: ${(areaH * 0.97).toFixed(1)}mm; }
.cover { height: ${L.heightMm}mm; }
`;
  return {
    html: doc('Preview', opts.language, css, body),
    widthMm: 2 * L.widthMm + 2 * PAD_MM,
    heightMm: spreads * (L.heightMm + GAP_MM) - GAP_MM + 2 * PAD_MM,
    pages: sheets.length,
  };
}

/** Back and front cover side by side, for the cover editor. */
export function buildCoverPreview(src: ExportSource, target: Omit<BookTarget, 'mode'>): BookPreview {
  const b = build(src, DEFAULT_BOOK_OPTIONS, { ...target, mode: 'preview' }, 0);
  const L = src.manifest.layout;
  const css =
    b.css +
    `
html, body { background: transparent; }
body { padding: ${PAD_MM}mm; width: ${2 * L.widthMm + 4}mm; }
.spread { display: flex; gap: 4mm; }
.slot { width: ${L.widthMm}mm; height: ${L.heightMm}mm; flex: none; overflow: hidden; border-radius: 0.8mm;
  box-shadow: 0 0 0 0.3mm rgb(120 90 60 / 0.18), 0 1mm 3mm rgb(90 60 30 / 0.2); }
.cover { height: ${L.heightMm}mm; }
`;
  return {
    html: doc('Cover', 'en', css, `<div class="spread"><div class="slot">${b.cover.back}</div><div class="slot">${b.cover.front}</div></div>`),
    widthMm: 2 * L.widthMm + 4 + 2 * PAD_MM,
    heightMm: L.heightMm + 2 * PAD_MM,
    pages: 2,
  };
}
