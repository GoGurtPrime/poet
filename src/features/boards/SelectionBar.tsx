import { useLayoutEffect, useRef, useState } from 'react';
import { Icon, IconButton, Popover, cx } from '@/ui';
import type { Rect } from './geometry';
import { INKS, NOTE_COLORS, colorName, noteBg, noteEdge } from './palette';
import { BackIcon, FrontIcon } from './toolIcons';

export interface SelectionBarProps {
  /** Selection bounds in surface (screen) px. */
  box: Rect;
  containerW: number;
  containerH: number;
  hasNotes: boolean;
  hasInk: boolean;
  /** The colour shown on the swatch button. */
  current: string | null;
  canEdit: boolean;
  editLabel: string;
  canOpen: boolean;
  canArrange: boolean;
  canDuplicate: boolean;
  onNoteColor(c: string | null): void;
  onInk(c: string): void;
  onEdit(): void;
  onOpen(): void;
  onFront(): void;
  onBack(): void;
  onDuplicate(): void;
  onDelete(): void;
}

/** A small floating bar of actions for the current selection. */
export function SelectionBar(p: SelectionBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [colorAnchor, setColorAnchor] = useState<HTMLButtonElement | null>(null);
  const [colorOpen, setColorOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });

  const gap = 12;
  let top = p.box.y - size.h - gap;
  if (top < 6) top = p.box.y + p.box.h + gap;
  top = Math.max(6, Math.min(top, p.containerH - size.h - 6));
  const left = Math.max(6, Math.min(p.box.x + p.box.w / 2 - size.w / 2, p.containerW - size.w - 6));

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Selection"
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute z-10 flex items-center gap-0.5 rounded-lg border border-line-strong bg-paper p-0.5 shadow-pop"
      style={{ left, top, visibility: size.w ? 'visible' : 'hidden' }}
    >
      {(p.hasNotes || p.hasInk) && (
        <>
          <button
            ref={setColorAnchor}
            type="button"
            title="Colour"
            aria-label="Colour"
            aria-expanded={colorOpen}
            onClick={() => setColorOpen((o) => !o)}
            className="flex size-8 items-center justify-center rounded-md hover:bg-paper-3 coarse:size-10"
          >
            <span
              className="size-4.5 rounded-full border"
              style={p.hasNotes ? { background: noteBg(p.current), borderColor: noteEdge(p.current) } : { background: p.current ?? INKS[0], borderColor: 'transparent' }}
            />
          </button>
          <Popover anchor={colorAnchor} open={colorOpen} onClose={() => setColorOpen(false)}>
            <div className="flex flex-col gap-2 p-2">
              {p.hasNotes && (
                <div>
                  <p className="mb-1 text-xs text-ink-3">Note</p>
                  <div className="flex gap-1">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c ?? 'plain'}
                        type="button"
                        title={colorName(c)}
                        aria-label={`${colorName(c)} note`}
                        onClick={() => p.onNoteColor(c)}
                        className={cx('size-7 rounded-[4px] border coarse:size-9', p.current === c && 'ring-2 ring-accent/50')}
                        style={{ background: noteBg(c), borderColor: noteEdge(c) }}
                      />
                    ))}
                  </div>
                </div>
              )}
              {p.hasInk && (
                <div>
                  <p className="mb-1 text-xs text-ink-3">Ink</p>
                  <div className="flex gap-1">
                    {INKS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={colorName(c)}
                        aria-label={`${colorName(c)} ink`}
                        onClick={() => p.onInk(c)}
                        className="flex size-7 items-center justify-center rounded-full coarse:size-9"
                      >
                        <span className="size-5 rounded-full" style={{ background: c }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Popover>
        </>
      )}
      {p.canEdit && <IconButton icon="edit" label={p.editLabel} onClick={p.onEdit} />}
      {p.canOpen && <IconButton icon="arrowRight" label="Open" onClick={p.onOpen} />}
      {p.canArrange && (
        <>
          <IconButton label="Bring to front" onClick={p.onFront}>
            <FrontIcon />
          </IconButton>
          <IconButton label="Send to back" onClick={p.onBack}>
            <BackIcon />
          </IconButton>
        </>
      )}
      {p.canDuplicate && <IconButton icon="copy" label="Duplicate" onClick={p.onDuplicate} />}
      <IconButton label="Delete" onClick={p.onDelete} className="hover:text-accent-strong">
        <Icon name="trash" />
      </IconButton>
    </div>
  );
}
