import { Extension, type Extensions } from '@tiptap/core';
import { Highlight } from '@tiptap/extension-highlight';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { StarterKit } from '@tiptap/starter-kit';
import type { EditorBridge } from '../bridge';
import { PoetAudio } from './audio';
import { Column, Columns } from './columns';
import { EntityRef } from './entityRef';
import { Footnote } from './footnote';
import { PoetImage } from './image';
import { MediaFiles } from './media';
import { PageBreak } from './pageBreak';
import { ParagraphFormat } from './paragraphFormat';
import { PoetTextStyle } from './textStyle';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    poetFormatting: {
      toggleSmallCaps: () => ReturnType;
      /** Remove character formatting from the selection and put its paragraphs back to the page layout. */
      clearFormatting: () => ReturnType;
    };
  }
}

/** Commands and shortcuts that span several marks. */
const Formatting = Extension.create<{ bridge: EditorBridge | null }>({
  name: 'poetFormatting',

  addOptions() {
    return { bridge: null };
  },

  addCommands() {
    return {
      toggleSmallCaps:
        () =>
        ({ editor, commands }) =>
          commands.setTextStyle({ smallCaps: editor.getAttributes('textStyle').smallCaps ? null : true }),
      clearFormatting:
        () =>
        ({ chain }) =>
          chain().unsetAllMarks().resetParagraphFormat().run(),
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-k': () => this.editor.commands.toggleSmallCaps(),
      'Mod-\\': () => this.editor.commands.clearFormatting(),
      'Mod-k': () => {
        this.options.bridge?.onLink();
        return true;
      },
      // Tab indents, as in a word processor, instead of leaving the page.
      Tab: () => {
        // While the entity list is open, Tab picks from it (handled there).
        if (this.options.bridge?.suggest.get().open) return false;
        if (this.editor.isActive('listItem')) this.editor.commands.sinkListItem('listItem');
        else this.editor.commands.changeIndent(1);
        return true;
      },
      'Shift-Tab': () => {
        if (this.editor.isActive('listItem')) this.editor.commands.liftListItem('listItem');
        else this.editor.commands.changeIndent(-1);
        return true;
      },
    };
  },
});

/**
 * The editor's schema and behaviour. Node, mark and attribute names follow
 * docs/FORMAT.md; `toStoredDoc` trims the few extra attributes TipTap's own
 * extensions carry before anything is saved.
 */
export function buildExtensions(opts: { bridge: EditorBridge | null; pageId: string | null; placeholder?: string }): Extensions {
  const { bridge, pageId } = opts;
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      code: false,
      codeBlock: false,
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: 'https',
        HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
      },
      dropcursor: { color: 'var(--color-accent)', width: 2 },
      trailingNode: { node: 'paragraph' },
    }),
    Subscript,
    Superscript,
    Highlight.configure({ multicolor: true }),
    PoetTextStyle,
    ParagraphFormat,
    PageBreak,
    Column,
    Columns,
    PoetImage,
    PoetAudio,
    Footnote.configure({ bridge }),
    EntityRef.configure({ bridge }),
    MediaFiles.configure({ pageId }),
    Formatting.configure({ bridge }),
    Placeholder.configure({ placeholder: opts.placeholder ?? 'Start writing' }),
  ];
}
