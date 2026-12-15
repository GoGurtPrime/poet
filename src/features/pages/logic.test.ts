import { describe, expect, it } from 'vitest';
import { reorder, shiftBlock, siblingTarget, type Row } from './logic';

const rows = (s: string): Row[] => s.split(' ').map((t) => ({ id: t[0], depth: Number(t[1]) }));
const show = (r: Row[]) => r.map((x) => `${x.id}${x.depth}`).join(' ');

describe('outline', () => {
  const base = rows('a0 b1 c1 d0 e1 f0');
  it('moves a chapter with its nested pages', () => {
    expect(show(reorder(base, 'a', 'f'))).toBe('d0 e1 a0 b1 c1 f0');
    expect(show(reorder(base, 'd', null))).toBe('a0 b1 c1 f0 d0 e1');
  });
  it('keeps depths valid', () => {
    expect(show(reorder(base, 'e', 'a'))).toBe('e0 a0 b1 c1 d0 f0');
    expect(show(reorder(base, 'c', 'f'))).toBe('a0 b1 d0 e1 c1 f0');
  });
  it('finds siblings', () => {
    expect(siblingTarget(base, 'd', 'up')).toBe('a');
    expect(siblingTarget(base, 'a', 'up')).toBeUndefined();
    expect(siblingTarget(base, 'd', 'down')).toBe(null);
    expect(siblingTarget(base, 'a', 'down')).toBe('f');
    expect(siblingTarget(base, 'c', 'down')).toBeUndefined();
    expect(siblingTarget(base, 'c', 'up')).toBe('b');
  });
  it('indents and outdents', () => {
    expect(shiftBlock(base, 'a', 1)).toBeNull();
    expect(show(shiftBlock(base, 'd', 1)!)).toBe('a0 b1 c1 d1 e2 f0');
    expect(shiftBlock(rows('a0 b1 c2 d0'), 'a', 1)).toBeNull();
    expect(show(shiftBlock(base, 'b', -1)!)).toBe('a0 b0 c1 d0 e1 f0');
  });
});
