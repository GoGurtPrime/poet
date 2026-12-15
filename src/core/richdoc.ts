import type { Entity, Id, RichDoc, RichNode } from './types';

/**
 * Helpers for reading and rewriting rich text documents without an editor
 * instance. Documents are treated as immutable: rewriting functions return a
 * new document (or the same reference when nothing changed).
 */

export const emptyDoc = (): RichDoc => ({ type: 'doc', content: [{ type: 'paragraph' }] });

export function docFromText(text: string): RichDoc {
  const paras = text.split(/\n{2,}/).map((p) => p.trim());
  return {
    type: 'doc',
    content: paras.map((p) => (p ? { type: 'paragraph', content: [{ type: 'text', text: p }] } : { type: 'paragraph' })),
  };
}

/** Depth-first visit of every node. */
export function walk(node: RichNode, visit: (node: RichNode, parent: RichNode | null) => void, parent: RichNode | null = null): void {
  visit(node, parent);
  node.content?.forEach((child) => walk(child, visit, node));
}

/** Rebuild a tree bottom-up. `fn` returns a replacement node, an array to splice in, or null to drop. */
export function mapNodes(node: RichNode, fn: (node: RichNode) => RichNode | RichNode[] | null): RichNode | RichNode[] | null {
  let next = node;
  if (node.content) {
    let changed = false;
    const content: RichNode[] = [];
    for (const child of node.content) {
      const r = mapNodes(child, fn);
      if (r !== child) changed = true;
      if (Array.isArray(r)) content.push(...r);
      else if (r) content.push(r);
    }
    if (changed) next = { ...node, content };
  }
  return fn(next);
}

/** The text an entity reference displays. */
export function entityDisplay(entity: Entity | undefined, aliasId?: Id | null, fallback = ''): string {
  if (!entity) return fallback || '[missing]';
  if (aliasId) {
    const alias = entity.aliases.find((a) => a.id === aliasId);
    if (alias?.value) return alias.value;
  }
  return entity.name;
}

const BLOCKS = new Set(['paragraph', 'heading', 'blockquote', 'listItem', 'bulletList', 'orderedList', 'horizontalRule', 'pageBreak', 'image', 'audio', 'columns', 'column', 'codeBlock']);

/** Plain text of a document. Entity references resolve to their current names. */
export function docText(doc: RichNode | null | undefined, entities: Record<Id, Entity> = {}): string {
  if (!doc) return '';
  let out = '';
  const visit = (n: RichNode) => {
    if (n.type === 'text') out += n.text ?? '';
    else if (n.type === 'entityRef') out += entityDisplay(entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback);
    else if (n.type === 'hardBreak') out += '\n';
    n.content?.forEach(visit);
    if (BLOCKS.has(n.type) && !out.endsWith('\n')) out += '\n';
  };
  visit(doc);
  return out.trim();
}

export function countWords(text: string): number {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

/** Number of references to `entityId` in the document. */
export function countEntityRefs(doc: RichNode | null | undefined, entityId: Id): number {
  if (!doc) return 0;
  let n = 0;
  walk(doc, (node) => {
    if (node.type === 'entityRef' && node.attrs?.entityId === entityId) n++;
  });
  return n;
}

/**
 * Replace every reference to an entity with plain text (used when an entity is
 * deleted) or with a reference to another entity (used when merging).
 */
export function rewriteEntityRefs(doc: RichDoc, entityId: Id, to: { text: string } | { entityId: Id }): RichDoc {
  const r = mapNodes(doc, (node) => {
    if (node.type !== 'entityRef' || node.attrs?.entityId !== entityId) return node;
    if ('text' in to) return to.text ? { type: 'text', text: to.text, ...(node.marks ? { marks: node.marks } : {}) } : null;
    return { ...node, attrs: { ...node.attrs, entityId: to.entityId, aliasId: null } };
  });
  return (r as RichDoc) ?? doc;
}

export interface TextMatchOptions {
  matchCase?: boolean;
  wholeWord?: boolean;
}

export function buildMatcher(find: string, opts: TextMatchOptions = {}): RegExp | null {
  if (!find) return null;
  const esc = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = opts.wholeWord ? `(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])` : esc;
  return new RegExp(body, opts.matchCase ? 'gu' : 'giu');
}

/** Count matches of a pattern in the text nodes of a document. */
export function countTextMatches(doc: RichNode | null | undefined, matcher: RegExp): number {
  if (!doc) return 0;
  let n = 0;
  walk(doc, (node) => {
    if (node.type === 'text' && node.text) n += node.text.match(matcher)?.length ?? 0;
  });
  return n;
}

/**
 * Replace text matches. `replacement` is either a string or a function that
 * returns nodes to splice in for each match (used to turn plain names into
 * entity references). Matches never span differently-formatted text runs.
 */
export function replaceText(
  doc: RichDoc,
  matcher: RegExp,
  replacement: string | ((match: string) => RichNode[]),
): { doc: RichDoc; count: number } {
  let count = 0;
  const r = mapNodes(doc, (node) => {
    if (node.type !== 'text' || !node.text) return node;
    matcher.lastIndex = 0;
    if (!matcher.test(node.text)) return node;
    matcher.lastIndex = 0;
    if (typeof replacement === 'string') {
      const text = node.text.replace(matcher, () => {
        count++;
        return replacement;
      });
      return text ? { ...node, text } : null;
    }
    const out: RichNode[] = [];
    let last = 0;
    for (const m of node.text.matchAll(matcher)) {
      const i = m.index ?? 0;
      if (i > last) out.push({ ...node, text: node.text.slice(last, i) });
      for (const n of replacement(m[0])) out.push(node.marks && !n.marks ? { ...n, marks: node.marks } : n);
      last = i + m[0].length;
      count++;
    }
    if (last < node.text.length) out.push({ ...node, text: node.text.slice(last) });
    return out;
  });
  return { doc: (r as RichDoc) ?? doc, count };
}
