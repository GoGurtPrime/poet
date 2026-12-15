import { describe, expect, it } from 'vitest';
import type { Entity } from '@/core/types';
import { buildEntityItems } from './entityItems';

const entity = (id: string, name: string, aliases: [string, string][] = []): Entity => ({
  id,
  kind: 'character',
  name,
  aliases: aliases.map(([aid, value]) => ({ id: aid, label: 'Nickname', value })),
  color: null,
  summary: '',
  fields: [],
  notes: '',
  imageMediaId: null,
  createdAt: '',
  updatedAt: '',
});

const entities = {
  e1: entity('e1', 'Elizabeth Bennet', [['a1', 'Lizzy']]),
  e2: entity('e2', 'Fitzwilliam Darcy', [['a2', 'Mr Darcy']]),
  e3: entity('e3', 'Jane Bennet'),
};

describe('buildEntityItems', () => {
  it('lists every entity by name when nothing is typed, without a create row', () => {
    const items = buildEntityItems('', entities);
    expect(items.map((i) => i.label)).toEqual(['Elizabeth Bennet', 'Fitzwilliam Darcy', 'Jane Bennet']);
  });

  it('ranks names that start with the query first and offers to create last', () => {
    const items = buildEntityItems('ben', entities);
    expect(items.map((i) => i.label)).toEqual(['Elizabeth Bennet', 'Jane Bennet', 'Create character “ben”']);
  });

  it('offers a matching alias as its own form', () => {
    const items = buildEntityItems('liz', entities);
    expect(items[0]).toMatchObject({ type: 'entity', entityId: 'e1', aliasId: 'a1', label: 'Lizzy' });
    expect(items[1]).toMatchObject({ type: 'entity', entityId: 'e1', aliasId: null });
  });

  it('does not offer to create a name that exists', () => {
    expect(buildEntityItems('lizzy', entities).some((i) => i.type === 'create')).toBe(false);
    expect(buildEntityItems('Jane Bennet', entities).some((i) => i.type === 'create')).toBe(false);
  });

  it('keeps the typed capitalisation in the create row', () => {
    const items = buildEntityItems(' Mary ', entities);
    expect(items.at(-1)).toMatchObject({ type: 'create', name: 'Mary', kind: 'character' });
  });
});
