import type { Entity, Id, MediaAsset, Page, ProjectManifest, RichNode, StoryGraph } from '@/core/types';

/**
 * Shared pieces for the serialisers. Everything here is pure: it reads project
 * data and returns values, so it runs in tests without a browser.
 */

/** What an exporter reads. A snapshot of the open project. */
export interface ExportSource {
  manifest: ProjectManifest;
  pages: Record<Id, Page>;
  entities: Record<Id, Entity>;
  story: StoryGraph | null;
}

/** The bytes of media files an export embeds, by media id. */
export type MediaBytes = Record<Id, { asset: MediaAsset; bytes: Uint8Array }>;

/** A chapter: a depth-0 page and the depth 1–2 pages that follow it. */
export interface Chapter {
  /** 1-based. */
  number: number;
  page: Page;
  sections: Page[];
}

/** Pages in project order, without those left out of exports. */
export function exportedPages(src: Pick<ExportSource, 'manifest' | 'pages'>): Page[] {
  return src.manifest.pageOrder.map((id) => src.pages[id]).filter((p): p is Page => !!p && !p.excludeFromExport);
}

/**
 * Group pages into chapters. A depth-0 page starts a chapter; deeper pages are
 * its sections. Sections before the first chapter form a chapter of their own.
 */
export function chaptersOf(src: Pick<ExportSource, 'manifest' | 'pages'>): Chapter[] {
  const out: Chapter[] = [];
  for (const page of exportedPages(src)) {
    const last = out[out.length - 1];
    if (page.depth === 0 || !last) out.push({ number: out.length + 1, page, sections: [] });
    else last.sections.push(page);
  }
  return out;
}

/** The cover fields with their fallbacks applied. */
export function coverInfo(m: ProjectManifest) {
  return {
    title: m.cover.title.trim() || m.name,
    subtitle: m.cover.subtitle.trim(),
    author: m.cover.author.trim() || m.author.trim(),
    imageMediaId: m.cover.imageMediaId && m.media[m.cover.imageMediaId] ? m.cover.imageMediaId : null,
    background: safeColor(m.cover.background) ?? '#7b3f38',
    foreground: safeColor(m.cover.foreground) ?? '#f6ecd9',
    blurb: m.cover.blurb,
  };
}

/** Paragraphs of a plain-text field separated by blank lines. */
export function blankLineParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** A file name made from a project name, safe on every filesystem. */
export function safeFileName(name: string, ext?: string): string {
  const base =
    name
      .normalize('NFC')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 80)
      .trim() || 'Untitled';
  return ext ? `${base}.${ext}` : base;
}

/** A lower-case, ascii slug for file names inside packages. */
export function slug(text: string, fallback = 'untitled'): string {
  const s = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || fallback;
}

// Characters XML 1.0 does not allow, even escaped.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

/** Escape text for HTML or XML content and attribute values. */
export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(INVALID_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A CSS colour if it looks like one, else null (keeps style attributes safe). */
export function safeColor(c: unknown): string | null {
  if (typeof c !== 'string') return null;
  const v = c.trim();
  if (!v || v.length > 60) return null;
  return /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\([0-9a-z.,%\s/+-]*\))$/i.test(v) ? v : null;
}

/** A finite number or null. */
export function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Links we are willing to write into an export. */
export function safeHref(h: unknown): string | null {
  if (typeof h !== 'string') return null;
  const v = h.trim();
  return /^(https?:|mailto:|#)/i.test(v) ? v : null;
}

/** Base64 of bytes, chunked so large files don't overflow the call stack. */
export function base64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(bin);
}

export function dataUrl(mime: string, bytes: Uint8Array): string {
  return `data:${mime};base64,${base64(bytes)}`;
}

/** Ids of every media file a set of documents uses. */
export function mediaIdsIn(nodes: (RichNode | null | undefined)[]): Id[] {
  const ids = new Set<Id>();
  const visit = (n: RichNode) => {
    if ((n.type === 'image' || n.type === 'audio') && typeof n.attrs?.mediaId === 'string') ids.add(n.attrs.mediaId);
    n.content?.forEach(visit);
  };
  nodes.forEach((n) => n && visit(n));
  return [...ids];
}

/** Ids of every media file the exported pages and the cover use. */
export function usedMediaIds(src: Pick<ExportSource, 'manifest' | 'pages'>, withCover = true): Id[] {
  const ids = new Set(mediaIdsIn(exportedPages(src).map((p) => p.content)));
  const cover = src.manifest.cover.imageMediaId;
  if (withCover && cover && src.manifest.media[cover]) ids.add(cover);
  return [...ids].filter((id) => src.manifest.media[id]);
}

/** Whether a document has any visible content. */
export function isEmptyDoc(doc: RichNode | null | undefined): boolean {
  if (!doc?.content?.length) return true;
  return doc.content.every((n) => n.type === 'paragraph' && !n.content?.length);
}

/** Roman numerals, for front matter and chapter labels. */
export function roman(n: number): string {
  const map: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let out = '';
  for (const [v, s] of map) while (n >= v) (out += s), (n -= v);
  return out;
}
