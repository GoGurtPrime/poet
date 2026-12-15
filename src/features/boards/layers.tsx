import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { BoardConnector, BoardStroke, Id } from '@/core/types';
import { connectorGeometry, inflate, intersects, pointsBounds, smoothPath, unionRects, type Corner, type Rect } from './geometry';

/* ----------------------------- strokes ---------------------------- */

const strokeCache = new WeakMap<BoardStroke, { d: string; bounds: Rect }>();

/** Path and bounds of a stroke, cached per (immutable) record. */
export function strokeInfo(s: BoardStroke) {
  let info = strokeCache.get(s);
  if (!info) {
    info = { d: smoothPath(s.points), bounds: inflate(pointsBounds(s.points), s.width / 2) };
    strokeCache.set(s, info);
  }
  return info;
}

const StrokePath = memo(function StrokePath({ stroke, dx, dy, selected }: { stroke: BoardStroke; dx: number; dy: number; selected: boolean }) {
  const { d } = strokeInfo(stroke);
  return (
    <g transform={dx || dy ? `translate(${dx} ${dy})` : undefined}>
      {selected && <path d={d} stroke="var(--color-accent)" strokeOpacity={0.35} strokeWidth={stroke.width + 8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d} stroke={stroke.color} strokeWidth={stroke.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
});

export function StrokesLayer({
  strokes,
  visible,
  hidden,
  moving,
  selection,
  live,
}: {
  strokes: BoardStroke[];
  visible: Rect;
  hidden: Set<Id> | null;
  moving: { ids: Set<Id>; dx: number; dy: number } | null;
  selection: Set<Id>;
  live: { d: string; color: string; width: number } | null;
}) {
  return (
    <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1} aria-hidden>
      {strokes.map((s) => {
        if (hidden?.has(s.id)) return null;
        const mv = moving?.ids.has(s.id) ? moving : null;
        if (!mv && !selection.has(s.id) && !intersects(strokeInfo(s).bounds, visible)) return null;
        return <StrokePath key={s.id} stroke={s} dx={mv?.dx ?? 0} dy={mv?.dy ?? 0} selected={selection.has(s.id)} />;
      })}
      {live && <path d={live.d} stroke={live.color} strokeWidth={live.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/* ----------------------------- connectors ------------------------- */

export const ConnectorsLayer = memo(function ConnectorsLayer({
  connectors,
  rects,
  selection,
  editingId,
  onLabel,
}: {
  connectors: BoardConnector[];
  rects: Map<Id, Rect>;
  selection: Set<Id>;
  editingId: Id | null;
  onLabel(id: Id, label: string): void;
}) {
  const drawn: { c: BoardConnector; g: ReturnType<typeof connectorGeometry> }[] = [];
  const used: Rect[] = [];
  for (const c of connectors) {
    const a = rects.get(c.from);
    const b = rects.get(c.to);
    if (!a || !b) continue;
    drawn.push({ c, g: connectorGeometry(a, b) });
    used.push(a, b);
  }
  if (!drawn.length) return null;
  const box = inflate(unionRects(used)!, 200);
  return (
    <>
      <svg
        className="pointer-events-none absolute"
        style={{ left: box.x, top: box.y }}
        width={box.w}
        height={box.h}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        aria-hidden
      >
        {drawn.map(({ c, g }) => {
          const sel = selection.has(c.id);
          const color = c.color ?? 'var(--color-ink-2)';
          return (
            <g key={c.id} data-connector-id={c.id} className="cursor-pointer" style={{ pointerEvents: 'visibleStroke' }}>
              <path d={g.d} stroke="transparent" strokeWidth={16} vectorEffect="non-scaling-stroke" fill="none" />
              {sel && <path d={g.d} stroke="var(--color-accent)" strokeOpacity={0.3} strokeWidth={7} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round" />}
              <path d={g.d} stroke={sel ? 'var(--color-accent-strong)' : color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round" />
              <polygon points={g.arrow} fill={sel ? 'var(--color-accent-strong)' : color} style={{ pointerEvents: 'visiblePainted' }} />
            </g>
          );
        })}
      </svg>
      {drawn.map(({ c, g }) =>
        c.label || editingId === c.id ? (
          <ConnectorLabel key={c.id} c={c} x={g.mid.x} y={g.mid.y} editing={editingId === c.id} selected={selection.has(c.id)} onLabel={onLabel} />
        ) : null,
      )}
    </>
  );
});

function ConnectorLabel({ c, x, y, editing, selected, onLabel }: { c: BoardConnector; x: number; y: number; editing: boolean; selected: boolean; onLabel(id: Id, label: string): void }) {
  const [value, setValue] = useState(c.label ?? '');
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (editing) {
      setValue(c.label ?? '');
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [editing, c.label]);
  return (
    <div
      data-connector-id={c.id}
      className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer whitespace-nowrap"
      style={{ left: x, top: y }}
    >
      {editing ? (
        <input
          ref={input}
          data-edit-for={c.id}
          value={value}
          placeholder="Label"
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => onLabel(c.id, value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
            e.stopPropagation();
          }}
          size={Math.max(6, value.length + 1)}
          className="rounded-sm border border-accent bg-paper px-1.5 py-0.5 text-center text-[13px] text-ink outline-none select-text coarse:text-[16px]"
        />
      ) : (
        <span className={'block rounded-sm border bg-paper px-1.5 py-0.5 text-[13px] text-ink-2 ' + (selected ? 'border-accent' : 'border-line')}>{c.label}</span>
      )}
    </div>
  );
}

/* ----------------------------- selection -------------------------- */

const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];
const CURSORS: Record<Corner, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };

export function SelectionOverlay({ rects, handlesFor, zoom, touch }: { rects: Rect[]; handlesFor: Rect | null; zoom: number; touch: boolean }) {
  const bw = 1.5 / zoom;
  const hs = (touch ? 22 : 10) / zoom;
  return (
    <>
      {rects.map((r, i) => (
        <div
          key={i}
          className="pointer-events-none absolute rounded-[2px]"
          style={{ left: r.x - 3 / zoom, top: r.y - 3 / zoom, width: r.w + 6 / zoom, height: r.h + 6 / zoom, border: `${bw}px solid var(--color-accent)` }}
        />
      ))}
      {handlesFor &&
        CORNERS.map((c) => {
          const cx = c.endsWith('w') ? handlesFor.x - 3 / zoom : handlesFor.x + handlesFor.w + 3 / zoom;
          const cy = c.startsWith('n') ? handlesFor.y - 3 / zoom : handlesFor.y + handlesFor.h + 3 / zoom;
          return (
            <div key={c} data-handle={c} className="absolute flex items-center justify-center" style={{ left: cx - hs / 2, top: cy - hs / 2, width: hs, height: hs, cursor: CURSORS[c] }}>
              <div className="rounded-[2px] bg-paper" style={{ width: 9 / zoom, height: 9 / zoom, border: `${bw}px solid var(--color-accent-strong)` }} />
            </div>
          );
        })}
    </>
  );
}

export function Marquee({ rect, zoom }: { rect: Rect; zoom: number }) {
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, border: `${1 / zoom}px dashed var(--color-accent)`, background: 'color-mix(in srgb, var(--color-accent) 7%, transparent)' }}
    />
  );
}

/** The line shown while dragging out a new connector. */
export function ConnectPreview({ from, to, target }: { from: Rect; to: { x: number; y: number }; target: Rect | null }) {
  const end: Rect = target ?? { x: to.x, y: to.y, w: 0, h: 0 };
  const g = connectorGeometry(from, end);
  return (
    <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1} aria-hidden>
      {target && <rect x={target.x - 4} y={target.y - 4} width={target.w + 8} height={target.h + 8} rx={4} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      <path d={g.d} stroke="var(--color-accent-strong)" strokeWidth={1.6} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" fill="none" />
      <polygon points={g.arrow} fill="var(--color-accent-strong)" />
    </svg>
  );
}
