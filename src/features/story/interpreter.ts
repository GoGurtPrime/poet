import type { Condition, Effect, Id, StoryEdge, StoryGraph, StoryNode } from '@/core/types';
import { coerce, describeCondition, isGroup, isNot, nodeTitle, startNode, type Value } from './model';

/**
 * A small interpreter for the story graph: enough to read a story through as
 * a player would. It is a pure state machine; the same rules are what a game
 * runtime would implement from the exported data.
 */

export type Vars = Record<Id, Value>;

export function initialVars(g: StoryGraph): Vars {
  const vars: Vars = {};
  for (const v of g.variables) vars[v.id] = coerce(v.initial, v.type);
  return vars;
}

function compare(a: Value, op: string, b: Value): boolean {
  if (typeof a === 'number') b = typeof b === 'number' ? b : parseFloat(String(b));
  else if (typeof a === 'boolean') b = b === true || b === 'true';
  else b = String(b);
  switch (op) {
    case '==':
      return a === b;
    case '!=':
      return a !== b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case '<':
      return a < b;
    case '<=':
      return a <= b;
  }
  return false;
}

/** No condition is always true. A condition on a variable that no longer exists is false. */
export function evalCondition(c: Condition | null | undefined, vars: Vars): boolean {
  if (!c) return true;
  if (isGroup(c)) return c.op === 'all' ? c.of.every((x) => evalCondition(x, vars)) : c.of.some((x) => evalCondition(x, vars));
  if (isNot(c)) return !evalCondition(c.of, vars);
  if (!(c.variableId in vars)) return false;
  return compare(vars[c.variableId], c.op, c.value);
}

/** Returns new variable values; the input is not changed. */
export function applyEffects(effects: Effect[] | undefined, vars: Vars): Vars {
  if (!effects?.length) return vars;
  const out = { ...vars };
  for (const e of effects) {
    if (!(e.variableId in out)) continue;
    const cur = out[e.variableId];
    if (e.op === 'add' && typeof cur === 'number') out[e.variableId] = cur + (typeof e.value === 'number' ? e.value : parseFloat(String(e.value)) || 0);
    else if (e.op === 'add' && typeof cur === 'string') out[e.variableId] = cur + String(e.value);
    else out[e.variableId] = typeof cur === 'number' ? coerce(e.value, 'number') : typeof cur === 'boolean' ? coerce(e.value, 'flag') : String(e.value);
  }
  return out;
}

export type PlayEntry =
  | { kind: 'node'; nodeId: Id; title: string }
  | { kind: 'line'; id: Id; speakerId: Id | null; speakerLabel?: string; direction?: string; text: string }
  | { kind: 'narration'; id: Id; text: string }
  | { kind: 'direction'; id: Id; text: string }
  | { kind: 'page'; id: Id; pageId: Id }
  | { kind: 'picked'; text: string };

export interface PlayOption {
  /** `opt:<option id>` for a choice option, `edge:<edge id>` for a plain way out. */
  key: string;
  text: string;
  available: boolean;
  /** Reading of the condition, shown when the option is conditional. */
  requires: string;
  toNodeId: Id | null;
}

export interface PlayState {
  nodeId: Id | null;
  /** Index of the script block the story is waiting at. */
  cursor: number;
  vars: Vars;
  /** Endings locked out by the edges taken so far. */
  locked: Id[];
  log: PlayEntry[];
  status: 'choice' | 'ended' | 'stuck';
  /** Set when status is 'ended'. */
  endingId: Id | null;
  prompt: string;
  options: PlayOption[];
  /** Why the story stopped, when status is 'stuck'. */
  note: string;
}

const MAX_AUTO_STEPS = 500;

function follow(g: StoryGraph, s: PlayState, edge: StoryEdge): StoryNode | null {
  s.vars = applyEffects(edge.effects, s.vars);
  for (const id of edge.lockOut ?? []) if (!s.locked.includes(id)) s.locked.push(id);
  const node = g.nodes.find((n) => n.id === edge.to) ?? null;
  s.nodeId = node?.id ?? null;
  s.cursor = 0;
  if (node) s.log.push({ kind: 'node', nodeId: node.id, title: nodeTitle(node) });
  return node;
}

function stop(s: PlayState, note: string): PlayState {
  s.status = 'stuck';
  s.note = note;
  return s;
}

/** Run forward from the cursor until the player has to choose or the story stops. */
function run(g: StoryGraph, s: PlayState): PlayState {
  s.options = [];
  s.prompt = '';
  s.note = '';
  for (let steps = 0; ; steps++) {
    const node = g.nodes.find((n) => n.id === s.nodeId);
    if (!node) return stop(s, 'The story leads to a node that no longer exists.');
    if (steps > MAX_AUTO_STEPS) return stop(s, 'The story loops here without ever asking for a choice.');

    for (; s.cursor < node.script.length; s.cursor++) {
      const b = node.script[s.cursor];
      if (b.type === 'line') {
        if (evalCondition(b.condition, s.vars)) s.log.push({ kind: 'line', id: b.id, speakerId: b.speakerId, speakerLabel: b.speakerLabel, direction: b.direction, text: b.text });
      } else if (b.type === 'narration') {
        if (evalCondition(b.condition, s.vars)) s.log.push({ kind: 'narration', id: b.id, text: b.text });
      } else if (b.type === 'direction') {
        s.log.push({ kind: 'direction', id: b.id, text: b.text });
      } else if (b.type === 'page') {
        s.log.push({ kind: 'page', id: b.id, pageId: b.pageId });
      } else if (b.options.length) {
        s.status = 'choice';
        s.prompt = b.prompt;
        s.options = b.options.map((o) => {
          const edge = o.edgeId ? g.edges.find((e) => e.id === o.edgeId) : undefined;
          const cond: Condition | null = o.condition && edge?.condition ? { op: 'all', of: [o.condition, edge.condition] } : (o.condition ?? edge?.condition ?? null);
          return { key: `opt:${o.id}`, text: o.text.trim() || 'Untitled option', available: evalCondition(cond, s.vars), requires: describeCondition(cond, g.variables), toNodeId: edge?.to ?? null };
        });
        return s;
      }
    }

    if (node.kind === 'ending') {
      s.status = 'ended';
      s.endingId = node.endingId ?? null;
      return s;
    }

    // Edges that belong to a choice option are only taken by picking that option.
    const bound = new Set<Id>();
    for (const b of node.script) if (b.type === 'choice') for (const o of b.options) if (o.edgeId) bound.add(o.edgeId);
    const free = g.edges.filter((e) => e.from === node.id && !bound.has(e.id));
    if (!free.length) return stop(s, `"${nodeTitle(node)}" leads nowhere and is not an ending.`);
    const open = free.filter((e) => evalCondition(e.condition, s.vars));
    if (!open.length) return stop(s, `Every way out of "${nodeTitle(node)}" has a condition that is not met.`);
    if (open.length === 1) {
      follow(g, s, open[0]);
      continue;
    }
    s.status = 'choice';
    s.options = free.map((e) => ({
      key: `edge:${e.id}`,
      text: e.label.trim() || nodeTitle(g.nodes.find((n) => n.id === e.to)),
      available: evalCondition(e.condition, s.vars),
      requires: describeCondition(e.condition, g.variables),
      toNodeId: e.to,
    }));
    return s;
  }
}

/** Begin at the start node (or at `fromNodeId`) with every variable at its initial value. */
export function startPlay(g: StoryGraph, fromNodeId?: Id | null): PlayState {
  const node = (fromNodeId ? g.nodes.find((n) => n.id === fromNodeId) : null) ?? startNode(g);
  const s: PlayState = { nodeId: node?.id ?? null, cursor: 0, vars: initialVars(g), locked: [], log: [], status: 'stuck', endingId: null, prompt: '', options: [], note: '' };
  if (!node) return stop(s, 'The story has no start node.');
  s.log.push({ kind: 'node', nodeId: node.id, title: nodeTitle(node) });
  return run(g, s);
}

/** Pick one of `state.options`. Returns a new state; the input is not changed. */
export function choose(g: StoryGraph, state: PlayState, key: string): PlayState {
  const option = state.options.find((o) => o.key === key);
  if (state.status !== 'choice' || !option || !option.available) return state;
  const s: PlayState = { ...state, locked: [...state.locked], log: [...state.log, { kind: 'picked', text: option.text }] };
  const node = g.nodes.find((n) => n.id === s.nodeId);
  if (!node) return stop(s, 'The story leads to a node that no longer exists.');

  if (key.startsWith('edge:')) {
    const edge = g.edges.find((e) => e.id === key.slice(5));
    if (!edge) return stop(s, 'That way out no longer exists.');
    follow(g, s, edge);
    return run(g, s);
  }

  const block = node.script[s.cursor];
  const opt = block?.type === 'choice' ? block.options.find((o) => `opt:${o.id}` === key) : undefined;
  if (!opt) return stop(s, 'That option no longer exists.');
  s.vars = applyEffects(opt.effects, s.vars);
  const edge = opt.edgeId ? g.edges.find((e) => e.id === opt.edgeId) : undefined;
  if (edge) follow(g, s, edge);
  else s.cursor += 1; // the option stays in this node: carry on after the choice
  return run(g, s);
}

/** Endings the player can still get to: reachable from here and not locked out on the way. */
export function remainingEndings(state: PlayState, reach: Record<Id, Id[]>): Id[] {
  if (!state.nodeId) return [];
  return (reach[state.nodeId] ?? []).filter((id) => !state.locked.includes(id));
}
