import { describe, expect, it } from 'vitest';
import { docText } from '@/core/richdoc';
import type { Entity, Page, RichDoc, StoryGraph } from '@/core/types';
import { countAllRefs, entityForms, entityUsage, linkUnlinked, mergeInStory, moveEntityRefs, planMerge, refExcerpts, scanUnlinked, textBlocks } from './logic';

const ent = (id: string, name: string, aliases: Entity['aliases'] = []): Entity => ({
  id, kind: 'character', name, aliases, color: null, summary: '', fields: [], notes: '', imageMediaId: null, createdAt: '', updatedAt: '',
});
const para = (...content: any[]): RichDoc => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const txt = (text: string, marks?: any[]) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const ref = (entityId: string, aliasId: string | null = null, fallback = '') => ({ type: 'entityRef', attrs: { entityId, aliasId, fallback } });
const page = (id: string, content: RichDoc): Page => ({ id, title: id, depth: 0, content, createdAt: '', updatedAt: '' });

const alice = ent('a', 'Alice Rowe', [{ id: 'al1', label: 'First name', value: 'Alice' }]);

describe('textBlocks and excerpts', () => {
  it('resolves references and reports positions', () => {
    const doc = para(txt('Then '), ref('a', 'al1'), txt(' left.'));
    const blocks = textBlocks(doc, { a: alice });
    expect(blocks[0].text).toBe('Then Alice left.');
    expect(blocks[0].refs[0]).toEqual({ start: 5, end: 10, entityId: 'a' });
    const ex = refExcerpts(doc, { a: alice }, 'a', 3);
    expect(ex[0]).toEqual({ before: '…en ', match: 'Alice', after: ' le…' });
  });
});

describe('usage', () => {
  const pages = {
    p1: page('p1', para(ref('a'), txt(' and '), ref('a', 'al1'))),
    p2: page('p2', para(txt('nothing'))),
    p3: page('p3', para(ref('b'))),
  };
  it('counts per entity and per form', () => {
    expect(countAllRefs(pages)).toEqual({ a: 2, b: 1 });
    const u = entityUsage(pages, ['p1', 'p2', 'p3'], 'a');
    expect(u.total).toBe(2);
    expect(u.pages).toEqual([{ pageId: 'p1', count: 2 }]);
    expect(u.byForm).toEqual({ '': 1, al1: 1 });
  });
});

describe('unlinked mentions', () => {
  it('lists forms without blanks or duplicates', () => {
    const e = ent('a', 'Alice', [{ id: 'x', label: '', value: ' ' }, { id: 'y', label: 'Same', value: 'Alice' }, { id: 'z', label: 'Nick', value: 'Al' }]);
    expect(entityForms(e).map((f) => f.text)).toEqual(['Alice', 'Al']);
  });

  it('scans whole words, case-sensitive by default', () => {
    const pages = { p1: page('p1', para(txt('Alice Rowe met alice and Alicen. Alice smiled.'))) };
    expect(scanUnlinked(pages, ['p1'], alice, true)).toEqual([{ pageId: 'p1', count: 2 }]);
    expect(scanUnlinked(pages, ['p1'], alice, false)).toEqual([{ pageId: 'p1', count: 3 }]);
  });

  it('prefers the longest form and links with the right alias', () => {
    const doc = para(txt('Alice Rowe smiled; Alice nodded.', [{ type: 'italic' }]));
    const { doc: out, count } = linkUnlinked(doc, alice, true);
    expect(count).toBe(2);
    const kids = out.content![0].content!;
    const refs = kids.filter((n) => n.type === 'entityRef');
    expect(refs.map((r) => r.attrs!.aliasId)).toEqual([null, 'al1']);
    expect(refs[0].attrs!.fallback).toBe('Alice Rowe');
    expect(refs[0].marks).toEqual([{ type: 'italic' }]);
    expect(docText(out, { a: alice })).toBe('Alice Rowe smiled; Alice nodded.');
    expect(linkUnlinked(out, alice, true).count).toBe(0);
  });
});

describe('merge', () => {
  const src = ent('s', 'Ally', [{ id: 's1', label: 'Nickname', value: 'Al' }]);
  const tgt = ent('t', 'Alice Rowe', [{ id: 'al1', label: 'First name', value: 'Al' }]);
  let n = 0;
  const plan = planMerge(src, tgt, () => `new${++n}`);

  it('keeps wording by mapping forms to aliases', () => {
    expect(plan.addAliases).toEqual([{ id: 'new1', label: 'Former name', value: 'Ally' }]);
    expect(plan.aliasMap).toEqual({ '': 'new1', s1: 'al1' });
  });

  it('moves references and story links', () => {
    const doc = para(ref('s'), ref('s', 's1'), ref('other'));
    const out = moveEntityRefs(doc, 's', 't', plan.aliasMap);
    const refs = out.content![0].content!.map((r) => r.attrs);
    expect(refs).toEqual([
      { entityId: 't', aliasId: 'new1', fallback: '' },
      { entityId: 't', aliasId: 'al1', fallback: '' },
      { entityId: 'other', aliasId: null, fallback: '' },
    ]);
  });

  it('merges story references', () => {
    const g = {
      endings: [], edges: [], variables: [],
      nodes: [{ id: 'n', kind: 'scene', title: '', summary: '', lanes: [], row: 0, side: false, locationId: 's', entityIds: ['s', 't'], script: [{ id: 'l', type: 'line', speakerId: 's', text: 'hi' }] }],
    } as unknown as StoryGraph;
    mergeInStory(g, 's', 't');
    expect(g.nodes[0].locationId).toBe('t');
    expect(g.nodes[0].entityIds).toEqual(['t']);
    expect((g.nodes[0].script[0] as any).speakerId).toBe('t');
  });
});
