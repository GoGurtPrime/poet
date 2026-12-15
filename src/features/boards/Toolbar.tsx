import type { ReactNode } from 'react';
import { Icon, IconButton, Menu, cx, type MenuItem } from '@/ui';
import { INKS, INK_NAMES, PEN_WIDTHS, PEN_WIDTH_NAMES } from './palette';
import { ConnectorIcon, EraserIcon, FitIcon, HandIcon, SelectIcon, TextIcon } from './toolIcons';

export type Tool = 'select' | 'pan' | 'note' | 'text' | 'pen' | 'eraser' | 'connector';
export type InsertKind = 'image' | 'audio' | 'record' | 'ref';

export const TOOL_KEYS: Record<string, Tool> = { v: 'select', h: 'pan', n: 'note', t: 'text', p: 'pen', e: 'eraser', c: 'connector' };

const TOOLS: { tool: Tool; label: string; key: string; icon: ReactNode }[] = [
  { tool: 'select', label: 'Select and move', key: 'V', icon: <SelectIcon /> },
  { tool: 'pan', label: 'Pan', key: 'H', icon: <HandIcon /> },
  { tool: 'note', label: 'Note', key: 'N', icon: <Icon name="note" /> },
  { tool: 'text', label: 'Text', key: 'T', icon: <TextIcon /> },
  { tool: 'pen', label: 'Pen', key: 'P', icon: <Icon name="pen" /> },
  { tool: 'eraser', label: 'Eraser', key: 'E', icon: <EraserIcon /> },
  { tool: 'connector', label: 'Connector', key: 'C', icon: <ConnectorIcon /> },
];

const INSERTS: { kind: InsertKind; label: string; icon: ReactNode }[] = [
  { kind: 'image', label: 'Add image', icon: <Icon name="image" /> },
  { kind: 'audio', label: 'Add audio file', icon: <Icon name="audio" /> },
  { kind: 'record', label: 'Record audio', icon: <Icon name="mic" /> },
  { kind: 'ref', label: 'Link to project item', icon: <Icon name="link" /> },
];

export interface ToolbarProps {
  tool: Tool;
  setTool(t: Tool): void;
  onInsert(kind: InsertKind): void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  zoom: number;
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  onActualSize(): void;
  /** Phone layout: one scrolling row at the bottom of the view. */
  compact: boolean;
}

const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

export function Toolbar(p: ToolbarProps) {
  const sep = <div className="mx-1 h-5 w-px shrink-0 bg-line-strong/70" />;
  const tools = TOOLS.map((t) => (
    <IconButton key={t.tool} label={p.compact ? t.label : `${t.label} (${t.key})`} active={p.tool === t.tool} onClick={() => p.setTool(t.tool)}>
      {t.icon}
    </IconButton>
  ));
  const inserts = INSERTS.map((i) => (
    <IconButton key={i.kind} label={i.label} onClick={() => p.onInsert(i.kind)}>
      {i.icon}
    </IconButton>
  ));
  const undo = (
    <>
      <IconButton icon="undo" label={`Undo (${mod}Z)`} disabled={!p.canUndo} onClick={p.onUndo} />
      <IconButton icon="redo" label={`Redo (${mod}Shift+Z)`} disabled={!p.canRedo} onClick={p.onRedo} />
    </>
  );

  if (p.compact) {
    const more: MenuItem[] = [
      { label: 'Zoom in', icon: 'zoomIn', onSelect: p.onZoomIn },
      { label: 'Zoom out', icon: 'zoomOut', onSelect: p.onZoomOut },
      { label: 'Fit to content', onSelect: p.onFit },
      { label: `Actual size (now ${Math.round(p.zoom * 100)}%)`, onSelect: p.onActualSize },
    ];
    return (
      <div role="toolbar" aria-label="Board tools" className="flex shrink-0 items-center border-t border-line bg-paper-2">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          {tools}
          {sep}
          {inserts}
          {sep}
          {undo}
        </div>
        <div className="flex shrink-0 items-center border-l border-line px-1">
          <Menu items={more} align="end">
            {(mp) => <IconButton {...mp} icon="more" label="View" />}
          </Menu>
        </div>
      </div>
    );
  }

  return (
    <div role="toolbar" aria-label="Board tools" className="flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line bg-paper-2 px-2 [scrollbar-width:none]">
      {tools}
      {sep}
      {inserts}
      <div className="min-w-2 flex-1" />
      {undo}
      {sep}
      <IconButton icon="zoomOut" label="Zoom out" onClick={p.onZoomOut} />
      <button
        type="button"
        title="Actual size"
        onClick={p.onActualSize}
        className="h-7 w-13 shrink-0 rounded-md text-center text-xs text-ink-2 tabular-nums hover:bg-paper-3 hover:text-ink"
      >
        {Math.round(p.zoom * 100)}%
      </button>
      <IconButton icon="zoomIn" label="Zoom in" onClick={p.onZoomIn} />
      <IconButton label="Fit to content" onClick={p.onFit}>
        <FitIcon />
      </IconButton>
    </div>
  );
}

/** Ink and width choice for the pen. */
export function PenOptions({ color, width, onColor, onWidth, className }: { color: string; width: number; onColor(c: string): void; onWidth(w: number): void; className?: string }) {
  return (
    <div className={cx('flex items-center gap-1 rounded-lg border border-line-strong bg-paper px-1.5 py-1 shadow-pop', className)}>
      {INKS.map((c, i) => (
        <button
          key={c}
          type="button"
          title={INK_NAMES[i]}
          aria-label={`${INK_NAMES[i]} ink`}
          aria-pressed={c === color}
          onClick={() => onColor(c)}
          className={cx('flex size-7 items-center justify-center rounded-full coarse:size-9', c === color && 'ring-2 ring-accent/40')}
        >
          <span className="size-4.5 rounded-full border border-ink/10" style={{ background: c }} />
        </button>
      ))}
      <div className="mx-0.5 h-5 w-px bg-line-strong/70" />
      {PEN_WIDTHS.map((w, i) => (
        <button
          key={w}
          type="button"
          title={PEN_WIDTH_NAMES[i]}
          aria-label={`${PEN_WIDTH_NAMES[i]} line`}
          aria-pressed={w === width}
          onClick={() => onWidth(w)}
          className={cx('flex size-7 items-center justify-center rounded-md coarse:size-9', w === width ? 'bg-accent-soft' : 'hover:bg-paper-3')}
        >
          <span className="rounded-full" style={{ width: Math.min(16, w + 3), height: Math.min(16, w + 3), background: color }} />
        </button>
      ))}
    </div>
  );
}
