import { Editor, getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import type { RichDoc, RichNode } from '@/core/types';
import { EditorBridge } from '../bridge';
import { toStoredDoc } from '../docUtils';
import { buildExtensions } from './index';

/** A document that uses every node, mark and attribute of docs/FORMAT.md. */
const FULL: RichDoc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [{ type: 'text', text: 'Title' }] },
    {
      type: 'paragraph',
      attrs: { textAlign: 'justify', lineHeight: 1.5, indent: 2, firstLine: 'none', spaceBeforePt: 6, spaceAfterPt: 12 },
      content: [
        { type: 'text', text: 'Plain ' },
        { type: 'text', text: 'bold', marks: [{ type: 'bold' }, { type: 'italic' }, { type: 'strike' }, { type: 'underline' }] },
        { type: 'text', text: '2', marks: [{ type: 'superscript' }] },
        { type: 'text', text: '2', marks: [{ type: 'subscript' }] },
        { type: 'text', text: 'link', marks: [{ type: 'link', attrs: { href: 'https://example.org' } }] },
        { type: 'text', text: 'hi', marks: [{ type: 'highlight', attrs: { color: '#f6e7a8' } }] },
        { type: 'text', text: 'styled', marks: [{ type: 'textStyle', attrs: { fontFamily: 'lora', fontSizePt: 14, color: '#b0554b', letterSpacingEm: 0.05, smallCaps: true } }] },
        { type: 'hardBreak' },
        { type: 'footnote', attrs: { id: 'fn_1', text: 'A note.' } },
        { type: 'entityRef', attrs: { entityId: 'en_1', aliasId: null, fallback: 'Jane' } },
      ],
    },
    { type: 'blockquote', content: [{ type: 'paragraph', attrs: { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null }, content: [{ type: 'text', text: 'Quoted' }] }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null }, content: [{ type: 'text', text: 'One' }] }] }] },
    { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null }, content: [{ type: 'text', text: 'Three' }] }] }] },
    { type: 'horizontalRule' },
    { type: 'pageBreak' },
    { type: 'image', attrs: { mediaId: 'md_1', alt: 'A cat', caption: 'The cat', widthPct: 60, align: 'float-right' } },
    { type: 'audio', attrs: { mediaId: 'md_2', title: 'Rain' } },
    {
      type: 'columns',
      attrs: { count: 3 },
      content: [1, 2, 3].map((n) => ({
        type: 'column',
        content: [{ type: 'paragraph', attrs: { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null }, content: [{ type: 'text', text: `Col ${n}` }] }],
      })),
    },
    { type: 'paragraph', attrs: { textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null } },
  ],
};

const extensions = () => buildExtensions({ bridge: new EditorBridge(), pageId: null });

describe('editor schema', () => {
  it('round-trips the whole vocabulary unchanged', () => {
    const schema = getSchema(extensions());
    const node = schema.nodeFromJSON(FULL);
    node.check();
    expect(toStoredDoc(node.toJSON() as RichNode)).toEqual(FULL);
  });

  it('has no code or code block', () => {
    const schema = getSchema(extensions());
    expect(schema.nodes.codeBlock).toBeUndefined();
    expect(schema.marks.code).toBeUndefined();
    expect(Object.keys(schema.marks).sort()).toEqual(['bold', 'highlight', 'italic', 'link', 'strike', 'subscript', 'superscript', 'textStyle', 'underline']);
  });
});

const para = (text: string): RichNode => ({ type: 'paragraph', content: [{ type: 'text', text }] });

function make(content: RichNode[]) {
  return new Editor({ element: null, injectCSS: false, extensions: extensions(), content: { type: 'doc', content } });
}
const stored = (editor: Editor) => toStoredDoc(editor.getJSON() as RichNode);
const types = (editor: Editor) => (stored(editor).content ?? []).map((n) => n.type);

describe('editor commands', () => {
  it('sets and prunes text style', () => {
    const editor = make([para('Hello world')]);
    editor.commands.setTextSelection({ from: 1, to: 6 });
    editor.commands.setTextStyle({ fontSizePt: 18 });
    editor.commands.setTextStyle({ color: '#b0554b' });
    let first = stored(editor).content![0].content![0];
    expect(first.text).toBe('Hello');
    expect(first.marks).toEqual([{ type: 'textStyle', attrs: { fontFamily: null, fontSizePt: 18, color: '#b0554b', letterSpacingEm: null, smallCaps: null } }]);

    editor.commands.setTextStyle({ fontSizePt: null });
    editor.commands.setTextStyle({ color: null });
    first = stored(editor).content![0].content![0];
    expect(first.text).toBe('Hello world');
    expect(first.marks).toBeUndefined();
    editor.destroy();
  });

  it('formats paragraphs and clears formatting', () => {
    const editor = make([para('One'), para('Two')]);
    editor.commands.selectAll();
    editor.chain().setTextAlign('center').setLineHeight(2).setParagraphSpacing({ beforePt: 4 }).changeIndent(1).setFirstLine('none').toggleBold().run();
    for (const p of stored(editor).content!) {
      expect(p.attrs).toEqual({ textAlign: 'center', lineHeight: 2, indent: 1, firstLine: 'none', spaceBeforePt: 4, spaceAfterPt: null });
      expect(p.content![0].marks).toEqual([{ type: 'bold' }]);
    }
    editor.commands.clearFormatting();
    for (const p of stored(editor).content!) {
      expect(p.attrs).toEqual({ textAlign: null, lineHeight: null, indent: 0, firstLine: null, spaceBeforePt: null, spaceAfterPt: null });
      expect(p.content![0].marks).toBeUndefined();
    }
    editor.destroy();
  });

  it('makes, resizes and removes columns', () => {
    const editor = make([para('One'), para('Two'), para('Three')]);
    editor.commands.setTextSelection({ from: 2, to: 8 }); // inside "One" .. "Two"
    expect(editor.commands.setColumns(2)).toBe(true);
    expect(types(editor)).toEqual(['columns', 'paragraph']);
    let cols = stored(editor).content![0];
    expect(cols.attrs).toEqual({ count: 2 });
    expect(cols.content!.map((c) => c.content!.length)).toEqual([2, 1]);

    expect(editor.commands.setColumns(3)).toBe(true);
    cols = stored(editor).content![0];
    expect(cols.attrs).toEqual({ count: 3 });
    expect(cols.content!.length).toBe(3);

    expect(editor.commands.setColumns(2)).toBe(true);
    cols = stored(editor).content![0];
    expect(cols.content!.length).toBe(2);

    expect(editor.commands.unsetColumns()).toBe(true);
    expect(types(editor)).not.toContain('columns');
    expect(JSON.stringify(stored(editor))).toContain('"One"');
    expect(JSON.stringify(stored(editor))).toContain('"Two"');
    editor.destroy();
  });

  it('inserts a page break, a footnote and an entity reference', () => {
    const editor = make([para('One two')]);
    editor.commands.setTextSelection(4);
    editor.commands.insertFootnote('fn_a');
    editor.commands.setFootnoteText('fn_a', 'Note text');
    editor.commands.insertEntityRef({ entityId: 'en_x', fallback: 'Ann' }, { from: 1, to: 4 });
    const inline = stored(editor).content![0].content!;
    expect(inline[0]).toEqual({ type: 'entityRef', attrs: { entityId: 'en_x', aliasId: null, fallback: 'Ann' } });
    expect(inline[1]).toEqual({ type: 'footnote', attrs: { id: 'fn_a', text: 'Note text' } });

    editor.commands.removeFootnote('fn_a');
    expect(JSON.stringify(stored(editor))).not.toContain('footnote');

    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertPageBreak();
    expect(types(editor)).toContain('pageBreak');
    editor.destroy();
  });

  it('gives pasted footnotes with a used id a new one', () => {
    // An editor without a view runs no plugins, so apply them by hand.
    const editor = make([{ type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'footnote', attrs: { id: 'fn_a', text: 'x' } }] }]);
    const state = EditorState.create({ doc: editor.state.doc, plugins: editor.extensionManager.plugins });
    const copy = editor.schema.nodes.footnote.create({ id: 'fn_a', text: 'copy' });
    const next = state.apply(state.tr.insert(1, copy).insert(state.doc.content.size + 1, editor.schema.nodes.pageBreak.create()));
    const ids: string[] = [];
    next.doc.descendants((n) => void (n.type.name === 'footnote' && ids.push(n.attrs.id)));
    expect(ids.length).toBe(2);
    expect(new Set(ids).size).toBe(2);
    // ...and the document always ends in a paragraph to type in.
    expect(next.doc.lastChild?.type.name).toBe('paragraph');
    editor.destroy();
  });
});
