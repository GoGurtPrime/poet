import { Extension } from '@tiptap/core';
import { clamp, cssLengthToPt, round } from '../docUtils';
import { INDENT_STEP_EM, MAX_INDENT } from '../styles';

export type TextAlign = 'left' | 'center' | 'right' | 'justify';
const ALIGNS = ['left', 'center', 'right', 'justify'];

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphFormat: {
      /** Align the selected paragraphs and headings. Null follows the page layout. */
      setTextAlign: (align: TextAlign | null) => ReturnType;
      setLineHeight: (value: number | null) => ReturnType;
      setParagraphSpacing: (spacing: { beforePt?: number | null; afterPt?: number | null }) => ReturnType;
      setFirstLine: (value: 'indent' | 'none' | null) => ReturnType;
      /** Change the block indent of the selected paragraphs by `delta` steps. */
      changeIndent: (delta: number) => ReturnType;
      /** Put paragraph attributes back to "follow the page layout". */
      resetParagraphFormat: () => ReturnType;
    };
  }
}

const dataNum = (el: HTMLElement, name: string): number | null => {
  const raw = el.getAttribute(name);
  if (raw == null || raw === '') return null;
  const n = parseFloat(raw);
  return isFinite(n) ? n : null;
};

/**
 * Paragraph and heading attributes of docs/FORMAT.md: textAlign on both;
 * lineHeight, indent, firstLine, spaceBeforePt, spaceAfterPt on paragraphs.
 */
export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el) => {
              const a = (el.style.textAlign || el.getAttribute('align') || '').toLowerCase();
              return ALIGNS.includes(a) ? a : null;
            },
            renderHTML: (attrs) => (attrs.textAlign ? { style: `text-align: ${attrs.textAlign}` } : {}),
          },
        },
      },
      {
        types: ['paragraph'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => {
              const own = dataNum(el, 'data-line-height');
              if (own != null) return own;
              const raw = el.style.lineHeight;
              if (/^\d*\.?\d+$/.test(raw)) return clamp(round(parseFloat(raw)), 0.8, 4);
              if (/^\d*\.?\d+%$/.test(raw)) return clamp(round(parseFloat(raw) / 100), 0.8, 4);
              return null;
            },
            renderHTML: (attrs) => (attrs.lineHeight != null ? { 'data-line-height': String(attrs.lineHeight), style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          indent: {
            default: 0,
            parseHTML: (el) => clamp(Math.round(dataNum(el, 'data-indent') ?? 0), 0, MAX_INDENT),
            renderHTML: (attrs) => (attrs.indent ? { 'data-indent': String(attrs.indent), style: `margin-inline-start: ${attrs.indent * INDENT_STEP_EM}em` } : {}),
          },
          firstLine: {
            default: null,
            parseHTML: (el) => {
              const v = el.getAttribute('data-first-line');
              return v === 'indent' || v === 'none' ? v : null;
            },
            renderHTML: (attrs) => (attrs.firstLine ? { 'data-first-line': attrs.firstLine } : {}),
          },
          spaceBeforePt: {
            default: null,
            parseHTML: (el) => dataNum(el, 'data-space-before') ?? (/pt$/.test(el.style.marginTop) ? cssLengthToPt(el.style.marginTop) : null),
            renderHTML: (attrs) =>
              attrs.spaceBeforePt != null ? { 'data-space-before': String(attrs.spaceBeforePt), style: `margin-top: calc(var(--pt) * ${attrs.spaceBeforePt})` } : {},
          },
          spaceAfterPt: {
            default: null,
            parseHTML: (el) => dataNum(el, 'data-space-after') ?? (/pt$/.test(el.style.marginBottom) ? cssLengthToPt(el.style.marginBottom) : null),
            renderHTML: (attrs) =>
              attrs.spaceAfterPt != null ? { 'data-space-after': String(attrs.spaceAfterPt), style: `margin-bottom: calc(var(--pt) * ${attrs.spaceAfterPt})` } : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (align) =>
        ({ commands }) => {
          const a = commands.updateAttributes('paragraph', { textAlign: align });
          const b = commands.updateAttributes('heading', { textAlign: align });
          return a || b;
        },
      setLineHeight:
        (value) =>
        ({ commands }) =>
          commands.updateAttributes('paragraph', { lineHeight: value }),
      setParagraphSpacing:
        ({ beforePt, afterPt }) =>
        ({ commands }) => {
          const patch: Record<string, number | null> = {};
          if (beforePt !== undefined) patch.spaceBeforePt = beforePt;
          if (afterPt !== undefined) patch.spaceAfterPt = afterPt;
          return commands.updateAttributes('paragraph', patch);
        },
      setFirstLine:
        (value) =>
        ({ commands }) =>
          commands.updateAttributes('paragraph', { firstLine: value }),
      changeIndent:
        (delta) =>
        ({ state, tr, dispatch }) => {
          let changed = false;
          for (const range of state.selection.ranges) {
            state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node, pos) => {
              if (node.type.name !== 'paragraph') return true;
              const next = clamp((node.attrs.indent ?? 0) + delta, 0, MAX_INDENT);
              if (next !== (node.attrs.indent ?? 0)) {
                changed = true;
                if (dispatch) tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
              }
              return false;
            });
          }
          return changed;
        },
      resetParagraphFormat:
        () =>
        ({ commands }) => {
          const a = commands.updateAttributes('paragraph', { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null });
          const b = commands.updateAttributes('heading', { textAlign: null });
          return a || b;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-l': () => this.editor.commands.setTextAlign('left'),
      'Mod-Shift-e': () => this.editor.commands.setTextAlign('center'),
      'Mod-Shift-r': () => this.editor.commands.setTextAlign('right'),
      'Mod-Shift-j': () => this.editor.commands.setTextAlign('justify'),
      'Mod-]': () => this.editor.commands.changeIndent(1),
      'Mod-[': () => this.editor.commands.changeIndent(-1),
    };
  },
});
