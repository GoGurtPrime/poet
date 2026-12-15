import JSZip from 'jszip';
import { fontCss } from '@/core/fonts';
import type { Id } from '@/core/types';
import { noteCollector, renderBlocks, renderNotes, trimBlocks, type HtmlContext } from './html';
import { blankLineParagraphs, chaptersOf, coverInfo, esc, type ExportSource, type MediaBytes } from './model';

/**
 * EPUB 3. One XHTML file per chapter, a nav document, a cover page and the
 * images and audio the text uses. Footnotes are EPUB popup notes: a noteref
 * in the text and an aside of type footnote at the end of the chapter file.
 */

export interface EpubOptions {
  language: string;
  titlePage: boolean;
  numberChapters: boolean;
  sections: 'breaks' | 'titles';
}

export const DEFAULT_EPUB_OPTIONS: EpubOptions = { language: 'en', titlePage: true, numberChapters: true, sections: 'breaks' };

const GENERIC_TITLE = /^(chapter|page|text|note|untitled)(\s+\d+)?$/i;

const xhtml = (title: string, lang: string, body: string, bodyAttrs = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lang)}" xml:lang="${esc(lang)}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body${bodyAttrs}>
${body}</body>
</html>
`;

function css(src: ExportSource): string {
  const L = src.manifest.layout;
  return `@charset "UTF-8";
body { font-family: ${fontCss(L.fontFamily)}; line-height: ${L.lineHeight}; margin: 0 4%; ${L.hyphenate ? 'hyphens: auto; -webkit-hyphens: auto; -epub-hyphens: auto;' : ''} }
p { margin: 0 0 ${L.paragraphSpacingPt ? (L.paragraphSpacingPt / L.fontSizePt).toFixed(2) + 'em' : '0'}; text-indent: ${L.firstLineIndentEm}em; text-align: ${L.justify ? 'justify' : 'left'}; orphans: 2; widows: 2; }
.chapter-head { text-align: center; margin: 3em 0 2.5em; }
.chapter-label { text-indent: 0; text-align: center; font-variant: small-caps; letter-spacing: 0.15em; margin: 0 0 0.6em; }
.chapter-title { font-weight: normal; font-size: 1.7em; line-height: 1.2; margin: 0; }
.chapter-head + .pg > p:first-child, .scene-break + .pg > p:first-child, .section-title + .pg > p:first-child,
.h + p, hr + p, figure + p, blockquote + p, ul + p, ol + p, blockquote p, li p { text-indent: 0; }
.h { text-indent: 0; text-align: left; line-height: 1.25; margin: 1.2em 0 0.5em; page-break-after: avoid; }
h2.h { font-size: 1.3em; } h3.h { font-size: 1.15em; } h4.h { font-size: 1.05em; font-style: italic; } h5.h { font-size: 1em; font-variant: small-caps; }
.section-title { font-size: 1.15em; margin: 1.5em 0 0.6em; text-align: left; }
.scene-break { text-align: center; text-indent: 0; margin: 1em 0; letter-spacing: 0.4em; }
blockquote { margin: 0.8em 1.5em; }
hr { border: 0; border-top: 1px solid currentColor; width: 25%; margin: 1.2em auto; opacity: 0.6; }
.page-break { page-break-after: always; break-after: page; }
.figure { margin: 1em auto; page-break-inside: avoid; }
.figure img { display: block; width: 100%; height: auto; }
figcaption { font-size: 0.85em; font-style: italic; text-align: center; margin-top: 0.4em; }
figure.audio audio { width: 100%; }
.audio-label { font-size: 0.85em; font-style: italic; }
a.noteref { text-decoration: none; }
sup { line-height: 0; }
aside.footnote { font-size: 0.85em; margin-top: 0.5em; }
aside.footnote p { text-indent: 0; }
.notes { margin-top: 2.5em; border-top: 1px solid #999; padding-top: 0.6em; }
.title-page { text-align: center; margin-top: 25%; }
.title-page h1 { font-weight: normal; font-size: 2em; margin: 0; }
.title-page .sub { font-style: italic; text-indent: 0; text-align: center; margin-top: 0.8em; }
.title-page .author { font-variant: small-caps; letter-spacing: 0.12em; text-indent: 0; text-align: center; margin-top: 3em; }
.cover-page { margin: 0; padding: 0; text-align: center; }
.cover-page img { max-width: 100%; max-height: 100vh; }
.cover-text { padding: 30% 8% 0; min-height: 90vh; }
.cover-text h1 { font-weight: normal; font-size: 2.2em; margin: 0; }
.cover-text p { text-indent: 0; text-align: center; }
nav ol { list-style: none; padding: 0; }
nav li { margin: 0.4em 0; }
`;
}

const isoSeconds = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Media types EPUB readers can show inline. */
const CORE_IMAGE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp']);

/** Build an EPUB 3 package. `media` holds the bytes of the files it uses. */
export async function buildEpub(src: ExportSource, opts: EpubOptions, media: MediaBytes, now = new Date()): Promise<Blob> {
  const m = src.manifest;
  const info = coverInfo(m);
  const lang = opts.language || 'en';
  const zip = new JSZip();
  // The mimetype must be the first entry and stored uncompressed.
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`,
  );

  const items: { id: string; href: string; type: string; props?: string }[] = [];
  const spine: { idref: string; linear?: boolean }[] = [];
  const toc: { href: string; title: string }[] = [];

  // Media used in the package. Each file is added once.
  const mediaFiles = new Map<Id, string>();
  const mediaHref = (id: Id): string | null => {
    const f = media[id];
    if (!f) return null;
    if (f.asset.kind === 'image' && !CORE_IMAGE.has(f.asset.mime)) return null;
    let href = mediaFiles.get(id);
    if (!href) {
      href = `media/${id.replace(/[^a-z0-9_-]/gi, '')}.${f.asset.ext}`;
      mediaFiles.set(id, href);
      zip.file(`OEBPS/${href}`, f.bytes);
    }
    return href;
  };

  // Cover
  const coverHref = info.imageMediaId ? mediaHref(info.imageMediaId) : null;
  const coverBody = coverHref
    ? `<section epub:type="cover" class="cover-page"><img src="${esc(coverHref)}" alt="${esc(info.title)}"/></section>\n`
    : `<section epub:type="cover" class="cover-page"><div class="cover-text" style="background-color:${esc(info.background)};color:${esc(info.foreground)}"><h1>${esc(info.title)}</h1>${
        info.subtitle ? `<p><em>${esc(info.subtitle)}</em></p>` : ''
      }${info.author ? `<p>${esc(info.author)}</p>` : ''}</div></section>\n`;
  zip.file('OEBPS/cover.xhtml', xhtml(info.title, lang, coverBody, ' class="cover-page"'));
  items.push({ id: 'cover', href: 'cover.xhtml', type: 'application/xhtml+xml' });
  spine.push({ idref: 'cover' });

  if (opts.titlePage) {
    const body = `<section epub:type="titlepage" class="title-page"><h1>${esc(info.title)}</h1>${info.subtitle ? `<p class="sub">${esc(info.subtitle)}</p>` : ''}${
      info.author ? `<p class="author">${esc(info.author)}</p>` : ''
    }</section>\n`;
    zip.file('OEBPS/title.xhtml', xhtml(info.title, lang, body));
    items.push({ id: 'titlepage', href: 'title.xhtml', type: 'application/xhtml+xml' });
    spine.push({ idref: 'titlepage' });
  }

  items.push({ id: 'nav', href: 'nav.xhtml', type: 'application/xhtml+xml', props: 'nav' });

  for (const ch of chaptersOf(src)) {
    const file = `chapter-${String(ch.number).padStart(3, '0')}.xhtml`;
    const notes = noteCollector('', 1);
    const ctx: HtmlContext = {
      entities: src.entities,
      media: m.media,
      mediaSrc: mediaHref,
      addNote: notes.add,
      epub: true,
      indentCss: `${m.layout.firstLineIndentEm}em`,
      audio: 'player',
    };
    const title = ch.page.title.trim();
    const generic = !title || GENERIC_TITLE.test(title);
    const label = opts.numberChapters ? `Chapter ${ch.number}` : '';
    const shown = generic ? label || title || `Chapter ${ch.number}` : title;
    let body = `<section epub:type="chapter" role="doc-chapter" id="ch">\n<header class="chapter-head">`;
    if (label && !generic) body += `<p class="chapter-label">${esc(label)}</p>`;
    body += `<h1 class="chapter-title">${esc(shown)}</h1></header>\n`;
    [ch.page, ...ch.sections].forEach((page, i) => {
      if (i > 0) {
        if (opts.sections === 'titles' && page.title.trim()) {
          const tag = page.depth === 2 ? 'h3' : 'h2';
          body += `<${tag} class="section-title">${esc(page.title)}</${tag}>\n`;
        } else body += '<p class="scene-break" role="separator">⁂</p>\n';
      }
      body += `<div class="pg">\n${renderBlocks(trimBlocks(page.content.content), ctx)}</div>\n`;
    });
    body += '</section>\n';
    if (notes.notes.length) body += `<section class="notes" epub:type="footnotes">\n${renderNotes(notes.notes, { epub: true })}</section>\n`;
    zip.file(`OEBPS/${file}`, xhtml(shown, lang, body));
    const id = `ch${ch.number}`;
    items.push({ id, href: file, type: 'application/xhtml+xml' });
    spine.push({ idref: id });
    toc.push({ href: file, title: shown });
  }

  const nav = `<nav epub:type="toc" id="toc" role="doc-toc"><h1>Contents</h1>
<ol>
${toc.map((t) => `<li><a href="${esc(t.href)}">${esc(t.title)}</a></li>`).join('\n')}
</ol>
</nav>
<nav epub:type="landmarks" hidden="hidden"><ol>
<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>
${toc[0] ? `<li><a epub:type="bodymatter" href="${esc(toc[0].href)}">Start</a></li>` : ''}
</ol></nav>
`;
  zip.file('OEBPS/nav.xhtml', xhtml('Contents', lang, nav));
  zip.file('OEBPS/style.css', css(src));
  items.push({ id: 'css', href: 'style.css', type: 'text/css' });

  for (const [id, href] of mediaFiles) {
    const a = media[id].asset;
    items.push({ id: `m-${id.replace(/[^a-z0-9_-]/gi, '')}`, href, type: a.mime, props: id === info.imageMediaId && href === coverHref ? 'cover-image' : undefined });
  }

  const description = blankLineParagraphs(info.blurb).join('\n\n') || info.subtitle;
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${esc(lang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:poet:${esc(m.id)}</dc:identifier>
    <dc:title>${esc(info.title)}</dc:title>
${description ? `    <dc:description>${esc(description)}</dc:description>\n` : ''}${info.author ? `    <dc:creator id="creator">${esc(info.author)}</dc:creator>\n` : ''}    <dc:language>${esc(lang)}</dc:language>
    <meta property="dcterms:modified">${isoSeconds(now)}</meta>
${coverHref ? `    <meta name="cover" content="m-${esc(info.imageMediaId!.replace(/[^a-z0-9_-]/gi, ''))}"/>\n` : ''}  </metadata>
  <manifest>
${items.map((i) => `    <item id="${esc(i.id)}" href="${esc(i.href)}" media-type="${esc(i.type)}"${i.props ? ` properties="${i.props}"` : ''}/>`).join('\n')}
  </manifest>
  <spine>
${spine.map((s) => `    <itemref idref="${esc(s.idref)}"/>`).join('\n')}
  </spine>
</package>
`;
  zip.file('OEBPS/content.opf', opf);

  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return new Blob([bytes as BlobPart], { type: 'application/epub+zip' });
}
