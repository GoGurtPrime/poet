import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: {
      insertPageBreak: () => ReturnType;
    };
  }
}

/** An explicit page break. Drawn as a labelled dashed rule; exporters start a new page here. */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-page-break': '', class: 'page-break' })];
  },

  addCommands() {
    return {
      insertPageBreak:
        () =>
        ({ chain }) =>
          chain()
            .insertContent({ type: this.name })
            .command(({ tr, dispatch }) => {
              // Leave the caret in the text after the break.
              if (dispatch) {
                const $pos = tr.selection.$to;
                const after = $pos.depth ? $pos.after(1) : $pos.pos;
                const next = TextSelection.findFrom(tr.doc.resolve(Math.min(after, tr.doc.content.size)), 1, true);
                if (next) tr.setSelection(next);
                tr.scrollIntoView();
              }
              return true;
            })
            .run(),
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () => this.editor.commands.insertPageBreak(),
    };
  },
});
