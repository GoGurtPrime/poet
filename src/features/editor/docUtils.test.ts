import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT } from '@/core/units';
import type { RichDoc } from '@/core/types';
import { collectFootnotes, cssLengthToPt, fileTitle, layoutDiff, sanitizeDoc, toStoredDoc } from './docUtils';

const freeze = <T,>(o: T): T => {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};

describe('sanitizeDoc', () => {
  it('returns the same reference for a clean document', () => {
    const doc: RichDoc = freeze({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi', marks: [{ type: 'bold' }] }] }] });
    expect(sanitizeDoc(doc)).toBe(doc);
  });

  it('drops unknown marks and empty text without mutating', () => {
    const doc: RichDoc = freeze({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'a', marks: [{ type: 'code' }, { type: 'italic' }] },
            { type: 'text', text: '' },
            { type: 'text', text: 'b', marks: [{ type: 'code' }] },
          ],
        },
      ],
    });
    expect(sanitizeDoc(doc)).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a', marks: [{ type: 'italic' }] }, { type: 'text', text: 'b' }] }],
    });
  });

  it('keeps the content of unknown nodes', () => {
    const doc: RichDoc = {
      type: 'doc',
      content: [
        { type: 'codeBlock', content: [{ type: 'text', text: 'x = 1' }] },
        { type: 'callout', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'inside' }] }] },
        { type: 'widget' },
      ],
    };
    expect(sanitizeDoc(doc).content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'x = 1' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'inside' }] },
    ]);
  });

  it('gives an empty document for nothing', () => {
    expect(sanitizeDoc(null)).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(sanitizeDoc({ type: 'doc' })).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
  });
});

describe('collectFootnotes', () => {
  it('lists notes in document order', () => {
    const doc: RichDoc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'footnote', attrs: { id: 'f1', text: 'one' } }] },
        { type: 'columns', content: [{ type: 'column', content: [{ type: 'paragraph', content: [{ type: 'footnote', attrs: { id: 'f2', text: 'two' } }] }] }] },
      ],
    };
    expect(collectFootnotes(doc)).toEqual([
      { id: 'f1', text: 'one' },
      { id: 'f2', text: 'two' },
    ]);
  });
});

describe('layoutDiff', () => {
  it('is undefined when nothing differs', () => {
    expect(layoutDiff(DEFAULT_LAYOUT, { ...DEFAULT_LAYOUT, marginMm: { ...DEFAULT_LAYOUT.marginMm } })).toBeUndefined();
  });
  it('holds only what differs', () => {
    const next = { ...DEFAULT_LAYOUT, fontSizePt: 14, marginMm: { ...DEFAULT_LAYOUT.marginMm, left: 30 } };
    expect(layoutDiff(DEFAULT_LAYOUT, next)).toEqual({ fontSizePt: 14, marginMm: { ...DEFAULT_LAYOUT.marginMm, left: 30 } });
  });
});

describe('small helpers', () => {
  it('converts lengths to points', () => {
    expect(cssLengthToPt('12pt')).toBe(12);
    expect(cssLengthToPt('16px')).toBe(12);
    expect(cssLengthToPt('1.2em')).toBeNull();
    expect(cssLengthToPt('')).toBeNull();
  });
  it('strips file extensions', () => {
    expect(fileTitle('Rain on the roof.m4a')).toBe('Rain on the roof');
    expect(fileTitle('.mp3')).toBe('.mp3');
  });
});

describe('toStoredDoc', () => {
  it('writes only the documented attributes', () => {
    const doc: RichDoc = freeze({
      type: 'doc',
      content: [
        { type: 'orderedList', attrs: { start: 3, type: null }, content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: null, indent: 0 } }] }] },
        {
          type: 'paragraph',
          attrs: { textAlign: 'center', lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null },
          content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'https://a.example', target: '_blank', rel: 'noopener', class: null } }, { type: 'bold', attrs: {} }] }],
        },
      ],
    });
    expect(toStoredDoc(doc)).toEqual({
      type: 'doc',
      content: [
        { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: null, indent: 0 } }] }] },
        {
          type: 'paragraph',
          attrs: { textAlign: 'center', lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null },
          content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'https://a.example' } }, { type: 'bold' }] }],
        },
      ],
    });
  });
});
