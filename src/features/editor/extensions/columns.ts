import { Node, mergeAttributes } from '@tiptap/core';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { TextSelection, type EditorState } from '@tiptap/pm/state';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    columns: {
      /** Put the selected blocks into columns, or change the number of columns the caret is in. */
      setColumns: (count: 2 | 3) => ReturnType;
      /** Turn the columns the caret is in back into ordinary blocks. */
      unsetColumns: () => ReturnType;
    };
  }
}

/** The `columns` node around the selection, if any. */
export function findColumns(state: EditorState): { pos: number; node: PMNode } | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'columns') return { pos: $from.before(d), node };
  }
  const sel = state.selection as { node?: PMNode };
  if (sel.node?.type.name === 'columns') return { pos: state.selection.from, node: sel.node };
  return null;
}

export const Column = Node.create({
  name: 'column',
  // Everything a page can hold except columns themselves.
  content: '(paragraph | heading | blockquote | bulletList | orderedList | horizontalRule | image | audio)+',
  isolating: true,
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-column]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-column': '', class: 'column' }), 0];
  },
});

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column+',
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      count: {
        default: 2,
        parseHTML: (el) => (el.getAttribute('data-columns') === '3' ? 3 : 2),
        renderHTML: (attrs) => ({ 'data-columns': String(attrs.count) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-columns]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'columns' }), 0];
  },

  addCommands() {
    return {
      setColumns:
        (count) =>
        ({ state, tr, dispatch }) => {
          const { schema, selection } = state;
          const columnType = schema.nodes.column;
          const emptyColumn = () => columnType.create(null, schema.nodes.paragraph.create());

          const existing = findColumns(state);
          if (existing) {
            const cols: PMNode[] = [];
            existing.node.forEach((c) => cols.push(c));
            if (cols.length === count && existing.node.attrs.count === count) return true;
            let next: PMNode[];
            if (cols.length <= count) {
              next = [...cols];
              while (next.length < count) next.push(emptyColumn());
            } else {
              // Fold the surplus columns into the last one that stays.
              next = cols.slice(0, count - 1);
              let merged = Fragment.empty;
              for (const c of cols.slice(count - 1)) merged = merged.append(c.content);
              next.push(columnType.create(null, merged));
            }
            if (dispatch) {
              tr.replaceWith(existing.pos, existing.pos + existing.node.nodeSize, this.type.create({ count }, next));
              const at = Math.min(selection.from, tr.doc.content.size);
              tr.setSelection(TextSelection.near(tr.doc.resolve(at)));
            }
            return true;
          }

          const { $from, $to } = selection;
          const from = $from.depth ? $from.before(1) : $from.pos;
          const to = $to.depth ? $to.after(1) : $to.pos;
          if (to <= from) return false;
          const content = state.doc.slice(from, to).content;
          if (!columnType.validContent(content)) return false;
          if (dispatch) {
            const cols = [columnType.create(null, content)];
            while (cols.length < count) cols.push(emptyColumn());
            tr.replaceWith(from, to, this.type.create({ count }, cols));
            // The content moved two levels in.
            if (selection instanceof TextSelection) tr.setSelection(TextSelection.create(tr.doc, selection.from + 2, selection.to + 2));
            else tr.setSelection(TextSelection.near(tr.doc.resolve(from + 2)));
            tr.scrollIntoView();
          }
          return true;
        },

      unsetColumns:
        () =>
        ({ state, tr, dispatch }) => {
          const existing = findColumns(state);
          if (!existing) return false;
          if (dispatch) {
            let content = Fragment.empty;
            existing.node.forEach((c) => {
              content = content.append(c.content);
            });
            tr.replaceWith(existing.pos, existing.pos + existing.node.nodeSize, content);
            tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(existing.pos + 1, tr.doc.content.size))));
          }
          return true;
        },
    };
  },
});
