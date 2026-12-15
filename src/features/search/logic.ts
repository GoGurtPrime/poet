import { buildMatcher, countTextMatches } from '@/core/richdoc';
import type { Board, Entity, Id, Page, StoryGraph, StoryNode } from '@/core/types';
import { excerptAt, textBlocks, type Excerpt } from '@/features/entities/logic';

/** Pure logic for find and replace across a project. */

export interface SearchOptions {
  matchCase: boolean;
  wholeWord: boolean;
}

export interface SearchScope {
  pages: boolean;
  entities: boolean;
  story: boolean;
  boards: boolean;
}

export interface Hit extends Excerpt {
  /** What was matched in: "Name", "Notes", "Line", ... */
  label?: string;
  /** The match is the shown text of a linked entity, so it cannot be replaced here. */
  linked?: boolean;
}

export interface Group {
  key: string;
  kind: 'page' | 'entity' | 'node' | 'board';
  id: Id;
  title: string;
  /** All matches in this item. */
  count: number;
  /** Matches that Replace all would change. */
  replaceable: number;
  /** The first few, for display. */
  hits: Hit[];
}

export interface SearchInput {
  pages: Record<Id, Page>;
  order: Id[];
  entities: Record<Id, Entity>;
  story: StoryGraph | null;
  boards: Record<Id, Board>;
}

export interface SearchResult {
  groups: Group[];
  total: number;
  /** Matches that Replace all would change, by kind. */
  replaceable: { pages: number; script: number; boards: number };
  /** Matches that are shown names of linked entities. */
  linked: number;
  /** An entity whose name or form equals the query, if any. */
  entityMatch: Entity | null;
}

export const MAX_HITS_PER_GROUP = 5;
export const MAX_GROUPS = 300;

export const emptyResult = (): SearchResult => ({ groups: [], total: 0, replaceable: { pages: 0, script: 0, boards: 0 }, linked: 0, entityMatch: null });

/** Every piece of script text that can be searched and replaced, with a label. */
export function scriptTexts(node: StoryNode): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = [];
  for (const b of node.script) {
    if (b.type === 'line') out.push({ label: 'Line', text: b.text });
    else if (b.type === 'narration') out.push({ label: 'Narration', text: b.text });
    else if (b.type === 'direction') out.push({ label: 'Direction', text: b.text });
    else if (b.type === 'choice') {
      out.push({ label: 'Choice', text: b.prompt });
      for (const o of b.options) out.push({ label: 'Option', text: o.text });
    }
  }
  return out;
}

/** Replace in every script text of a story, mutating (use on an immer draft). Returns the count. */
export function replaceInStory(g: StoryGraph, matcher: RegExp, replacement: string): number {
  let n = 0;
  const fix = (s: string) =>
    s.replace(matcher, () => {
      n++;
      return replacement;
    });
  for (const node of g.nodes) {
    for (const b of node.script) {
      if (b.type === 'line' || b.type === 'narration' || b.type === 'direction') b.text = fix(b.text);
      else if (b.type === 'choice') {
        b.prompt = fix(b.prompt);
        for (const o of b.options) o.text = fix(o.text);
      }
    }
  }
  return n;
}

/** Replace in the text of board items, mutating. Returns the count. */
export function replaceInBoard(b: Board, matcher: RegExp, replacement: string): number {
  let n = 0;
  for (const item of b.items) {
    if (!item.text) continue;
    item.text = item.text.replace(matcher, () => {
      n++;
      return replacement;
    });
  }
  return n;
}

function textHits(text: string, matcher: RegExp, label?: string): { count: number; hits: Hit[] } {
  let count = 0;
  const hits: Hit[] = [];
  for (const m of text.matchAll(matcher)) {
    count++;
    if (hits.length < MAX_HITS_PER_GROUP) {
      const i = m.index ?? 0;
      hits.push({ ...excerptAt(text, i, i + m[0].length), label });
    }
  }
  return { count, hits };
}

/** Run a search. The query must be non-empty. */
export function runSearch(input: SearchInput, query: string, opts: SearchOptions, scope: SearchScope): SearchResult {
  const matcher = buildMatcher(query, opts);
  const result = emptyResult();
  if (!matcher) return result;

  const push = (g: Group) => {
    result.total += g.count;
    if (result.groups.length < MAX_GROUPS) result.groups.push(g);
  };

  if (scope.pages) {
    const ids = [...input.order, ...Object.keys(input.pages).filter((id) => !input.order.includes(id))];
    for (const id of ids) {
      const page = input.pages[id];
      if (!page) continue;
      let count = 0;
      let linked = 0;
      const hits: Hit[] = [];
      for (const block of textBlocks(page.content, input.entities)) {
        for (const m of block.text.matchAll(matcher)) {
          const start = m.index ?? 0;
          const end = start + m[0].length;
          const isLinked = block.refs.some((r) => start < r.end && end > r.start);
          count++;
          if (isLinked) linked++;
          if (hits.length < MAX_HITS_PER_GROUP) hits.push({ ...excerptAt(block.text, start, end), linked: isLinked || undefined });
        }
      }
      if (!count) continue;
      const replaceable = countTextMatches(page.content, matcher);
      result.replaceable.pages += replaceable;
      result.linked += linked;
      push({ key: `page:${id}`, kind: 'page', id, title: page.title || 'Untitled', count, replaceable, hits });
    }
  }

  if (scope.entities) {
    for (const e of Object.values(input.entities)) {
      let count = 0;
      const hits: Hit[] = [];
      const add = (text: string, label: string) => {
        if (!text) return;
        const r = textHits(text, matcher, label);
        count += r.count;
        for (const h of r.hits) if (hits.length < MAX_HITS_PER_GROUP) hits.push(h);
      };
      add(e.name, 'Name');
      e.aliases.forEach((a) => add(a.value, a.label || 'Other form'));
      add(e.summary, 'Summary');
      e.fields.forEach((f) => add(f.value, f.label || 'Field'));
      add(e.notes, 'Notes');
      if (count) push({ key: `entity:${e.id}`, kind: 'entity', id: e.id, title: e.name || 'Untitled', count, replaceable: 0, hits });
    }
  }

  if (scope.story && input.story) {
    for (const node of input.story.nodes) {
      let count = 0;
      const hits: Hit[] = [];
      for (const t of scriptTexts(node)) {
        if (!t.text) continue;
        const r = textHits(t.text, matcher, t.label);
        count += r.count;
        for (const h of r.hits) if (hits.length < MAX_HITS_PER_GROUP) hits.push(h);
      }
      if (!count) continue;
      result.replaceable.script += count;
      push({ key: `node:${node.id}`, kind: 'node', id: node.id, title: node.title || 'Scene', count, replaceable: count, hits });
    }
  }

  if (scope.boards) {
    for (const board of Object.values(input.boards)) {
      let count = 0;
      const hits: Hit[] = [];
      for (const item of board.items) {
        if (!item.text) continue;
        const r = textHits(item.text, matcher, item.type === 'text' ? 'Text' : 'Note');
        count += r.count;
        for (const h of r.hits) if (hits.length < MAX_HITS_PER_GROUP) hits.push(h);
      }
      if (!count) continue;
      result.replaceable.boards += count;
      push({ key: `board:${board.id}`, kind: 'board', id: board.id, title: board.name || 'Board', count, replaceable: count, hits });
    }
  }

  const q = query.trim().toLowerCase();
  if (q) {
    result.entityMatch =
      Object.values(input.entities).find((e) => e.name.trim().toLowerCase() === q || e.aliases.some((a) => a.value.trim().toLowerCase() === q)) ?? null;
  }
  return result;
}
