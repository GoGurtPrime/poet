import type { Entity, EntityKind, Id } from '@/core/types';
import type { EntityItem } from './bridge';

/** Names for the built-in kinds; custom kinds show as they are stored. */
export const KIND_LABELS: Record<string, string> = {
  character: 'Character',
  location: 'Location',
  event: 'Event',
  item: 'Item',
  group: 'Group',
  term: 'Term',
};
export const kindLabel = (kind: EntityKind) => KIND_LABELS[kind] ?? kind;

/** 0 = starts with the query, 1 = a word starts with it, 2 = contains it, -1 = no match. */
function score(value: string, q: string): number {
  const v = value.toLowerCase();
  if (!v) return -1;
  if (v.startsWith(q)) return 0;
  const i = v.indexOf(q);
  if (i < 0) return -1;
  return /[\s\-'’.]/.test(v[i - 1]) ? 1 : 2;
}

/**
 * Rows for an entity list filtered by what was typed: each matching entity
 * under its name, each matching alias as its own row, and last an offer to
 * create a character with the typed name.
 */
export function buildEntityItems(query: string, entities: Record<Id, Entity>, opts: { limit?: number; createKinds?: EntityKind[] } = {}): EntityItem[] {
  const typed = query.trim();
  const q = typed.toLowerCase();
  const rows: { item: EntityItem; rank: number }[] = [];
  let exact = false;

  for (const e of Object.values(entities)) {
    const nameScore = q ? score(e.name, q) : 0;
    if (e.name.toLowerCase() === q) exact = true;
    let aliasHit = false;
    if (q) {
      for (const a of e.aliases) {
        const s = score(a.value, q);
        if (s < 0) continue;
        aliasHit = true;
        if (a.value.toLowerCase() === q) exact = true;
        rows.push({
          rank: s + 0.5,
          item: { type: 'entity', key: `${e.id}:${a.id}`, entityId: e.id, aliasId: a.id, label: a.value, detail: `${a.label ? `${a.label} of ` : ''}${e.name}`, kind: e.kind, color: e.color },
        });
      }
    }
    if (nameScore >= 0 || (!q && !aliasHit)) {
      rows.push({ rank: nameScore, item: { type: 'entity', key: e.id, entityId: e.id, aliasId: null, label: e.name || 'Unnamed', detail: kindLabel(e.kind), kind: e.kind, color: e.color } });
    }
  }

  rows.sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label));
  const items = rows.slice(0, opts.limit ?? 8).map((r) => r.item);

  if (typed && !exact) {
    for (const kind of opts.createKinds ?? ['character']) {
      items.push({ type: 'create', key: `create:${kind}`, name: typed, kind, label: `Create ${kindLabel(kind).toLowerCase()} “${typed}”` });
    }
  }
  return items;
}
