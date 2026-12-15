import type { Id, StoryEdge, StoryGraph, StoryNodeKind } from '@/core/types';
import { orderLanes } from './model';

/**
 * Geometry of the story map, computed from the graph alone.
 *
 * Map units are unitless (1 unit = 1 CSS px at zoom 1). Each ending is a
 * lane (a column); each row is a slot down the page. A node on several lanes
 * is a bar across them, a node on one lane is a card, and a side node is a
 * pill in a gutter to the right of its lane.
 *
 * Each lane also has a thread: a line that passes through every main node on
 * the lane, top to bottom. Inside a shared node the threads of its lanes run
 * bundled side by side through the middle, so the shared trunk of the story
 * reads as one braid that separates as lanes go their own way.
 */

export const M = {
  laneW: 176,
  rowH: 104,
  top: 36,
  pad: 40,
  cardW: 140,
  cardH: 54,
  barH: 46,
  pillW: 108,
  pillH: 28,
  /** Extra width a lane gets when side nodes hang off it. */
  gutter: 124,
  /** Distance between bundled threads. */
  threadGap: 5,
  /** Height over which a thread bends from one x to another. */
  bend: 42,
};

export interface LaneGeom {
  id: Id;
  index: number;
  name: string;
  color: string;
  /** Centre line of the lane. */
  x: number;
  left: number;
  width: number;
}

export interface NodeBox {
  id: Id;
  kind: StoryNodeKind;
  shape: 'bar' | 'card' | 'pill';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Lanes the node sits on, in lane order. */
  lanes: Id[];
  /** Where each lane's thread passes through the node. */
  threadX: Record<Id, number>;
}

export interface ThreadSegment {
  laneId: Id;
  from: Id;
  to: Id;
  d: string;
}

export interface MapLayout {
  lanes: LaneGeom[];
  laneById: Record<Id, LaneGeom>;
  nodes: Record<Id, NodeBox>;
  threads: ThreadSegment[];
  width: number;
  height: number;
  /** Number of rows drawn, including spare rows at the bottom. */
  rows: number;
}

/** Centre y of a row. */
export const rowY = (row: number) => M.top + M.cardH / 2 + row * M.rowH;
/** The row nearest to a y position. */
export const rowAt = (y: number) => Math.max(0, Math.round((y - M.top - M.cardH / 2) / M.rowH));

/** Index of the lane under an x position (clamped to the first and last lane). */
export function laneIndexAt(layout: MapLayout, x: number): number {
  const i = layout.lanes.findIndex((l) => x < l.left + l.width);
  return i < 0 ? layout.lanes.length - 1 : i;
}

const r = (n: number) => Math.round(n * 10) / 10;

interface Link {
  d: string;
  labelX: number;
  labelY: number;
}

/**
 * A downward line from (x1,y1) to (x2,y2) that bends once and otherwise runs
 * straight. It keeps to whichever end is nearer `homeX` (its own lane) for
 * the straight part: leaving a bundle it bends at once; joining one, late.
 */
export function linkPath(x1: number, y1: number, x2: number, y2: number, homeX: number): Link {
  const dy = y2 - y1;
  if (Math.abs(x1 - x2) < 0.5) return { d: `M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}`, labelX: x1, labelY: y1 + dy / 2 };
  const b = Math.min(dy, M.bend);
  const late = Math.abs(x1 - homeX) < Math.abs(x2 - homeX);
  if (late) {
    const ys = y2 - b;
    return {
      d: `M${r(x1)} ${r(y1)}L${r(x1)} ${r(ys)}C${r(x1)} ${r(ys + b / 2)} ${r(x2)} ${r(ys + b / 2)} ${r(x2)} ${r(y2)}`,
      labelX: x1,
      labelY: Math.max(ys - 12, y1 + 11),
    };
  }
  const ye = y1 + b;
  return {
    d: `M${r(x1)} ${r(y1)}C${r(x1)} ${r(y1 + b / 2)} ${r(x2)} ${r(y1 + b / 2)} ${r(x2)} ${r(ye)}L${r(x2)} ${r(y2)}`,
    labelX: x2,
    labelY: Math.min(ye + 12, y2 - 11),
  };
}

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, gap = 4) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

export function computeLayout(g: StoryGraph): MapLayout {
  // Lanes. A lane with side nodes gets a gutter on its right for them.
  const withSide = new Set<Id>();
  for (const n of g.nodes) if (n.side) withSide.add(orderLanes(g, n.lanes)[0]);
  const lanes: LaneGeom[] = [];
  const laneById: Record<Id, LaneGeom> = {};
  let cursor = M.pad;
  g.endings.forEach((e, index) => {
    const width = M.laneW + (withSide.has(e.id) ? M.gutter : 0);
    const lane: LaneGeom = { id: e.id, index, name: e.name, color: e.color, x: cursor + M.laneW / 2, left: cursor, width };
    lanes.push(lane);
    laneById[e.id] = lane;
    cursor += width;
  });
  const width = cursor + M.pad;

  // Main nodes.
  const nodes: Record<Id, NodeBox> = {};
  const main: NodeBox[] = [];
  let lastRow = 0;
  for (const n of g.nodes) {
    lastRow = Math.max(lastRow, n.row);
    if (n.side) continue;
    let ids = orderLanes(g, n.lanes);
    if (!ids.length && lanes.length) ids = [lanes[0].id];
    const xs = ids.map((id) => laneById[id].x);
    const cy = rowY(n.row);
    const threadX: Record<Id, number> = {};
    let box: NodeBox;
    if (ids.length > 1) {
      const left = Math.min(...xs) - M.cardW / 2;
      const right = Math.max(...xs) + M.cardW / 2;
      const cx = (left + right) / 2;
      ids.forEach((id, i) => (threadX[id] = cx + (i - (ids.length - 1) / 2) * M.threadGap));
      box = { id: n.id, kind: n.kind, shape: 'bar', x: left, y: cy - M.barH / 2, w: right - left, h: M.barH, lanes: ids, threadX };
    } else {
      const cx = xs[0] ?? M.pad + M.laneW / 2;
      if (ids[0]) threadX[ids[0]] = cx;
      box = { id: n.id, kind: n.kind, shape: 'card', x: cx - M.cardW / 2, y: cy - M.cardH / 2, w: M.cardW, h: M.cardH, lanes: ids, threadX };
    }
    nodes[n.id] = box;
    main.push(box);
  }

  // Side nodes sit in their lane's gutter, stepping down past anything in the way.
  const placed: NodeBox[] = [];
  for (const n of [...g.nodes].filter((x) => x.side).sort((a, b) => a.row - b.row)) {
    let ids = orderLanes(g, n.lanes);
    if (!ids.length && lanes.length) ids = [lanes[0].id];
    const lane = laneById[ids[0]];
    const cx = (lane?.x ?? M.pad + M.laneW / 2) + M.cardW / 2 + 12 + M.pillW / 2;
    const box: NodeBox = { id: n.id, kind: n.kind, shape: 'pill', x: cx - M.pillW / 2, y: rowY(n.row) - M.pillH / 2, w: M.pillW, h: M.pillH, lanes: ids, threadX: {} };
    for (let tries = 0; tries < 8 && (main.some((m) => overlaps(m, box)) || placed.some((p) => overlaps(p, box))); tries++) {
      box.y += tries === 0 ? M.rowH / 2 - 4 : M.pillH + 6;
    }
    for (const id of ids) box.threadX[id] = cx;
    nodes[n.id] = box;
    placed.push(box);
  }

  // Threads: each lane's line through its main nodes, top to bottom.
  const threads: ThreadSegment[] = [];
  for (const lane of lanes) {
    const on = main.filter((b) => b.lanes.includes(lane.id)).sort((a, b) => a.y - b.y || (a.kind === 'ending' ? 1 : 0) - (b.kind === 'ending' ? 1 : 0));
    for (let i = 0; i + 1 < on.length; i++) {
      const a = on[i];
      const b = on[i + 1];
      if (b.y - (a.y + a.h) < 4) continue;
      threads.push({ laneId: lane.id, from: a.id, to: b.id, d: linkPath(a.threadX[lane.id], a.y + a.h, b.threadX[lane.id], b.y, lane.x).d });
    }
  }

  const rows = Math.ceil(lastRow) + 3;
  return { lanes, laneById, nodes, threads, width, height: rowY(rows - 1) + M.cardH / 2 + M.rowH / 2, rows };
}

/** A node's box moved by a drag that has not been dropped yet. */
export function shiftBox(box: NodeBox, dx: number, dy: number): NodeBox {
  const threadX: Record<Id, number> = {};
  for (const id in box.threadX) threadX[id] = box.threadX[id] + dx;
  return { ...box, x: box.x + dx, y: box.y + dy, threadX };
}

export interface EdgeGeom {
  id: Id;
  /** One line per lane the edge travels; a single line when it crosses lanes. */
  strokes: { d: string; color: string }[];
  /** A path along the edge, for hit testing. */
  hit: string;
  /** The edge joins nodes that share no lane: the story shifts to another ending's lane. */
  crossing: boolean;
  /** Colours at each end of a crossing edge. */
  fromColor: string;
  toColor: string;
  /** One end is a side node: drawn as a thin capillary. */
  thin: boolean;
  label: { x: number; y: number };
  arrow: { x: number; y: number; dir: 'down' | 'left' | 'right' };
  /** End points, for the gradient of a crossing edge. */
  ends: { x1: number; y1: number; x2: number; y2: number };
}

const INK = '#5a483b';

export function edgeGeometry(layout: Pick<MapLayout, 'laneById'>, edge: Pick<StoryEdge, 'id'>, a: NodeBox, b: NodeBox): EdgeGeom {
  const shared = a.lanes.filter((l) => b.lanes.includes(l));
  const crossing = shared.length === 0;
  const thin = a.shape === 'pill' || b.shape === 'pill';
  const color = (id: Id | undefined) => (id && layout.laneById[id]?.color) || INK;
  const fromColor = color(shared[0] ?? a.lanes[0]);
  const toColor = color(shared[0] ?? b.lanes[0]);
  const acx = a.x + a.w / 2;
  const bcx = b.x + b.w / 2;
  const base = { id: edge.id, crossing, thin, fromColor, toColor };

  // Downward: the usual case.
  if (b.y - (a.y + a.h) >= 6) {
    const y1 = a.y + a.h;
    const y2 = b.y;
    if (crossing) {
      const ym = (y1 + y2) / 2;
      const d = `M${r(acx)} ${r(y1)}C${r(acx)} ${r(ym)} ${r(bcx)} ${r(ym)} ${r(bcx)} ${r(y2)}`;
      return { ...base, strokes: [{ d, color: fromColor }], hit: d, label: { x: (acx + bcx) / 2, y: ym }, arrow: { x: bcx, y: y2, dir: 'down' }, ends: { x1: acx, y1, x2: bcx, y2 } };
    }
    const ids = thin ? shared.slice(0, 1) : shared;
    const links = ids.map((id) => ({ id, ...linkPath(a.threadX[id] ?? acx, y1, b.threadX[id] ?? bcx, y2, layout.laneById[id]?.x ?? acx) }));
    const mid = links[Math.floor((links.length - 1) / 2)];
    const endX = ids.reduce((s, id) => s + (b.threadX[id] ?? bcx), 0) / ids.length;
    return {
      ...base,
      strokes: links.map((l) => ({ d: l.d, color: color(l.id) })),
      hit: mid.d,
      label: { x: mid.labelX, y: mid.labelY },
      arrow: { x: endX, y: y2, dir: 'down' },
      ends: { x1: acx, y1, x2: bcx, y2 },
    };
  }

  // Side by side: leave one flank, enter the other.
  const acy = a.y + a.h / 2;
  const bcy = b.y + b.h / 2;
  if (a.x + a.w + 8 <= b.x || b.x + b.w + 8 <= a.x) {
    const right = a.x + a.w <= b.x;
    const x1 = right ? a.x + a.w : a.x;
    const x2 = right ? b.x : b.x + b.w;
    const k = Math.max(16, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
    const d = `M${r(x1)} ${r(acy)}C${r(x1 + k)} ${r(acy)} ${r(x2 - k)} ${r(bcy)} ${r(x2)} ${r(bcy)}`;
    return { ...base, strokes: [{ d, color: fromColor }], hit: d, label: { x: (x1 + x2) / 2, y: (acy + bcy) / 2 }, arrow: { x: x2, y: bcy, dir: right ? 'right' : 'left' }, ends: { x1, y1: acy, x2, y2: bcy } };
  }

  // Back up the page: loop out to the right and come in from above.
  const y1 = a.y + a.h;
  const y2 = b.y;
  const out = Math.max(a.x + a.w, b.x + b.w) + 36;
  const ym = (y1 + y2) / 2;
  const d = `M${r(acx)} ${r(y1)}C${r(acx)} ${r(y1 + 44)} ${r(out)} ${r(y1 + 44)} ${r(out)} ${r(ym)}C${r(out)} ${r(y2 - 44)} ${r(bcx)} ${r(y2 - 44)} ${r(bcx)} ${r(y2)}`;
  return { ...base, strokes: [{ d, color: fromColor }], hit: d, label: { x: out, y: ym }, arrow: { x: bcx, y: y2, dir: 'down' }, ends: { x1: acx, y1, x2: bcx, y2 } };
}

/** The view that shows the whole map inside a viewport of the given size. */
export function fitView(layout: Pick<MapLayout, 'width' | 'height'>, viewW: number, viewH: number, maxZoom = 1): { x: number; y: number; zoom: number } {
  if (viewW <= 0 || viewH <= 0) return { x: 0, y: 0, zoom: 1 };
  const zoom = Math.max(0.15, Math.min(maxZoom, viewW / layout.width, viewH / layout.height));
  return { x: (viewW - layout.width * zoom) / 2, y: Math.max(0, Math.min(16, (viewH - layout.height * zoom) / 2)), zoom };
}
