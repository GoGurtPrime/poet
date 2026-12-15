import { describe, expect, it } from 'vitest';
import { buildMatcher, replaceText } from '@/core/richdoc';
import type { Board, Entity, Page, RichDoc, StoryGraph } from '@/core/types';
import { replaceInBoard, replaceInStory, runSearch, type SearchInput } from './logic';

const para = (...content: any[]): RichDoc => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const txt = (text: string) => ({ type: 'text', text });
const page = (id: string, title: string, content: RichDoc): Page => ({ id, title, depth: 0, content, createdAt: '', updatedAt: '' });
const alice: Entity = { id: 'a', kind: 'character', name: 'Alice', aliases: [], color: null, summary: 'A baker', fields: [], notes: 'Loves bread', imageMediaId: null, createdAt: '', updatedAt: '' };

const story = {
  endings: [], edges: [], variables: [],
  nodes: [
    {
      id: 'n1', kind: 'scene', title: 'Bakery', summary: '', lanes: [], row: 0, side: false, entityIds: [],
      script: [
        { id: 'l1', type: 'line', speakerId: 'a', text: 'Fresh bread today.' },
        { id: 'c1', type: 'choice', prompt: 'Buy bread?', options: [{ id: 'o1', text: 'Yes, bread', edgeId: null }] },
      ],
    },
  ],
} as unknown as StoryGraph;

const board = { id: 'b1', name: 'Ideas', items: [{ id: 'i1', type: 'note', x: 0, y: 0, w: 1, h: 1, z: 0, text: 'bread and butter' }], strokes: [], connectors: [], view: { x: 0, y: 0, zoom: 1 }, createdAt: '', updatedAt: '' } as Board;

const input: SearchInput = {
  pages: {
    p1: page('p1', 'One', para(txt('Bread is good. '), { type: 'entityRef', attrs: { entityId: 'a', aliasId: null, fallback: 'Alice' } }, txt(' ate bread.'))),
    p2: page('p2', 'Two', para(txt('Nothing here'))),
  },
  order: ['p1', 'p2'],
  entities: { a: alice },
  story,
  boards: { b1: board },
};
const all = { pages: true, entities: true, story: true, boards: true };

describe('runSearch', () => {
  it('finds across scopes', () => {
    const r = runSearch(input, 'bread', { matchCase: false, wholeWord: true }, all);
    expect(r.groups.map((g) => g.key)).toEqual(['page:p1', 'entity:a', 'node:n1', 'board:b1']);
    expect(r.groups[0].count).toBe(2);
    expect(r.groups[2].count).toBe(3);
    expect(r.total).toBe(2 + 1 + 3 + 1);
  });

  it('respects match case and scope', () => {
    const r = runSearch(input, 'bread', { matchCase: true, wholeWord: false }, { ...all, entities: false, story: false });
    expect(r.groups.map((g) => g.key)).toEqual(['page:p1', 'board:b1']);
    expect(r.groups[0].count).toBe(1);
  });

  it('flags matches inside linked entity names and does not count them as replaceable', () => {
    const r = runSearch(input, 'Alice', { matchCase: true, wholeWord: true }, { ...all, entities: false });
    expect(r.groups[0].count).toBe(1);
    expect(r.groups[0].hits[0].linked).toBe(true);
    expect(r.groups[0].replaceable).toBe(0);
    expect(r.linked).toBe(1);
    expect(r.entityMatch?.id).toBe('a');
  });

  it('shows excerpts around the match', () => {
    const r = runSearch(input, 'good', { matchCase: false, wholeWord: true }, all);
    expect(r.groups[0].hits[0]).toMatchObject({ match: 'good' });
    expect(r.groups[0].hits[0].before.endsWith('is ')).toBe(true);
  });
});

describe('replace', () => {
  it('replaces in pages, scripts and boards', () => {
    const m = buildMatcher('bread', { matchCase: false })!;
    const out = replaceText(input.pages.p1.content, m, 'cake');
    expect(out.count).toBe(2);
    const s = structuredClone(story);
    expect(replaceInStory(s, m, 'cake')).toBe(3);
    expect((s.nodes[0].script[0] as any).text).toBe('Fresh cake today.');
    const b = structuredClone(board);
    expect(replaceInBoard(b, m, 'cake')).toBe(1);
    expect(b.items[0].text).toBe('cake and butter');
  });
});
