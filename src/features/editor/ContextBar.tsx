import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { prompt } from '@/ui';
import { clamp } from './docUtils';
import type { ImageAlign } from './extensions/image';
import type { EdIconName } from './toolbar/icons';
import { Sep, TB, keepFocus } from './toolbar/parts';
import type { ToolbarState } from './toolbar/state';

const PLACEMENTS: { value: ImageAlign; label: string; icon: EdIconName }[] = [
  { value: 'left', label: 'Left', icon: 'imgLeft' },
  { value: 'center', label: 'Centre', icon: 'imgCenter' },
  { value: 'right', label: 'Right', icon: 'imgRight' },
  { value: 'float-left', label: 'Left, text wraps around', icon: 'floatLeft' },
  { value: 'float-right', label: 'Right, text wraps around', icon: 'floatRight' },
];

/**
 * Controls for the selected image or audio block. Floats over the top of the
 * page area so nothing moves when it appears.
 */
export function ContextBar({ editor, media }: { editor: Editor; media: NonNullable<ToolbarState['media']> }) {
  const { pos, attrs } = media;

  const patch = (next: Record<string, unknown>) =>
    editor
      .chain()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        if (!node || node.type.name !== media.type) return false;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...next });
        // Replacing a leaf drops the node selection; put it back so these controls stay.
        tr.setSelection(NodeSelection.create(tr.doc, pos));
        return true;
      })
      .run();

  const remove = () => editor.chain().focus().deleteSelection().run();

  const askText = async (key: string, title: string, message: string, placeholder: string) => {
    const answer = await prompt({ title, message, initial: attrs[key] ?? '', placeholder, confirmLabel: 'Apply' });
    if (answer !== null && !editor.isDestroyed) patch({ [key]: answer.trim() });
  };

  const width = clamp(Math.round(Number(attrs.widthPct) || 100), 10, 100);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center px-2">
      <div
        role="toolbar"
        aria-label={media.type === 'image' ? 'Image' : 'Audio'}
        onMouseDown={keepFocus}
        className="pointer-events-auto flex max-w-full items-center overflow-x-auto rounded-lg border border-line-strong bg-paper px-1 py-0.5 shadow-pop [scrollbar-width:none]"
      >
        {media.type === 'image' ? (
          <>
            {PLACEMENTS.map((p) => (
              <TB key={p.value} label={p.label} ed={p.icon} active={(attrs.align ?? 'center') === p.value} onClick={() => patch({ align: p.value })} />
            ))}
            <Sep />
            <TB label="Narrower" icon="minus" disabled={width <= 10} onClick={() => patch({ widthPct: clamp(Math.ceil(width / 5) * 5 - 5, 10, 100) })} />
            <span className="w-11 shrink-0 text-center text-[0.8125rem] text-ink-2 tabular-nums" aria-label={`Width ${width} percent of the text width`}>
              {width}%
            </span>
            <TB label="Wider" icon="plus" disabled={width >= 100} onClick={() => patch({ widthPct: clamp(Math.floor(width / 5) * 5 + 5, 10, 100) })} />
            <Sep />
            <TB
              label={attrs.alt ? `Description: ${attrs.alt}` : 'Describe the image'}
              ed="altText"
              active={!!attrs.alt}
              onClick={() => void askText('alt', 'Image description', 'A short description for readers who cannot see the image.', 'What the image shows')}
            />
          </>
        ) : (
          <TB label="Change title" icon="edit" onClick={() => void askText('title', 'Audio title', 'Shown on the player.', 'Title')} />
        )}
        <Sep />
        <TB label="Remove" icon="trash" onClick={remove} />
      </div>
    </div>
  );
}
