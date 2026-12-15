import { newId } from '@/core/ids';
import { PALETTE, makeStoryNode } from '@/core/project';
import type { Ending, Id, StoryEdge, StoryGraph, StoryNode, StoryNodeKind } from '@/core/types';
import { orderLanes } from './model';

/**
 * Edits to the story graph. Each function changes the graph it is given, so
 * call them inside `updateStory(g => ...)`. They keep the graph consistent:
 * lanes ordered like the endings, no two nodes in the same slot, no edge or
 * option pointing at something that is gone.
 */

function laneSpan(g: StoryGraph, n: Pick<StoryNode, 'lanes'>): [number, number] | null {
  const idx = n.lanes.map((l) => g.endings.findIndex((e) => e.id === l)).filter((i) => i >= 0);
  return idx.length ? [Math.min(...idx), Math.max(...idx)] : null;
}

/** Is a main (non-side) node already in this row somewhere across these lanes? */
export function slotTaken(g: StoryGraph, row: number, lanes: Id[], exceptId?: Id): boolean {
  const span = laneSpan(g, { lanes });
  if (!span) return false;
  return g.nodes.some((n) => {
    if (n.id === exceptId || n.side || Math.round(n.row) !== row) return false;
    const s = laneSpan(g, n);
    return !!s && s[0] <= span[1] && span[0] <= s[1];
  });
}

/** Open an empty row at `atRow`: everything at or below it moves down one. */
export function insertRow(g: StoryGraph, atRow: number, exceptId?: Id) {
  for (const n of g.nodes) if (n.id !== exceptId && n.row >= atRow) n.row += 1;
}

/** The first row at or below `fromRow` that is free across these lanes. */
export function nextFreeRow(g: StoryGraph, lanes: Id[], fromRow: number): number {
  let row = Math.max(0, Math.round(fromRow));
  while (slotTaken(g, row, lanes)) row++;
  return row;
}

export function maxRow(g: StoryGraph): number {
  return g.nodes.reduce((m, n) => Math.max(m, Math.round(n.row)), 0);
}

export interface NewNode {
  kind?: StoryNodeKind;
  title?: string;
  lanes: Id[];
  row: number;
  side?: boolean;
}

/** Add a node. If its slot is taken, a row is inserted to make room. */
export function addNode(g: StoryGraph, opts: NewNode): StoryNode {
  const lanes = orderLanes(g, opts.lanes);
  const row = Math.max(0, Math.round(opts.row));
  const node = makeStoryNode({ kind: opts.kind ?? 'scene', title: opts.title ?? '', lanes: lanes.length ? lanes : g.endings.slice(0, 1).map((e) => e.id), row, side: !!opts.side });
  if (!node.side && slotTaken(g, row, node.lanes)) insertRow(g, row);
  g.nodes.push(node);
  return node;
}

export function removeEdge(g: StoryGraph, edgeId: Id) {
  g.edges = g.edges.filter((e) => e.id !== edgeId);
  for (const n of g.nodes) for (const b of n.script) if (b.type === 'choice') for (const o of b.options) if (o.edgeId === edgeId) o.edgeId = null;
}

export function removeNode(g: StoryGraph, nodeId: Id) {
  for (const e of g.edges.filter((x) => x.from === nodeId || x.to === nodeId)) removeEdge(g, e.id);
  g.nodes = g.nodes.filter((n) => n.id !== nodeId);
}

/** Connect two nodes. Returns the existing edge if they are already connected that way. */
export function addEdge(g: StoryGraph, from: Id, to: Id, label = ''): StoryEdge | null {
  if (from === to || !g.nodes.some((n) => n.id === from) || !g.nodes.some((n) => n.id === to)) return null;
  const existing = g.edges.find((e) => e.from === from && e.to === to);
  if (existing) return existing;
  const edge: StoryEdge = { id: newId('ed'), from, to, label, condition: null, effects: [], lockOut: [] };
  g.edges.push(edge);
  return edge;
}

/** Put a node in a row and shift it sideways by whole lanes. Makes room if the slot is taken. */
export function moveNode(g: StoryGraph, nodeId: Id, row: number, laneDelta = 0) {
  const n = g.nodes.find((x) => x.id === nodeId);
  if (!n) return;
  if (laneDelta && n.kind !== 'ending') {
    const idx = n.lanes.map((l) => g.endings.findIndex((e) => e.id === l)).filter((i) => i >= 0);
    if (idx.length) {
      const d = Math.max(-Math.min(...idx), Math.min(g.endings.length - 1 - Math.max(...idx), laneDelta));
      n.lanes = idx.map((i) => g.endings[i + d].id);
    }
  }
  n.row = Math.max(0, Math.round(row));
  if (!n.side && slotTaken(g, n.row, n.lanes, n.id)) insertRow(g, n.row, n.id);
}

export function setNodeLanes(g: StoryGraph, nodeId: Id, lanes: Id[]) {
  const n = g.nodes.find((x) => x.id === nodeId);
  if (!n) return;
  const next = orderLanes(g, lanes);
  if (!next.length) return; // a node is always on at least one lane
  n.lanes = next;
  if (!n.side && slotTaken(g, Math.round(n.row), n.lanes, n.id)) insertRow(g, Math.round(n.row), n.id);
}

export function setNodeKind(g: StoryGraph, nodeId: Id, kind: StoryNodeKind) {
  const n = g.nodes.find((x) => x.id === nodeId);
  if (!n) return;
  n.kind = kind;
  if (kind === 'ending') {
    n.side = false;
    n.endingId = n.endingId && n.lanes.includes(n.endingId) ? n.endingId : n.lanes[0];
    setNodeLanes(g, nodeId, [n.endingId!]);
  } else {
    delete n.endingId;
  }
}

/** Which ending an ending node concludes; it moves to that lane. */
export function setNodeEnding(g: StoryGraph, nodeId: Id, endingId: Id) {
  const n = g.nodes.find((x) => x.id === nodeId);
  if (!n || !g.endings.some((e) => e.id === endingId)) return;
  n.endingId = endingId;
  setNodeLanes(g, nodeId, [endingId]);
}

/** Round rows, separate nodes that share a slot, and close up empty rows. */
export function tidyRows(g: StoryGraph) {
  for (const n of g.nodes) n.row = Math.max(0, Math.round(n.row));
  const order = [...g.nodes].sort((a, b) => a.row - b.row);
  for (const n of order) if (!n.side && slotTaken(g, n.row, n.lanes, n.id)) insertRow(g, n.row, n.id);
  const rows = [...new Set(g.nodes.map((n) => n.row))].sort((a, b) => a - b);
  const map = new Map(rows.map((r, i) => [r, i]));
  for (const n of g.nodes) n.row = map.get(n.row)!;
}

/* ------------------------------ endings --------------------------- */

/** Add an ending with its lane and ending node. Moments shared by every lane stay shared. */
export function addEnding(g: StoryGraph, name?: string): Ending {
  const before = g.endings.map((e) => e.id);
  const used = new Set(g.endings.map((e) => e.color));
  const ending: Ending = {
    id: newId('end'),
    name: name ?? `Ending ${String.fromCharCode(65 + (g.endings.length % 26))}`,
    color: PALETTE.find((c) => !used.has(c)) ?? PALETTE[g.endings.length % PALETTE.length],
    summary: '',
  };
  const endingRows = g.nodes.filter((n) => n.kind === 'ending').map((n) => Math.round(n.row));
  const row = endingRows.length ? Math.max(...endingRows) : maxRow(g) + 1;
  g.endings.push(ending);
  for (const n of g.nodes) {
    if (n.kind !== 'ending' && before.length > 0 && before.every((id) => n.lanes.includes(id))) n.lanes.push(ending.id);
  }
  g.nodes.push(makeStoryNode({ kind: 'ending', title: ending.name, lanes: [ending.id], row, endingId: ending.id }));
  return ending;
}

/** What removing an ending would do: nodes only on its lane go, others just leave the lane. */
export function endingRemovalImpact(g: StoryGraph, endingId: Id): { removed: StoryNode[]; trimmed: number } {
  const removed = g.nodes.filter((n) => n.lanes.length > 0 && n.lanes.every((l) => l === endingId));
  const trimmed = g.nodes.filter((n) => n.lanes.includes(endingId) && !n.lanes.every((l) => l === endingId)).length;
  return { removed, trimmed };
}

export function removeEnding(g: StoryGraph, endingId: Id): Id[] {
  if (g.endings.length <= 1) return [];
  const { removed } = endingRemovalImpact(g, endingId);
  for (const n of removed) removeNode(g, n.id);
  for (const n of g.nodes) {
    n.lanes = n.lanes.filter((l) => l !== endingId);
    if (n.endingId === endingId) delete n.endingId;
  }
  for (const e of g.edges) e.lockOut = (e.lockOut ?? []).filter((l) => l !== endingId);
  g.endings = g.endings.filter((e) => e.id !== endingId);
  return removed.map((n) => n.id);
}

/** Move an ending's lane one place left (-1) or right (+1). */
export function moveEnding(g: StoryGraph, endingId: Id, dir: -1 | 1) {
  const i = g.endings.findIndex((e) => e.id === endingId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= g.endings.length) return;
  const [e] = g.endings.splice(i, 1);
  g.endings.splice(j, 0, e);
  for (const n of g.nodes) n.lanes = orderLanes(g, n.lanes);
}
