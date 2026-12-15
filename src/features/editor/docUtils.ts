import type { PageLayout, RichDoc, RichMark, RichNode } from '@/core/types';

/**
 * Pure helpers for page documents. Nothing here touches the editor or the
 * store, and nothing mutates its input (store content is frozen).
 */

/** Node types of docs/FORMAT.md. */
export const KNOWN_NODES = new Set([
  'doc',
  'paragraph',
  'heading',
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem',
  'horizontalRule',
  'pageBreak',
  'image',
  'audio',
  'columns',
  'column',
  'text',
  'hardBreak',
  'footnote',
  'entityRef',
]);

/** Mark types of docs/FORMAT.md. */
export const KNOWN_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'link', 'highlight', 'textStyle']);

const INLINE = new Set(['text', 'hardBreak', 'footnote', 'entityRef']);

function cleanMarks(marks: RichMark[] | undefined): RichMark[] | undefined {
  if (!marks) return undefined;
  const kept = marks.filter((m) => m && KNOWN_MARKS.has(m.type));
  return kept.length === marks.length ? marks : kept.length ? kept : undefined;
}

function cleanNode(node: RichNode): RichNode[] {
  if (!node || typeof node.type !== 'string') return [];

  if (node.type === 'text') {
    if (!node.text) return [];
    const marks = cleanMarks(node.marks);
    if (marks === node.marks) return [node];
    const { marks: _drop, ...rest } = node;
    return [marks ? { ...rest, marks } : rest];
  }

  let content = node.content;
  if (content) {
    let changed = false;
    const next: RichNode[] = [];
    for (const child of content) {
      const r = cleanNode(child);
      if (r.length !== 1 || r[0] !== child) changed = true;
      next.push(...r);
    }
    if (changed) content = next;
  }

  if (KNOWN_NODES.has(node.type)) {
    if (content === node.content) return [node];
    const { content: _drop, ...rest } = node;
    return [content && content.length ? { ...rest, content } : rest];
  }

  // A node this editor does not know. Keep what it holds.
  if (!content || !content.length) return [];
  if (content.some((c) => INLINE.has(c.type))) return [{ type: 'paragraph', content: content.filter((c) => INLINE.has(c.type)) }];
  return content;
}

/**
 * Make a stored document safe to load: unknown marks are dropped, unknown
 * nodes are replaced by their content, empty text nodes are removed. Returns
 * the same reference when nothing had to change.
 */
export function sanitizeDoc(doc: RichNode | null | undefined): RichDoc {
  if (!doc || doc.type !== 'doc') return { type: 'doc', content: [{ type: 'paragraph' }] };
  const [clean] = cleanNode(doc);
  if (!clean || !clean.content || !clean.content.length) return { type: 'doc', content: [{ type: 'paragraph' }] };
  return clean as RichDoc;
}

export interface FootnoteEntry {
  id: string;
  text: string;
}

/** Footnotes of a document, in document order. Their number is index + 1. */
export function collectFootnotes(doc: RichNode | null | undefined): FootnoteEntry[] {
  const out: FootnoteEntry[] = [];
  const visit = (n: RichNode) => {
    if (n.type === 'footnote') out.push({ id: String(n.attrs?.id ?? ''), text: String(n.attrs?.text ?? '') });
    n.content?.forEach(visit);
  };
  if (doc) visit(doc);
  return out;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Round to at most `places` decimals without trailing noise. */
export const round = (n: number, places = 2) => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

/** A CSS length in pt or px as points; null for anything else. */
export function cssLengthToPt(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^\s*(-?\d*\.?\d+)\s*(pt|px)\s*$/i.exec(value);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!isFinite(n)) return null;
  return round(m[2].toLowerCase() === 'px' ? n * 0.75 : n, 2);
}

/**
 * The part of `next` that differs from `base`, as a page override. Undefined
 * when they are the same.
 */
export function layoutDiff(base: PageLayout, next: PageLayout): Partial<PageLayout> | undefined {
  const out: Partial<PageLayout> = {};
  let any = false;
  for (const key of Object.keys(next) as (keyof PageLayout)[]) {
    if (key === 'marginMm') {
      const a = base.marginMm;
      const b = next.marginMm;
      if (a.top !== b.top || a.right !== b.right || a.bottom !== b.bottom || a.left !== b.left) {
        out.marginMm = { ...b };
        any = true;
      }
    } else if (base[key] !== next[key]) {
      (out as any)[key] = next[key];
      any = true;
    }
  }
  return any ? out : undefined;
}

/** "Chapter one.m4a" -> "Chapter one". */
export function fileTitle(name: string): string {
  return name.replace(/\.[a-z0-9]{1,5}$/i, '').trim() || name;
}

/** The attributes docs/FORMAT.md lists for each node and mark type. Nothing else is written. */
const STORED_ATTRS: Record<string, string[]> = {
  paragraph: ['textAlign', 'lineHeight', 'indent', 'firstLine', 'spaceBeforePt', 'spaceAfterPt'],
  heading: ['level', 'textAlign'],
  orderedList: ['start'],
  image: ['mediaId', 'alt', 'caption', 'widthPct', 'align'],
  audio: ['mediaId', 'title'],
  columns: ['count'],
  footnote: ['id', 'text'],
  entityRef: ['entityId', 'aliasId', 'fallback'],
  link: ['href'],
  highlight: ['color'],
  textStyle: ['fontFamily', 'fontSizePt', 'color', 'letterSpacingEm', 'smallCaps'],
};

function pickAttrs<T extends { type: string; attrs?: Record<string, any> }>(item: T): T {
  if (!item.attrs) return item;
  const allowed = STORED_ATTRS[item.type];
  if (!allowed) {
    const { attrs: _drop, ...rest } = item;
    return rest as T;
  }
  const attrs: Record<string, any> = {};
  for (const key of allowed) if (item.attrs[key] !== undefined) attrs[key] = item.attrs[key];
  return { ...item, attrs };
}

/**
 * The editor's JSON narrowed to the stored vocabulary: attributes the editor
 * keeps for its own use (a link's target, a list's numeral type) are left out.
 */
export function toStoredDoc(node: RichNode): RichDoc {
  const visit = (n: RichNode): RichNode => {
    const out: RichNode = { ...pickAttrs(n) };
    if (n.marks) out.marks = n.marks.map((m) => pickAttrs(m));
    if (n.content) out.content = n.content.map(visit);
    return out;
  };
  return visit(node) as RichDoc;
}
