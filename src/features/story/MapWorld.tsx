import { memo, useMemo } from 'react';
import type { Ending, Id, StoryEdge, StoryGraph, StoryNode } from '@/core/types';
import { Svg, cx } from '@/ui';
import type { Analysis, Trace } from './analysis';
import { M, edgeGeometry, rowY, shiftBox, type EdgeGeom, type MapLayout, type NodeBox } from './layout';
import { KIND_LABEL, describeCondition, describeEffect, nodeTitle } from './model';
import { KindGlyph, LaneDots } from './parts';
import type { Selection } from './uiState';

/**
 * Everything drawn in map coordinates: lane bands, threads, edges, nodes.
 * It knows nothing about panning or zooming; StoryView wraps it in a
 * transformed element and handles the pointer. Elements carry data-node-id,
 * data-edge-id and data-handle so the pointer code can tell what was hit.
 */

export interface DragState {
  id: Id;
  dx: number;
  dy: number;
  /** Where the node would land. */
  row: number;
  laneDelta: number;
}

export interface ConnectLine {
  fromId: Id;
  x: number;
  y: number;
}

interface Props {
  g: StoryGraph;
  layout: MapLayout;
  analysis: Analysis | null;
  trace: Trace | null;
  traceEndingId: Id | null;
  selection: Selection;
  drag: DragState | null;
  connectLine: ConnectLine | null;
  /** Node waiting for a tap on its target. */
  connectFrom: Id | null;
  warned: Set<Id>;
  touch: boolean;
  hint: string | null;
}

/** A node's box plus the centre of each of its lanes, for the ticks on a bar. */
type LaneBox = NodeBox & { laneX: Record<Id, number> };

const PAPER = '#fdfaf4';
const INK2 = '#5a483b';

function NodeCardImpl({
  node,
  box,
  endings,
  selected,
  dim,
  warned,
  open,
  showOpen,
  lifted,
  pulsing,
  touch,
}: {
  node: StoryNode;
  box: LaneBox;
  endings: Ending[];
  selected: boolean;
  dim: boolean;
  warned: boolean;
  open: Id[];
  showOpen: boolean;
  lifted: boolean;
  pulsing: boolean;
  touch: boolean;
}) {
  const kind = node.kind;
  const laneColor = (id: Id | undefined) => endings.find((e) => e.id === id)?.color ?? INK2;
  const color = laneColor(kind === 'ending' ? (node.endingId ?? box.lanes[0]) : box.lanes[0]);
  const title = nodeTitle(node);
  const untitled = !node.title.trim();
  const common = cx(
    'group absolute box-border flex cursor-pointer items-center select-none',
    selected && 'ring-2 ring-accent ring-offset-1 ring-offset-paper-2',
    pulsing && 'ring-2 ring-ochre',
    lifted && 'shadow-pop',
    dim && 'opacity-20',
  );
  const style = { left: box.x, top: box.y, width: box.w, height: box.h, zIndex: lifted ? 40 : undefined };
  const handle = kind !== 'ending' && !touch && (
    <span
      data-handle
      title="Drag to another node to connect"
      className={cx(
        'absolute -bottom-[9px] left-1/2 z-10 size-[14px] -translate-x-1/2 cursor-crosshair rounded-full border-2 border-paper bg-accent transition-opacity',
        selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
      )}
    />
  );
  const badge = warned && <span title="Has a warning" className="absolute -top-1 -right-1 size-2.5 rounded-full border border-paper bg-ochre" />;

  if (box.shape === 'pill') {
    return (
      <div data-node-id={node.id} title={`${title} (side branch)`} style={{ ...style, borderColor: color }} className={cx(common, 'gap-1 rounded-full border bg-paper px-2 text-[11px] leading-none text-ink-2')}>
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className={cx('min-w-0 flex-1 truncate', untitled && 'text-ink-3 italic')}>{title}</span>
        {badge}
        {handle}
      </div>
    );
  }

  if (kind === 'ending') {
    return (
      <div
        data-node-id={node.id}
        title={`Ending: ${title}`}
        style={{ ...style, background: color, borderColor: 'rgb(0 0 0 / 0.28)' }}
        className={cx(common, 'gap-1.5 rounded-t-md rounded-b-[18px] border border-b-[5px] px-2.5 text-paper')}
      >
        <KindGlyph kind="ending" size={14} className="shrink-0 opacity-90" />
        <span className="line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-[1.2] font-semibold">{title}</span>
        {badge}
      </div>
    );
  }

  const bar = box.shape === 'bar';
  const kindClass =
    kind === 'start'
      ? 'rounded-full border border-ink bg-ink text-paper'
      : kind === 'decision'
        ? 'rounded-lg border-[1.5px] border-ink-2 bg-paper text-ink'
        : kind === 'event'
          ? 'rounded-xs border border-line-strong bg-paper-3 text-ink'
          : 'rounded-lg border border-line-strong bg-paper text-ink';
  return (
    <div data-node-id={node.id} title={`${KIND_LABEL[kind]}: ${title}${node.summary ? `\n${node.summary}` : ''}`} style={style} className={cx(common, kindClass, bar ? 'justify-center gap-2 px-4' : 'gap-1.5 pr-2 pl-3')}>
      {/* which lanes: a stripe on a card, ticks along a bar */}
      {!bar && kind !== 'start' && <span className="absolute inset-y-1.5 left-1 w-[3px] rounded-full" style={{ background: color }} />}
      {bar &&
        box.lanes.map((id) => {
          const lane = endings.find((e) => e.id === id);
          const x = (box.laneX[id] ?? box.x) - box.x;
          return lane ? <span key={id} className="absolute -top-px h-[4px] w-5 -translate-x-1/2 rounded-b-xs" style={{ left: x, background: lane.color }} /> : null;
        })}
      {kind === 'decision' && <span className="absolute top-1/2 -left-[7px] size-3 -translate-y-1/2 rotate-45 border-[1.5px] border-ink-2 bg-ochre" />}
      <KindGlyph kind={kind} size={14} className={cx('shrink-0', kind === 'start' ? 'opacity-80' : 'text-ink-3')} />
      <span className={cx('min-w-0 text-[12.5px] leading-[1.2]', bar ? 'truncate font-semibold' : 'line-clamp-2 flex-1', untitled && 'italic opacity-60')}>{title}</span>
      {showOpen && <LaneDots endings={endings} on={open} className={cx(bar ? '' : 'absolute right-1.5 bottom-1', kind === 'start' && 'rounded-full bg-paper px-1 py-0.5')} />}
      {node.script.length > 0 && !bar && <span title="Has a script" className="absolute top-1.5 right-1.5 h-[5px] w-[5px] rounded-full bg-ink-3/60" />}
      {badge}
      {handle}
    </div>
  );
}

const NodeCard = memo(NodeCardImpl);

function LockChip({ color }: { color: string }) {
  return (
    <span className="relative inline-block size-[9px] shrink-0 rounded-full" style={{ background: color }}>
      <span className="absolute top-1/2 -right-[2px] -left-[2px] h-[1.5px] -translate-y-1/2 rotate-45 rounded-full bg-ink" />
    </span>
  );
}

function arrowPoints(a: EdgeGeom['arrow']): string {
  const { x, y } = a;
  if (a.dir === 'down') return `${x - 4.5},${y - 7.5} ${x + 4.5},${y - 7.5} ${x},${y}`;
  if (a.dir === 'right') return `${x - 7.5},${y - 4.5} ${x - 7.5},${y + 4.5} ${x},${y}`;
  return `${x + 7.5},${y - 4.5} ${x + 7.5},${y + 4.5} ${x},${y}`;
}

function MapWorld({ g, layout, analysis, trace, traceEndingId, selection, drag, connectLine, connectFrom, warned, touch, hint }: Props) {
  // Boxes carry the lane centres so a bar can draw its ticks.
  const boxes = useMemo(() => {
    const out: Record<Id, LaneBox> = {};
    for (const id in layout.nodes) {
      const b = layout.nodes[id];
      const laneX: Record<Id, number> = {};
      for (const l of b.lanes) laneX[l] = layout.laneById[l]?.x ?? b.x;
      out[id] = { ...b, laneX };
    }
    return out;
  }, [layout]);

  const baseEdges = useMemo(() => {
    const out: { edge: StoryEdge; geo: EdgeGeom }[] = [];
    for (const edge of g.edges) {
      const a = boxes[edge.from];
      const b = boxes[edge.to];
      if (a && b) out.push({ edge, geo: edgeGeometry(layout, edge, a, b) });
    }
    return out;
  }, [g.edges, boxes, layout]);

  const dragBox = useMemo(() => {
    const base = drag ? boxes[drag.id] : undefined;
    if (!drag || !base) return null;
    const laneX: Record<Id, number> = {};
    for (const l in base.laneX) laneX[l] = base.laneX[l] + drag.dx;
    return { ...shiftBox(base, drag.dx, drag.dy), laneX };
  }, [drag, boxes]);
  const edges = dragBox
    ? baseEdges.map((x) => (x.edge.from === drag!.id || x.edge.to === drag!.id ? { edge: x.edge, geo: edgeGeometry(layout, x.edge, x.edge.from === drag!.id ? dragBox : boxes[x.edge.from], x.edge.to === drag!.id ? dragBox : boxes[x.edge.to]) } : x))
    : baseEdges;

  const wired = useMemo(() => {
    const s = new Set<Id>();
    for (const e of g.edges) s.add(e.from).add(e.to);
    return s;
  }, [g.edges]);

  // Where a dragged node would land.
  let drop: { x: number; y: number; w: number; h: number } | null = null;
  if (drag && dragBox) {
    const base = boxes[drag.id];
    const first = layout.laneById[base.lanes[0]];
    const target = first ? layout.lanes[Math.max(0, Math.min(layout.lanes.length - 1, first.index + drag.laneDelta))] : undefined;
    const shift = first && target ? target.x - first.x : 0;
    drop = { x: base.x + shift, y: rowY(drag.row) - base.h / 2, w: base.w, h: base.h };
  }

  const fromBox = connectLine ? boxes[connectLine.fromId] : null;

  return (
    <div className="relative" style={{ width: layout.width, height: layout.height }}>
      <svg width={layout.width} height={layout.height} className="pointer-events-none absolute top-0 left-0 overflow-visible" fill="none">
        {/* lanes */}
        {layout.lanes.map((lane) => (
          <g key={lane.id} opacity={traceEndingId && traceEndingId !== lane.id ? 0.35 : 1}>
            <rect x={lane.x - M.laneW / 2 + 6} y={0} width={M.laneW - 12} height={layout.height} rx={10} fill={lane.color} fillOpacity={0.055} />
            <line x1={lane.x} x2={lane.x} y1={rowY(0)} y2={rowY(layout.rows - 1)} stroke={lane.color} strokeOpacity={0.4} strokeWidth={3} strokeLinecap="round" strokeDasharray={`0 ${M.rowH}`} />
          </g>
        ))}

        {/* threads: the planned course of each lane */}
        {layout.threads.map((t) => {
          const moving = drag && (t.from === drag.id || t.to === drag.id);
          const faded = traceEndingId && traceEndingId !== t.laneId;
          return <path key={`${t.laneId}:${t.from}:${t.to}`} d={t.d} stroke={layout.laneById[t.laneId].color} strokeWidth={3} strokeLinecap="round" strokeOpacity={moving ? 0.08 : faded ? 0.08 : 0.26} />;
        })}

        {/* edges: the connections actually made */}
        {edges.map(({ edge, geo }) => {
          const dim = !!trace && !trace.edges.has(edge.id);
          const selected = selection?.type === 'edge' && selection.id === edge.id;
          const dash = edge.condition ? '7 5' : undefined;
          const width = geo.thin ? 1.5 : geo.crossing ? 2.5 : 3;
          const multi = geo.strokes.length > 1;
          return (
            <g key={edge.id} opacity={dim ? 0.12 : 1}>
              {selected && <path d={geo.hit} stroke="#b0554b" strokeOpacity={0.3} strokeWidth={geo.strokes.length * M.threadGap + 9} strokeLinecap="round" />}
              {geo.crossing && (
                <>
                  <defs>
                    <linearGradient id={`xg-${edge.id}`} gradientUnits="userSpaceOnUse" x1={geo.ends.x1} y1={geo.ends.y1} x2={geo.ends.x2} y2={geo.ends.y2 + 0.01}>
                      <stop offset="0.15" stopColor={geo.fromColor} />
                      <stop offset="0.85" stopColor={geo.toColor} />
                    </linearGradient>
                  </defs>
                  <path d={geo.hit} stroke={PAPER} strokeWidth={7} strokeLinecap="round" />
                  <path d={geo.hit} stroke={INK2} strokeWidth={4.5} strokeLinecap="round" strokeOpacity={0.55} />
                </>
              )}
              {geo.strokes.map((s, i) => (
                <path key={i} d={s.d} stroke={geo.crossing ? `url(#xg-${edge.id})` : s.color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash} />
              ))}
              <polygon points={arrowPoints(geo.arrow)} fill={multi ? INK2 : geo.crossing ? geo.toColor : geo.strokes[0].color} stroke={PAPER} strokeWidth={0.75} />
              <path d={geo.hit} data-edge-id={edge.id} stroke="transparent" strokeWidth={touch ? 26 : 16} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} />
            </g>
          );
        })}

        {drop && <rect x={drop.x} y={drop.y} width={drop.w} height={drop.h} rx={8} stroke="#b0554b" strokeWidth={1.5} strokeDasharray="5 4" fill="#b0554b" fillOpacity={0.06} />}
        {connectLine && fromBox && (
          <path d={`M${fromBox.x + fromBox.w / 2} ${fromBox.y + fromBox.h}L${connectLine.x} ${connectLine.y}`} stroke="#b0554b" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
        )}
      </svg>

      {hint && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border border-dashed border-line-strong bg-paper-2/85 px-4 py-3 text-center text-[13px] leading-snug text-ink-3"
          style={{ left: layout.width / 2, top: rowY(3), width: Math.min(layout.width - 32, 320) }}
        >
          {hint}
        </div>
      )}

      {g.nodes.map((node) => {
        const base = boxes[node.id];
        if (!base) return null;
        const dragging = drag?.id === node.id;
        return (
          <NodeCard
            key={node.id}
            node={node}
            box={dragging && dragBox ? dragBox : base}
            endings={g.endings}
            selected={selection?.type === 'node' && selection.id === node.id}
            dim={!!trace && !trace.nodes.has(node.id)}
            warned={warned.has(node.id)}
            open={analysis?.open[node.id] ?? EMPTY}
            showOpen={wired.has(node.id) && node.kind !== 'ending' && !node.side && g.endings.length > 1}
            lifted={dragging}
            pulsing={connectFrom === node.id}
            touch={touch}
          />
        );
      })}

      {/* labels and markers on edges */}
      {edges.map(({ edge, geo }) => {
        const cond = describeCondition(edge.condition, g.variables);
        const text = edge.label.trim() || (cond ? `if ${cond}` : '');
        const locks = g.endings.filter((e) => edge.lockOut?.includes(e.id));
        const effects = edge.effects?.length ? edge.effects.map((f) => describeEffect(f, g.variables)).join(', ') : '';
        if (!text && !locks.length && !effects && !geo.crossing) return null;
        const selected = selection?.type === 'edge' && selection.id === edge.id;
        const tip = [edge.label.trim(), cond && `If ${cond}`, effects && `Sets ${effects}`, locks.length && `Locks out ${locks.map((l) => l.name).join(', ')}`, geo.crossing && 'Crosses to another lane'].filter(Boolean).join('\n');
        return (
          <div
            key={edge.id}
            data-edge-id={edge.id}
            title={tip}
            style={{ left: geo.label.x, top: geo.label.y }}
            className={cx(
              'absolute z-30 flex max-w-[150px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1 rounded-sm border bg-paper px-1 text-[10.5px] leading-[15px] whitespace-nowrap text-ink-2 select-none',
              selected ? 'border-accent' : 'border-line',
              trace && !trace.edges.has(edge.id) && 'opacity-20',
            )}
          >
            {geo.crossing && (
              <Svg size={11} className="shrink-0">
                <path d="M3 6h3.5c3.5 0 3.5 8 7 8H17M3 14h3.5c1.2 0 2-.9 2.7-2M17 6h-3.5c-1.2 0-2 .9-2.7 2" />
                <path d="m14.5 3.5 2.5 2.5-2.5 2.5M14.5 11.5 17 14l-2.5 2.5" />
              </Svg>
            )}
            {text && <span className={cx('truncate', !edge.label.trim() && 'italic')}>{text}</span>}
            {effects && <span className="shrink-0 font-semibold text-slate">±</span>}
            {locks.map((l) => (
              <LockChip key={l.id} color={l.color} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

const EMPTY: Id[] = [];

export default memo(MapWorld);
