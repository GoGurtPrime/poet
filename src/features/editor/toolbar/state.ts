import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { useEditorState } from '@tiptap/react';
import { findColumns } from '../extensions/columns';
import type { TextAlign } from '../extensions/paragraphFormat';

export type BlockStyle = 'body' | 'h1' | 'h2' | 'h3' | 'h4' | 'quote';

/** What the toolbar shows about the selection. Plain values only, so it can be compared cheaply. */
export interface ToolbarState {
  canUndo: boolean;
  canRedo: boolean;
  block: BlockStyle;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  superscript: boolean;
  subscript: boolean;
  smallCaps: boolean;
  fontFamily: string | null;
  fontSizePt: number | null;
  color: string | null;
  letterSpacingEm: number | null;
  highlight: boolean;
  highlightColor: string | null;
  align: TextAlign | null;
  lineHeight: number | null;
  spaceBeforePt: number | null;
  spaceAfterPt: number | null;
  indent: number;
  /** Whether the paragraph at the caret is drawn with a first-line indent. */
  firstLine: boolean;
  bulletList: boolean;
  orderedList: boolean;
  inList: boolean;
  link: string | null;
  columns: 0 | 2 | 3;
  /** Selected plain text that could become an entity reference, with its trimmed range; null otherwise. */
  nameSelection: { text: string; from: number; to: number } | null;
  /** The selected image or audio node, if one is selected. */
  media: { type: 'image' | 'audio'; pos: number; attrs: Record<string, any> } | null;
}

const LEAF = '￼';

function nameSelection(editor: Editor): ToolbarState['nameSelection'] {
  const { selection, doc } = editor.state;
  const { from, to, empty, $from, $to } = selection;
  if (empty || !$from.sameParent($to) || !$from.parent.isTextblock || to - from > 120) return null;
  const raw = doc.textBetween(from, to, '\n', LEAF);
  if (raw.includes(LEAF) || raw.includes('\n')) return null;
  const text = raw.trim();
  if (!text || text.length > 80) return null;
  const lead = raw.length - raw.trimStart().length;
  const trail = raw.length - raw.trimEnd().length;
  return { text, from: from + lead, to: to - trail };
}

function drawnFirstLine(editor: Editor): boolean {
  try {
    const { $from } = editor.state.selection;
    if ($from.parent.type.name !== 'paragraph') return false;
    const el = editor.view.nodeDOM($from.before());
    if (!(el instanceof HTMLElement)) return false;
    return parseFloat(getComputedStyle(el).textIndent) > 0;
  } catch {
    return false;
  }
}

function selectedMedia(editor: Editor): ToolbarState['media'] {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && (selection.node.type.name === 'image' || selection.node.type.name === 'audio')) {
    return { type: selection.node.type.name, pos: selection.from, attrs: { ...selection.node.attrs } };
  }
  return null;
}

/** The selected image or audio block, for the controls that float over the page. */
export function useSelectedMedia(editor: Editor): ToolbarState['media'] {
  return useEditorState({ editor, selector: ({ editor: ed }) => selectedMedia(ed) });
}

export function readToolbarState(editor: Editor): ToolbarState {
  const { selection } = editor.state;
  const ts = editor.getAttributes('textStyle');
  const para = editor.getAttributes('paragraph');
  const heading = editor.getAttributes('heading');
  const isHeading = editor.isActive('heading');
  const cols = findColumns(editor.state);

  const media = selectedMedia(editor);

  const highlight = editor.isActive('highlight');
  const bulletList = editor.isActive('bulletList');
  const orderedList = editor.isActive('orderedList');

  return {
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    block: isHeading ? (`h${Math.min(4, heading.level ?? 1)}` as BlockStyle) : editor.isActive('blockquote') ? 'quote' : 'body',
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    superscript: editor.isActive('superscript'),
    subscript: editor.isActive('subscript'),
    smallCaps: !!ts.smallCaps,
    fontFamily: ts.fontFamily ?? null,
    fontSizePt: ts.fontSizePt ?? null,
    color: ts.color ?? null,
    letterSpacingEm: ts.letterSpacingEm ?? null,
    highlight,
    highlightColor: highlight ? (editor.getAttributes('highlight').color ?? null) : null,
    align: (isHeading ? heading.textAlign : para.textAlign) ?? null,
    lineHeight: para.lineHeight ?? null,
    spaceBeforePt: para.spaceBeforePt ?? null,
    spaceAfterPt: para.spaceAfterPt ?? null,
    indent: para.indent ?? 0,
    firstLine: drawnFirstLine(editor),
    bulletList,
    orderedList,
    inList: editor.isActive('listItem'),
    link: editor.isActive('link') ? (editor.getAttributes('link').href ?? '') : null,
    columns: cols ? (cols.node.attrs.count === 3 ? 3 : 2) : 0,
    nameSelection: nameSelection(editor),
    media,
  };
}

/** Subscribe a component to the toolbar state; it re-renders only when a value changes. */
export function useToolbarState(editor: Editor): ToolbarState {
  return useEditorState({ editor, selector: ({ editor: ed }) => readToolbarState(ed) });
}
