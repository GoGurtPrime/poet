import type { IconName } from '@/ui';
import type { Entity, EntityKind } from '@/core/types';

export const BUILTIN_KINDS = ['character', 'location', 'event', 'item', 'group', 'term'] as const;

const SINGULAR: Record<string, string> = { character: 'Character', location: 'Location', event: 'Event', item: 'Item', group: 'Group', term: 'Term' };
const PLURAL: Record<string, string> = { character: 'Characters', location: 'Locations', event: 'Events', item: 'Items', group: 'Groups', term: 'Terms' };
const ICONS: Record<string, IconName> = { character: 'character', location: 'location', event: 'event', item: 'item', group: 'group', term: 'term' };

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export const kindLabel = (kind: EntityKind) => SINGULAR[kind] ?? (cap(kind.trim()) || 'Other');
export const kindPlural = (kind: EntityKind) => PLURAL[kind] ?? (cap(kind.trim()) || 'Other');
export const kindIcon = (kind: EntityKind): IconName => ICONS[kind] ?? 'entities';

/** Built-in kinds first, then the project's own kinds alphabetically. */
export function orderedKinds(entities: Entity[]): string[] {
  const custom = [...new Set(entities.map((e) => e.kind).filter((k) => !(BUILTIN_KINDS as readonly string[]).includes(k)))].sort((a, b) => a.localeCompare(b));
  return [...BUILTIN_KINDS, ...custom];
}

/** Entities just created from the panel; their view selects the name field once. */
const fresh = new Set<string>();
export const markFresh = (id: string) => void fresh.add(id);
export const takeFresh = (id: string) => fresh.delete(id);
