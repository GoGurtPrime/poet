import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { useEffect, useRef } from 'react';
import { Button, Popover, TextArea } from '@/ui';
import type { FootnoteEntry } from './docUtils';
import { findFootnote } from './extensions/footnote';

/** The footnotes of the document being edited, in order. Updates as the document changes. */
export function useFootnotes(editor: Editor): FootnoteEntry[] {
  return useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const out: FootnoteEntry[] = [];
      ed.state.doc.descendants((node) => {
        if (node.type.name === 'footnote') out.push({ id: node.attrs.id ?? '', text: node.attrs.text ?? '' });
        return !node.isTextblock || node.childCount > 0;
      });
      return out;
    },
  });
}

/** The numbered notes at the foot of the sheet. Pressing one opens it for editing. */
export function FootnoteList({ notes, openId, onOpen }: { notes: FootnoteEntry[]; openId: string | null; onOpen(id: string, anchor: HTMLElement): void }) {
  if (!notes.length) return null;
  return (
    <ol className="poet-footnotes" aria-label="Footnotes">
      {notes.map((n, i) => (
        <li key={n.id || i}>
          <button type="button" className="fn-row" aria-expanded={openId === n.id} title="Edit footnote" onClick={(e) => onOpen(n.id, e.currentTarget)}>
            <span className="fn-num">{i + 1}.</span>
            <span className={n.text ? 'fn-text' : 'fn-text is-empty'}>{n.text || 'Empty footnote'}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The small editor for one footnote's text. */
export function FootnotePopover({
  editor,
  notes,
  open,
  onClose,
}: {
  editor: Editor;
  notes: FootnoteEntry[];
  open: { id: string; anchor: HTMLElement } | null;
  onClose(): void;
}) {
  const index = open ? notes.findIndex((n) => n.id === open.id) : -1;
  const note = index >= 0 ? notes[index] : null;
  const field = useRef<HTMLTextAreaElement>(null);

  // Closed from outside (the note was deleted, undone, ...).
  useEffect(() => {
    if (open && !note) onClose();
  }, [open, note, onClose]);

  // The popover is placed after it mounts; focus once it is visible.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const el = field.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, [open?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = () => {
    onClose();
    if (open && !editor.isDestroyed) {
      // Put the caret back in the text, just after the marker.
      const pos = findFootnote(editor.state.doc, open.id);
      if (pos >= 0) editor.chain().focus().setTextSelection(pos + 1).run();
    }
  };

  return (
    <Popover anchor={open?.anchor ?? null} open={!!open && !!note} onClose={onClose}>
      {open && note && (
        <div className="flex w-80 max-w-full flex-col gap-2 p-2.5">
          <label htmlFor="poet-footnote-text" className="text-xs font-semibold tracking-wide text-ink-3 uppercase">
            Footnote {index + 1}
          </label>
          <TextArea
            ref={field}
            id="poet-footnote-text"
            rows={4}
            value={note.text}
            placeholder="Text of the note"
            onChange={(e) => editor.commands.setFootnoteText(open.id, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                done();
              }
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon="trash"
              onClick={() => {
                onClose();
                editor.chain().focus().removeFootnote(open.id).run();
              }}
            >
              Remove
            </Button>
            <Button variant="primary" size="sm" onClick={done}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Popover>
  );
}
