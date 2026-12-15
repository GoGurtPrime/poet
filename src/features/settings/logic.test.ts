import { describe, expect, it } from 'vitest';
import type { Board, Cover, Entity, Page } from '@/core/types';
import { describeUse, formatBytes, mediaUsage } from './logic';

describe('mediaUsage', () => {
  it('counts uses by place', () => {
    const page = { id: 'p', content: { type: 'doc', content: [{ type: 'image', attrs: { mediaId: 'm1' } }, { type: 'paragraph', content: [] }, { type: 'audio', attrs: { mediaId: 'm2' } }] } } as unknown as Page;
    const board = { id: 'b', items: [{ id: 'i', mediaId: 'm1' }, { id: 'j' }] } as unknown as Board;
    const ent = { id: 'e', imageMediaId: 'm3' } as unknown as Entity;
    const u = mediaUsage({ p: page }, { b: board }, { e: ent }, { imageMediaId: 'm1' } as Cover);
    expect(u.m1).toEqual({ pages: 1, boards: 1, cover: 1, entities: 0, total: 3 });
    expect(u.m3.entities).toBe(1);
    expect(u.nope).toBeUndefined();
    expect(describeUse(u.m1)).toBe('1 in pages, 1 on boards, cover');
    expect(describeUse(undefined)).toBe('Not used');
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
