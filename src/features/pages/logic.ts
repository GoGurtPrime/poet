import { countWords, docText } from '@/core/richdoc';
import type { Entity, Id, Page, RichNode } from '@/core/types';

/** Pure logic for the page outline. Pages are a flat list with a depth each. */

export interface Row {
  id: Id;
  depth: number;
}

/** Index just past the page at `i` and all pages nested under it. */
export function blockEnd(rows: Row[], i: number): number {
  let j = i + 1;
  while (j < rows.length && rows[j].depth > rows[i].depth) j++;
  return j;
}

/** Make every depth valid: the first is 0 and none is more than one deeper than the one above. */
export function clampDepths(rows: Row[]): Row[] {
  const out: Row[] = [];
  rows.forEach((r, i) => {
    const max = i === 0 ? 0 : out[i - 1].depth + 1;
    out.push({ id: r.id, depth: Math.max(0, Math.min(2, r.depth, max)) });
  });
  return out;
}

/** Depths that differ between two lists of rows with the same ids. */
export function depthChanges(before: Row[], after: Row[]): Record<Id, 0 | 1 | 2> {
  const was = new Map(before.map((r) => [r.id, r.depth]));
  const out: Record<Id, 0 | 1 | 2> = {};
  for (const r of after) if (was.get(r.id) !== r.depth) out[r.id] = r.depth as 0 | 1 | 2;
  return out;
}

/**
 * Move the page `headId` with the pages nested under it to just before
 * `beforeId` (null = the end). Depths are kept valid.
 */
export function reorder(rows: Row[], headId: Id, beforeId: Id | null): Row[] {
  const i = rows.findIndex((r) => r.id === headId);
  if (i < 0) return rows;
  const e = blockEnd(rows, i);
  const block = rows.slice(i, e);
  const rest = [...rows.slice(0, i), ...rows.slice(e)];
  let at = beforeId ? rest.findIndex((r) => r.id === beforeId) : rest.length;
  if (at < 0) at = rest.length;
  const prevDepth = at === 0 ? -1 : rest[at - 1].depth;
  const headDepth = Math.min(block[0].depth, prevDepth + 1);
  const delta = block[0].depth - headDepth;
  const moved = block.map((r) => ({ id: r.id, depth: Math.max(0, r.depth - delta) }));
  rest.splice(at, 0, ...moved);
  return clampDepths(rest);
}

/**
 * Where "move up" / "move down" puts a page: the id to go before (null = the
 * end), or undefined when there is no sibling to pass.
 */
export function siblingTarget(rows: Row[], id: Id, dir: 'up' | 'down'): Id | null | undefined {
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return undefined;
  const d = rows[i].depth;
  if (dir === 'up') {
    for (let j = i - 1; j >= 0; j--) {
      if (rows[j].depth < d) return undefined;
      if (rows[j].depth === d) return rows[j].id;
    }
    return undefined;
  }
  const e = blockEnd(rows, i);
  if (e >= rows.length || rows[e].depth !== d) return undefined;
  const e2 = blockEnd(rows, e);
  return rows[e2]?.id ?? null;
}

/** Depth changes for indenting (+1) or outdenting (-1) a page together with its nested pages; null if not allowed. */
export function shiftBlock(rows: Row[], id: Id, delta: 1 | -1): Row[] | null {
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return null;
  const e = blockEnd(rows, i);
  const head = rows[i].depth + delta;
  if (head < 0) return null;
  if (delta === 1) {
    if (i === 0 || head > rows[i - 1].depth + 1) return null;
    for (let k = i; k < e; k++) if (rows[k].depth + 1 > 2) return null;
  }
  const next = rows.map((r, k) => (k >= i && k < e ? { id: r.id, depth: r.depth + delta } : r));
  return clampDepths(next);
}

/* ---------------------------- word counts ------------------------- */

const wordCache = new WeakMap<RichNode, { entities: Record<Id, Entity>; words: number }>();

/** Words in a page, cached per document and entity set. */
export function pageWords(page: Page, entities: Record<Id, Entity>): number {
  const hit = wordCache.get(page.content);
  if (hit && hit.entities === entities) return hit.words;
  const words = countWords(docText(page.content, entities));
  wordCache.set(page.content, { entities, words });
  return words;
}
