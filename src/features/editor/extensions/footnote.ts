import { Node, mergeAttributes } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { newId } from '@/core/ids';
import type { EditorBridge } from '../bridge';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    footnote: {
      /** Insert an empty footnote at the caret. `id` lets the caller find it afterwards. */
      insertFootnote: (id?: string) => ReturnType;
      setFootnoteText: (id: string, text: string) => ReturnType;
      removeFootnote: (id: string) => ReturnType;
    };
  }
}

/** Position of the footnote with this id, or -1. */
export function findFootnote(doc: PMNode, id: string): number {
  let found = -1;
  doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.type.name === 'footnote' && node.attrs.id === id) found = pos;
    return true;
  });
  return found;
}

/**
 * A footnote: an inline marker holding the note's text. The number is not
 * stored; it is the marker's place among the footnotes of the document, drawn
 * with a CSS counter so it is always right.
 */
export const Footnote = Node.create<{ bridge: EditorBridge | null }>({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { bridge: null };
  },

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-footnote-id'),
        renderHTML: (attrs) => ({ 'data-footnote-id': attrs.id }),
      },
      text: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-text') ?? '',
        renderHTML: (attrs) => ({ 'data-text': attrs.text }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'sup[data-footnote-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sup', mergeAttributes(HTMLAttributes, { class: 'fn-ref' })];
  },

  renderText() {
    return '';
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('sup');
      dom.className = 'fn-ref';
      dom.contentEditable = 'false';
      const apply = (n: PMNode) => {
        dom.setAttribute('data-footnote-id', n.attrs.id ?? '');
        dom.title = n.attrs.text || 'Empty footnote';
      };
      apply(node);
      return {
        dom,
        ignoreMutation: () => true,
        update: (n) => {
          if (n.type !== node.type) return false;
          apply(n);
          return true;
        },
      };
    };
  },

  addCommands() {
    return {
      insertFootnote:
        (id) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { id: id ?? newId('fn'), text: '' } }),
      setFootnoteText:
        (id, text) =>
        ({ state, tr, dispatch }) => {
          const pos = findFootnote(state.doc, id);
          if (pos < 0) return false;
          if (dispatch) tr.setNodeMarkup(pos, undefined, { id, text });
          return true;
        },
      removeFootnote:
        (id) =>
        ({ state, tr, dispatch }) => {
          const pos = findFootnote(state.doc, id);
          if (pos < 0) return false;
          if (dispatch) tr.delete(pos, pos + 1);
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      // Enter on a selected marker opens the note.
      Enter: () => {
        const sel = this.editor.state.selection;
        if (!(sel instanceof NodeSelection) || sel.node.type !== this.type || !this.options.bridge) return false;
        this.options.bridge.onFootnoteClick(sel.node.attrs.id);
        return true;
      },
      'Mod-Alt-f': () => {
        const id = newId('fn');
        const ok = this.editor.commands.insertFootnote(id);
        if (ok) this.options.bridge?.onFootnoteClick(id);
        return ok;
      },
    };
  },

  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    const type = this.type;
    return [
      new Plugin({
        key: new PluginKey('footnote'),
        props: {
          handleClickOn: (_view, _pos, node, _nodePos, _event, direct) => {
            if (!direct || node.type !== type) return false;
            bridge?.onFootnoteClick(node.attrs.id);
            return false;
          },
        },
        // Copying a footnote must not leave two notes with one id.
        appendTransaction: (trs, _old, state) => {
          if (!trs.some((t) => t.docChanged)) return null;
          const seen = new Set<string>();
          const fix: number[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type !== type) return true;
            const id = node.attrs.id;
            if (!id || seen.has(id)) fix.push(pos);
            else seen.add(id);
            return false;
          });
          if (!fix.length) return null;
          const tr = state.tr;
          for (const pos of fix) tr.setNodeMarkup(pos, undefined, { ...state.doc.nodeAt(pos)!.attrs, id: newId('fn') });
          return tr;
        },
      }),
    ];
  },
});
