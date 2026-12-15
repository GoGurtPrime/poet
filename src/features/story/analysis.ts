import type { Id, StoryEdge, StoryGraph } from '@/core/types';
import { nodeTitle, orderLanes, startNode } from './model';

/**
 * Questions about the shape of the story that keep the writer oriented:
 * which endings can still be reached from each node, what is on the way to a
 * given ending, and what is not wired up yet. Pure functions of the graph.
 */

export type WarningKind = 'no-start' | 'ending-no-path' | 'unreachable' | 'dead-end' | 'option-no-edge' | 'lane-claim';

export interface StoryWarning {
  /** Stable for a given problem, usable as a React key. */
  id: string;
  kind: WarningKind;
  /** The node to select when the warning is clicked, if there is one. */
  nodeId: Id | null;
  message: string;
}

export interface Analysis {
  startId: Id | null;
  /** Nodes that can be arrived at from the start, ignoring conditions. */
  fromStart: Set<Id>;
  /** Per node: endings that some onward path reaches without taking an edge that locks them out. */
  reach: Record<Id, Id[]>;
  /** Per node: endings locked out on every path from the start to it. */
  lockedIn: Record<Id, Id[]>;
  /** Per node: endings still open when the story passes through it (reach minus lockedIn). */
  open: Record<Id, Id[]>;
  warnings: StoryWarning[];
}

interface Index {
  out: Map<Id, StoryEdge[]>;
  inc: Map<Id, StoryEdge[]>;
}

function indexEdges(g: StoryGraph): Index {
  const ids = new Set(g.nodes.map((n) => n.id));
  const out = new Map<Id, StoryEdge[]>();
  const inc = new Map<Id, StoryEdge[]>();
  for (const n of g.nodes) {
    out.set(n.id, []);
    inc.set(n.id, []);
  }
  for (const e of g.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    out.get(e.from)!.push(e);
    inc.get(e.to)!.push(e);
  }
  return { out, inc };
}

function walk(from: Id[], next: (id: Id) => Id[]): Set<Id> {
  const seen = new Set<Id>(from);
  const queue = [...from];
  while (queue.length) {
    const id = queue.pop()!;
    for (const n of next(id)) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Nodes from which `endingId` can be reached without an edge that locks it out. */
function canReach(g: StoryGraph, ix: Index, endingId: Id): Set<Id> {
  const targets = g.nodes.filter((n) => n.kind === 'ending' && n.endingId === endingId).map((n) => n.id);
  return walk(targets, (id) => ix.inc.get(id)!.filter((e) => !e.lockOut?.includes(endingId)).map((e) => e.from));
}

export function analyse(g: StoryGraph): Analysis {
  const ix = indexEdges(g);
  const start = startNode(g);
  const startId = start?.id ?? null;
  const fromStart = startId ? walk([startId], (id) => ix.out.get(id)!.map((e) => e.to)) : new Set<Id>();

  const reachSets: Record<Id, Set<Id>> = {};
  for (const n of g.nodes) reachSets[n.id] = new Set();
  for (const end of g.endings) for (const id of canReach(g, ix, end.id)) reachSets[id].add(end.id);

  // Endings locked on every way in: intersect over incoming paths until stable.
  const locked = new Map<Id, Set<Id>>();
  if (startId) {
    locked.set(startId, new Set());
    const queue = [startId];
    while (queue.length) {
      const id = queue.pop()!;
      const here = locked.get(id)!;
      for (const e of ix.out.get(id)!) {
        const arriving = new Set([...here, ...(e.lockOut ?? [])]);
        const prev = locked.get(e.to);
        if (e.to === startId) continue;
        if (!prev) {
          locked.set(e.to, arriving);
          queue.push(e.to);
        } else {
          let shrunk = false;
          for (const x of [...prev]) {
            if (!arriving.has(x)) {
              prev.delete(x);
              shrunk = true;
            }
          }
          if (shrunk) queue.push(e.to);
        }
      }
    }
  }

  const reach: Record<Id, Id[]> = {};
  const lockedIn: Record<Id, Id[]> = {};
  const open: Record<Id, Id[]> = {};
  for (const n of g.nodes) {
    const l = locked.get(n.id) ?? new Set<Id>();
    reach[n.id] = orderLanes(g, [...reachSets[n.id]]);
    lockedIn[n.id] = orderLanes(g, [...l]);
    open[n.id] = reach[n.id].filter((x) => !l.has(x));
  }

  /* ---- warnings ---- */
  const warnings: StoryWarning[] = [];
  const endingName = (id: Id) => g.endings.find((e) => e.id === id)?.name || 'Unnamed ending';
  const reported = new Set<Id>();

  if (!start) warnings.push({ id: 'no-start', kind: 'no-start', nodeId: null, message: 'The story has no start node.' });

  const reachableEndings = new Set(startId ? reach[startId] : []);
  for (const end of g.endings) {
    if (reachableEndings.has(end.id)) continue;
    const node = g.nodes.find((n) => n.kind === 'ending' && n.endingId === end.id);
    if (node) reported.add(node.id);
    warnings.push({
      id: `ending-no-path:${end.id}`,
      kind: 'ending-no-path',
      nodeId: node?.id ?? null,
      message: node ? `No path leads from the start to "${end.name || 'Unnamed ending'}".` : `"${end.name || 'Unnamed ending'}" has no ending node.`,
    });
  }

  for (const n of g.nodes) {
    const title = nodeTitle(n);
    if (start && n.id !== startId && !fromStart.has(n.id) && !reported.has(n.id)) {
      warnings.push({ id: `unreachable:${n.id}`, kind: 'unreachable', nodeId: n.id, message: `"${title}" cannot be reached from the start.` });
    }
    if (n.kind !== 'ending' && ix.out.get(n.id)!.length === 0 && (fromStart.has(n.id) || !start)) {
      warnings.push({ id: `dead-end:${n.id}`, kind: 'dead-end', nodeId: n.id, message: `"${title}" leads nowhere and is not an ending.` });
    }
    for (const b of n.script) {
      if (b.type !== 'choice') continue;
      for (const o of b.options) {
        if (o.edgeId && g.edges.some((e) => e.id === o.edgeId)) continue;
        warnings.push({
          id: `option-no-edge:${o.id}`,
          kind: 'option-no-edge',
          nodeId: n.id,
          message: `In "${title}", the option "${o.text.trim() || 'untitled'}" does not lead to a node.`,
        });
      }
    }
    if (fromStart.has(n.id) && n.kind !== 'ending') {
      const lost = orderLanes(g, n.lanes).filter((l) => reachableEndings.has(l) && !open[n.id].includes(l));
      if (lost.length) {
        warnings.push({
          id: `lane-claim:${n.id}`,
          kind: 'lane-claim',
          nodeId: n.id,
          message: `"${title}" sits on the lane of ${lost.map((l) => `"${endingName(l)}"`).join(', ')}, which cannot be reached from it.`,
        });
      }
    }
  }

  return { startId, fromStart, reach, lockedIn, open, warnings };
}

export interface Trace {
  nodes: Set<Id>;
  edges: Set<Id>;
  /** False when no wired path exists yet; the trace then shows the ending's lane instead. */
  connected: boolean;
}

/** Everything that lies on some path from the start to an ending. */
export function traceEnding(g: StoryGraph, endingId: Id): Trace {
  const ix = indexEdges(g);
  const start = startNode(g);
  const ok = (e: StoryEdge) => !e.lockOut?.includes(endingId);
  let nodes = new Set<Id>();
  if (start) {
    const fwd = walk([start.id], (id) => ix.out.get(id)!.filter(ok).map((e) => e.to));
    const bwd = canReach(g, ix, endingId);
    for (const id of fwd) if (bwd.has(id)) nodes.add(id);
  }
  const connected = nodes.size > 0;
  if (!connected) nodes = new Set(g.nodes.filter((n) => n.lanes.includes(endingId)).map((n) => n.id));
  const edges = new Set<Id>();
  for (const e of g.edges) if (nodes.has(e.from) && nodes.has(e.to) && ok(e)) edges.add(e.id);
  return { nodes, edges, connected };
}
