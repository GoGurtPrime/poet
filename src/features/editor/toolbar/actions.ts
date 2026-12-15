import type { Editor } from '@tiptap/core';
import { newId } from '@/core/ids';
import { getProject, updateEntity } from '@/core/store';
import { pickMedia, recordAudio } from '@/features/media';
import { prompt, toast, toastError } from '@/ui';
import type { EditorBridge, EntityItem } from '../bridge';
import { resolveEntityItem } from '../extensions/entityRef';
import { insertMedia } from '../extensions/media';
import type { BlockStyle } from './state';

/** Things the toolbar does that take more than one editor command. */

export function setBlockStyle(editor: Editor, style: BlockStyle) {
  const chain = editor.chain().focus();
  if (style === 'quote') {
    if (!editor.isActive('blockquote')) chain.setParagraph().setBlockquote();
  } else {
    if (editor.isActive('blockquote')) chain.unsetBlockquote();
    if (style === 'body') chain.setParagraph();
    else chain.setHeading({ level: Number(style[1]) as 1 | 2 | 3 | 4 });
  }
  chain.run();
}

export function changeIndent(editor: Editor, delta: 1 | -1, inList: boolean) {
  if (inList) {
    if (delta > 0) editor.chain().focus().sinkListItem('listItem').run();
    else editor.chain().focus().liftListItem('listItem').run();
  } else {
    editor.chain().focus().changeIndent(delta).run();
  }
}

function normaliseHref(raw: string): string {
  const url = raw.trim();
  if (!url) return '';
  if (/^(https?:|mailto:|tel:|#|\/)/i.test(url)) return url;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) return `mailto:${url}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return ''; // other schemes (javascript:, data:, ...) are not links
  return `https://${url}`;
}

/** Ask for an address and put a link on the selection; an empty address removes the link. */
export async function editLink(editor: Editor) {
  const current: string = editor.getAttributes('link').href ?? '';
  const { empty } = editor.state.selection;
  const answer = await prompt({
    title: current ? 'Edit link' : 'Add link',
    message: current ? 'Clear the address to remove the link.' : undefined,
    initial: current,
    placeholder: 'https://',
    confirmLabel: 'Apply',
  });
  if (editor.isDestroyed) return;
  if (answer === null) {
    editor.commands.focus();
    return;
  }
  const href = normaliseHref(answer);
  if (!href) {
    if (answer.trim()) toast('That address cannot be used as a link.');
    if (current) editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else editor.commands.focus();
  } else if (empty && !current) {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'text', text: answer.trim(), marks: [{ type: 'link', attrs: { href } }] })
      .run();
  } else {
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  }
}

export function insertFootnote(editor: Editor, bridge: EditorBridge) {
  const id = newId('fn');
  if (editor.chain().focus().insertFootnote(id).run()) bridge.onFootnoteClick(id);
}

export async function addMediaFromPicker(editor: Editor, pageId: string, kind: 'image' | 'audio') {
  try {
    const asset = await pickMedia(kind);
    if (asset && !editor.isDestroyed) insertMedia(editor, [asset], pageId);
  } catch (err) {
    toastError(err);
  }
}

export async function addRecording(editor: Editor, pageId: string) {
  try {
    const asset = await recordAudio();
    if (asset && !editor.isDestroyed) insertMedia(editor, [asset], pageId);
  } catch (err) {
    toastError(err);
  }
}

/** Type "@" at the caret, which opens the entity list. */
export function startEntitySuggestion(editor: Editor) {
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, undefined, '￼');
  editor
    .chain()
    .focus()
    .insertContent(before && !/\s/.test(before) ? ' @' : '@')
    .run();
}

/**
 * Replace selected text with a reference to the picked entity. The visible
 * text stays as it was: if the entity is not already known by it, the text is
 * added to the entity as another name.
 */
export function linkSelectionToEntity(editor: Editor, item: EntityItem, sel: { text: string; from: number; to: number }) {
  let attrs: { entityId: string; aliasId: string | null; fallback: string };
  if (item.type === 'create') {
    attrs = resolveEntityItem(item);
  } else {
    const entity = getProject().entities[item.entityId];
    if (!entity) return;
    let aliasId: string | null = null;
    if (entity.name !== sel.text) {
      const known = entity.aliases.find((a) => a.value === sel.text);
      if (known) aliasId = known.id;
      else {
        aliasId = newId('al');
        const id = aliasId;
        updateEntity(entity.id, (e) => void e.aliases.push({ id, label: '', value: sel.text }));
        toast(`Added “${sel.text}” as another name for ${entity.name}.`);
      }
    }
    attrs = { entityId: entity.id, aliasId, fallback: sel.text };
  }
  editor.chain().focus().insertEntityRef(attrs, { from: sel.from, to: sel.to }).run();
}
