import { mapNodes, entityDisplay, walk } from '@/core/richdoc';
import type { Board, Entity, EntityAlias, EntityField, Id, Page, RichDoc, RichNode, StoryGraph } from '@/core/types';

/**
 * Pure logic for entities: where they are used, finding plain-text mentions,
 * turning them into references, and merging. No store access here.
 */

/* ------------------------------------------------------------------ */
/* Text blocks and excerpts                                           */
/* ------------------------------------------------------------------ */

export interface TextBlock {
  /** Plain text of one paragraph-like block; references show their current text. */
  text: string;
  /** Where entity references sit inside `text`. */
  refs: { start: number; end: number; entityId: Id }[];
}

export interface Excerpt {
  before: string;
  match: string;
  after: string;
}

const INLINE = new Set(['text', 'entityRef', 'hardBreak', 'footnote']);

/** The text of every paragraph-like block in a document, with reference positions. */
export function textBlocks(doc: RichNode | null | undefined, entities: Record<Id, Entity> = {}): TextBlock[] {
  const out: TextBlock[] = [];
  if (!doc) return out;
  const visit = (node: RichNode) => {
    if (node.content?.some((c) => INLINE.has(c.type))) {
      let text = '';
      const refs: TextBlock['refs'] = [];
      const inline = (n: RichNode) => {
        if (n.type === 'text') text += n.text ?? '';
        else if (n.type === 'hardBreak') text += '\n';
        else if (n.type === 'entityRef') {
          const shown = entityDisplay(entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback);
          refs.push({ start: text.length, end: text.length + shown.length, entityId: n.attrs?.entityId });
          text += shown;
        } else n.content?.forEach(inline);
      };
      node.content.forEach(inline);
      if (text) out.push({ text, refs });
      return;
    }
    node.content?.forEach(visit);
  };
  visit(doc);
  return out;
}

export function excerptAt(text: string, start: number, end: number, radius = 48): Excerpt {
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const a = Math.max(0, start - radius);
  const b = Math.min(text.length, end + radius);
  return {
    before: (a > 0 ? '…' : '') + flat(text.slice(a, start)),
    match: flat(text.slice(start, end)),
    after: flat(text.slice(end, b)) + (b < text.length ? '…' : ''),
  };
}

/** Short excerpts around each reference to an entity. */
export function refExcerpts(doc: RichNode, entities: Record<Id, Entity>, entityId: Id, radius = 48, limit = Infinity): Excerpt[] {
  const out: Excerpt[] = [];
  for (const block of textBlocks(doc, entities)) {
    for (const r of block.refs) {
      if (r.entityId !== entityId) continue;
      out.push(excerptAt(block.text, r.start, r.end, radius));
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Usage counts                                                       */
/* ------------------------------------------------------------------ */

const refCache = new WeakMap<object, Map<Id, number>>();

/** Reference count per entity id in one document (cached per document object). */
export function docRefCounts(doc: RichNode): Map<Id, number> {
  let m = refCache.get(doc);
  if (!m) {
    m = new Map();
    walk(doc, (n) => {
      if (n.type === 'entityRef' && n.attrs?.entityId) m!.set(n.attrs.entityId, (m!.get(n.attrs.entityId) ?? 0) + 1);
    });
    refCache.set(doc, m);
  }
  return m;
}

/** Reference counts for every entity across all pages. */
export function countAllRefs(pages: Record<Id, Page>): Record<Id, number> {
  const out: Record<Id, number> = {};
  for (const p of Object.values(pages)) {
    for (const [id, n] of docRefCounts(p.content)) out[id] = (out[id] ?? 0) + n;
  }
  return out;
}

export interface PageUse {
  pageId: Id;
  count: number;
}

export interface EntityUsage {
  total: number;
  pages: PageUse[];
  /** Uses per alias id; the key '' is the entity's own name. */
  byForm: Record<string, number>;
}

/** Where an entity is referenced in pages, in `order`. */
export function entityUsage(pages: Record<Id, Page>, order: Id[], entityId: Id): EntityUsage {
  const usage: EntityUsage = { total: 0, pages: [], byForm: {} };
  const seen = new Set<Id>();
  const ids = [...order, ...Object.keys(pages).filter((id) => !order.includes(id))];
  for (const id of ids) {
    const p = pages[id];
    if (!p || seen.has(id)) continue;
    seen.add(id);
    if (!docRefCounts(p.content).has(entityId)) continue;
    let count = 0;
    walk(p.content, (n) => {
      if (n.type === 'entityRef' && n.attrs?.entityId === entityId) {
        count++;
        const key = n.attrs?.aliasId ?? '';
        usage.byForm[key] = (usage.byForm[key] ?? 0) + 1;
      }
    });
    usage.total += count;
    usage.pages.push({ pageId: id, count });
  }
  return usage;
}

/* ------------------------------------------------------------------ */
/* Story use                                                          */
/* ------------------------------------------------------------------ */

export interface NodeUse {
  nodeId: Id;
  title: string;
  /** Number of lines the entity speaks. */
  speaks: number;
  location: boolean;
  linked: boolean;
}

export function storyUses(story: StoryGraph | null, entityId: Id): NodeUse[] {
  if (!story) return [];
  const out: NodeUse[] = [];
  for (const n of story.nodes) {
    const speaks = n.script.reduce((c, b) => c + (b.type === 'line' && b.speakerId === entityId ? 1 : 0), 0);
    const location = n.locationId === entityId;
    const linked = n.entityIds.includes(entityId);
    if (speaks || location || linked) out.push({ nodeId: n.id, title: n.title, speaks, location, linked });
  }
  return out;
}

export function storyUseCounts(story: StoryGraph | null): Record<Id, number> {
  const out: Record<Id, number> = {};
  if (!story) return out;
  const add = (id: Id | null | undefined) => {
    if (id) out[id] = (out[id] ?? 0) + 1;
  };
  for (const n of story.nodes) {
    add(n.locationId);
    n.entityIds.forEach(add);
    for (const b of n.script) if (b.type === 'line') add(b.speakerId);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Unlinked mentions                                                  */
/* ------------------------------------------------------------------ */

export interface Form {
  /** Alias id, or null for the entity's own name. */
  aliasId: Id | null;
  text: string;
  label: string;
}

/** Every written form of an entity that text may use: its name, then each alias with a value. */
export function entityForms(entity: Entity): Form[] {
  const forms: Form[] = [];
  const seen = new Set<string>();
  const push = (aliasId: Id | null, text: string, label: string) => {
    const t = text.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    forms.push({ aliasId, text: t, label });
  };
  push(null, entity.name, 'Name');
  for (const a of entity.aliases) push(a.id, a.value, a.label || 'Other form');
  return forms;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word matcher for any of the forms; longer forms win over shorter ones. */
export function formsMatcher(forms: Form[], matchCase: boolean): RegExp | null {
  if (!forms.length) return null;
  const alts = [...forms].sort((a, b) => b.text.length - a.text.length).map((f) => escapeRe(f.text));
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alts.join('|')})(?![\\p{L}\\p{N}_])`, matchCase ? 'gu' : 'giu');
}

function countInDoc(doc: RichNode, matcher: RegExp): number {
  let n = 0;
  walk(doc, (node) => {
    if (node.type === 'text' && node.text) n += node.text.match(matcher)?.length ?? 0;
  });
  return n;
}

/** Pages whose plain text mentions the entity by one of its forms. */
export function scanUnlinked(pages: Record<Id, Page>, order: Id[], entity: Entity, matchCase: boolean): PageUse[] {
  const matcher = formsMatcher(entityForms(entity), matchCase);
  if (!matcher) return [];
  const out: PageUse[] = [];
  const ids = [...order, ...Object.keys(pages).filter((id) => !order.includes(id))];
  for (const id of ids) {
    const p = pages[id];
    if (!p) continue;
    matcher.lastIndex = 0;
    const count = countInDoc(p.content, matcher);
    if (count) out.push({ pageId: id, count });
  }
  return out;
}

/** Turn plain-text mentions in one document into entity references. */
export function linkUnlinked(doc: RichDoc, entity: Entity, matchCase: boolean): { doc: RichDoc; count: number } {
  const forms = entityForms(entity);
  const matcher = formsMatcher(forms, matchCase);
  if (!matcher) return { doc, count: 0 };
  const byText = new Map(forms.map((f) => [matchCase ? f.text : f.text.toLowerCase(), f] as const));
  let count = 0;
  const r = mapNodes(doc, (node) => {
    if (node.type !== 'text' || !node.text) return node;
    matcher.lastIndex = 0;
    if (!matcher.test(node.text)) return node;
    matcher.lastIndex = 0;
    const out: RichNode[] = [];
    let last = 0;
    for (const m of node.text.matchAll(matcher)) {
      const i = m.index ?? 0;
      if (i > last) out.push({ ...node, text: node.text.slice(last, i) });
      const form = byText.get(matchCase ? m[0] : m[0].toLowerCase());
      const ref: RichNode = { type: 'entityRef', attrs: { entityId: entity.id, aliasId: form?.aliasId ?? null, fallback: m[0] } };
      if (node.marks) ref.marks = node.marks;
      out.push(ref);
      last = i + m[0].length;
      count++;
    }
    if (last < node.text.length) out.push({ ...node, text: node.text.slice(last) });
    return out;
  });
  return { doc: (r as RichDoc) ?? doc, count };
}

/* ------------------------------------------------------------------ */
/* Merging                                                            */
/* ------------------------------------------------------------------ */

export interface MergePlan {
  /** Aliases to add to the target. */
  addAliases: EntityAlias[];
  addFields: EntityField[];
  /** For a reference to the source: its alias id -> the alias id to use on the target. Key '' is the source's name. */
  aliasMap: Record<string, string | null>;
}

/**
 * Work out how the source's forms carry over to the target, so text reads the
 * same after the merge. `makeId` supplies ids for new aliases.
 */
export function planMerge(source: Entity, target: Entity, makeId: () => Id): MergePlan {
  const addAliases: EntityAlias[] = [];
  const aliasMap: Record<string, string | null> = {};
  const norm = (s: string) => s.trim().toLowerCase();

  const place = (key: string, label: string, value: string) => {
    if (norm(value) === norm(target.name)) {
      aliasMap[key] = null;
      return;
    }
    const existing = [...target.aliases, ...addAliases].find((a) => norm(a.value) === norm(value));
    if (existing) {
      aliasMap[key] = existing.id;
      return;
    }
    const alias: EntityAlias = { id: makeId(), label, value };
    addAliases.push(alias);
    aliasMap[key] = alias.id;
  };

  place('', 'Former name', source.name);
  for (const a of source.aliases) place(a.id, a.label, a.value);

  const have = new Set(target.fields.map((f) => `${norm(f.label)}\u0000${norm(f.value)}`));
  const addFields = source.fields.filter((f) => !have.has(`${norm(f.label)}\u0000${norm(f.value)}`)).map((f) => ({ ...f, id: makeId() }));
  return { addAliases, addFields, aliasMap };
}

/** Point references to `from` at `to`, mapping alias ids through the plan. */
export function moveEntityRefs(doc: RichDoc, from: Id, to: Id, aliasMap: Record<string, string | null>): RichDoc {
  const r = mapNodes(doc, (node) => {
    if (node.type !== 'entityRef' || node.attrs?.entityId !== from) return node;
    const key = node.attrs?.aliasId ?? '';
    return { ...node, attrs: { ...node.attrs, entityId: to, aliasId: aliasMap[key] ?? null } };
  });
  return (r as RichDoc) ?? doc;
}

/** Move speaker, location and link references in a story (mutates; use on an immer draft). */
export function mergeInStory(g: StoryGraph, from: Id, to: Id): void {
  for (const n of g.nodes) {
    if (n.locationId === from) n.locationId = to;
    if (n.entityIds.includes(from)) {
      n.entityIds = n.entityIds.filter((x) => x !== from);
      if (!n.entityIds.includes(to)) n.entityIds.push(to);
    }
    for (const b of n.script) if (b.type === 'line' && b.speakerId === from) b.speakerId = to;
  }
}

/** Retarget board items that point at an entity (mutates a draft). Returns how many changed. */
export function mergeInBoard(b: Board, from: Id, to: Id): number {
  let n = 0;
  for (const item of b.items) {
    if (item.ref?.kind === 'entity' && item.ref.id === from) {
      item.ref = { kind: 'entity', id: to };
      n++;
    }
  }
  return n;
}
