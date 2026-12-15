import { Mark, mergeAttributes } from '@tiptap/core';
import type { MarkType } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { FONTS } from '@/core/fonts';
import { cssLengthToPt } from '../docUtils';
import { declsToString, textStyleDecls } from '../styles';

export interface TextStyleAttrs {
  fontFamily: string | null;
  fontSizePt: number | null;
  color: string | null;
  letterSpacingEm: number | null;
  smallCaps: true | null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    poetTextStyle: {
      /** Set some text style attributes on the selection; null removes one. */
      setTextStyle: (attrs: Partial<TextStyleAttrs>) => ReturnType;
    };
  }
}

const EMPTY: TextStyleAttrs = { fontFamily: null, fontSizePt: null, color: null, letterSpacingEm: null, smallCaps: null };

const isEmpty = (attrs: Record<string, any>) => Object.keys(EMPTY).every((k) => attrs[k] == null);

const BLACKS = new Set(['black', '#000', '#000000', 'rgb(0, 0, 0)', 'windowtext', 'inherit', 'initial', 'currentcolor']);

function fontIdFromCss(family: string): string | null {
  const first = family.split(',')[0]?.replace(/["']/g, '').trim().toLowerCase();
  if (!first) return null;
  const hit = FONTS.find((f) => f.label.toLowerCase() === first || `${f.label.toLowerCase()} variable` === first || f.id === first);
  return hit?.id ?? null;
}

/** Read text style from a span: exactly when it is one of ours, cautiously when it was pasted from elsewhere. */
function readSpan(el: HTMLElement): TextStyleAttrs {
  if (el.hasAttribute('data-ts')) {
    const size = parseFloat(el.getAttribute('data-size-pt') ?? '');
    const ls = parseFloat(el.getAttribute('data-ls-em') ?? '');
    return {
      fontFamily: el.getAttribute('data-font') || null,
      fontSizePt: isFinite(size) ? size : null,
      color: el.getAttribute('data-color') || null,
      letterSpacingEm: isFinite(ls) ? ls : null,
      smallCaps: el.hasAttribute('data-small-caps') ? true : null,
    };
  }
  const s = el.style;
  const color = s.color && !BLACKS.has(s.color.toLowerCase()) ? s.color : null;
  // Word writes sizes in pt; web pages use px/em for everything and are better left to the page layout.
  const size = /pt$/i.test(s.fontSize) ? cssLengthToPt(s.fontSize) : null;
  const caps = s.fontVariantCaps === 'small-caps' || /small-caps/.test(s.fontVariant || '');
  return {
    fontFamily: s.fontFamily ? fontIdFromCss(s.fontFamily) : null,
    fontSizePt: size,
    color,
    letterSpacingEm: null,
    smallCaps: caps ? true : null,
  };
}

/** Remove textStyle marks that no longer say anything, in the selection and the stored marks. */
function pruneEmpty(tr: Transaction, type: MarkType) {
  const found: { from: number; to: number }[] = [];
  for (const range of tr.selection.ranges) {
    tr.doc.nodesBetween(range.$from.pos, range.$to.pos, (node, pos) => {
      if (!node.isInline) return true;
      const mark = type.isInSet(node.marks);
      if (mark && isEmpty(mark.attrs)) found.push({ from: pos, to: pos + node.nodeSize });
      return false;
    });
  }
  for (const f of found) tr.removeMark(f.from, f.to, type);
  const stored = tr.storedMarks;
  if (stored?.some((m) => m.type === type && isEmpty(m.attrs))) tr.setStoredMarks(stored.filter((m) => !(m.type === type && isEmpty(m.attrs))));
}

/** The `textStyle` mark of docs/FORMAT.md. */
export const PoetTextStyle = Mark.create({
  name: 'textStyle',
  priority: 101,

  addAttributes() {
    return {
      fontFamily: { default: null, parseHTML: (el) => readSpan(el).fontFamily, renderHTML: () => ({}) },
      fontSizePt: { default: null, parseHTML: (el) => readSpan(el).fontSizePt, renderHTML: () => ({}) },
      color: { default: null, parseHTML: (el) => readSpan(el).color, renderHTML: () => ({}) },
      letterSpacingEm: { default: null, parseHTML: (el) => readSpan(el).letterSpacingEm, renderHTML: () => ({}) },
      smallCaps: { default: null, parseHTML: (el) => readSpan(el).smallCaps, renderHTML: () => ({}) },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span',
        consuming: false,
        getAttrs: (el) => (isEmpty(readSpan(el as HTMLElement)) ? false : {}),
      },
    ];
  },

  renderHTML({ mark, HTMLAttributes }) {
    const a = mark.attrs as TextStyleAttrs;
    const data: Record<string, string> = { 'data-ts': '' };
    if (a.fontFamily) data['data-font'] = a.fontFamily;
    if (a.fontSizePt != null) data['data-size-pt'] = String(a.fontSizePt);
    if (a.color) data['data-color'] = a.color;
    if (a.letterSpacingEm != null) data['data-ls-em'] = String(a.letterSpacingEm);
    if (a.smallCaps) data['data-small-caps'] = '';
    const style = declsToString(textStyleDecls(a));
    return ['span', mergeAttributes(HTMLAttributes, data, style ? { style } : {}), 0];
  },

  addCommands() {
    return {
      setTextStyle:
        (attrs) =>
        ({ chain }) =>
          chain()
            .setMark(this.name, attrs)
            .command(({ tr }) => {
              pruneEmpty(tr, this.type);
              return true;
            })
            .run(),
    };
  },
});
