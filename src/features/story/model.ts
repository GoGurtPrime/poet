import type { Condition, Effect, Id, StoryGraph, StoryNode, StoryNodeKind, StoryVariable } from '@/core/types';

/** Namespace for view-only data this feature keeps in `extensions`. */
export const EXT = 'poet.story';

export type Value = boolean | number | string;

export const KIND_LABEL: Record<StoryNodeKind, string> = {
  start: 'Start',
  scene: 'Scene',
  decision: 'Decision',
  event: 'Event',
  ending: 'Ending',
};

export const KINDS: StoryNodeKind[] = ['start', 'scene', 'decision', 'event', 'ending'];

export const COMPARE_OPS = ['==', '!=', '>', '>=', '<', '<='] as const;
export type CompareOp = (typeof COMPARE_OPS)[number];

export const OP_LABEL: Record<CompareOp, string> = { '==': 'is', '!=': 'is not', '>': '>', '>=': '≥', '<': '<', '<=': '≤' };

/** Keep only lanes that exist, in the order of graph.endings. */
export function orderLanes(g: Pick<StoryGraph, 'endings'>, lanes: Id[]): Id[] {
  return g.endings.filter((e) => lanes.includes(e.id)).map((e) => e.id);
}

/** The node a play-through begins at: the topmost node of kind 'start'. */
export function startNode(g: StoryGraph): StoryNode | null {
  let best: StoryNode | null = null;
  for (const n of g.nodes) if (n.kind === 'start' && (!best || n.row < best.row)) best = n;
  return best;
}

export function defaultValue(type: StoryVariable['type']): Value {
  return type === 'flag' ? false : type === 'number' ? 0 : '';
}

/** Bring a value to the type of its variable. */
export function coerce(value: unknown, type: StoryVariable['type']): Value {
  if (type === 'flag') return value === true || value === 'true' || value === 1;
  if (type === 'number') {
    const n = typeof value === 'number' ? value : parseFloat(String(value));
    return Number.isFinite(n) ? n : 0;
  }
  return value == null ? '' : String(value);
}

export type GroupCondition = Extract<Condition, { op: 'all' | 'any' }>;
export type NotCondition = Extract<Condition, { op: 'not' }>;
export type Comparison = Extract<Condition, { variableId: Id }>;

export const isGroup = (c: Condition): c is GroupCondition => c.op === 'all' || c.op === 'any';
export const isNot = (c: Condition): c is NotCondition => c.op === 'not';

function showValue(v: Value): string {
  return typeof v === 'string' ? `"${v}"` : String(v);
}

/** One-line reading of a condition, for labels and summaries. */
export function describeCondition(c: Condition | null | undefined, vars: StoryVariable[]): string {
  if (!c) return '';
  const name = (id: Id) => vars.find((v) => v.id === id)?.name || 'missing variable';
  const go = (x: Condition, nested: boolean): string => {
    if (isGroup(x)) {
      if (!x.of.length) return x.op === 'all' ? 'always' : 'never';
      const s = x.of.map((y) => go(y, true)).join(x.op === 'all' ? ' and ' : ' or ');
      return nested && x.of.length > 1 ? `(${s})` : s;
    }
    if (isNot(x)) return `not ${go(x.of, true)}`;
    if (typeof x.value === 'boolean' && (x.op === '==' || x.op === '!=')) {
      const positive = (x.op === '==') === x.value;
      return positive ? name(x.variableId) : `not ${name(x.variableId)}`;
    }
    const op = x.op === '==' ? '=' : x.op === '!=' ? '≠' : OP_LABEL[x.op];
    return `${name(x.variableId)} ${op} ${showValue(x.value)}`;
  };
  return go(c, false);
}

export function describeEffect(e: Effect, vars: StoryVariable[]): string {
  const name = vars.find((v) => v.id === e.variableId)?.name || 'missing variable';
  if (e.op === 'add') return typeof e.value === 'number' && e.value < 0 ? `${name} − ${-e.value}` : `${name} + ${showValue(e.value)}`;
  return `${name} = ${showValue(e.value)}`;
}

function conditionVars(c: Condition | null | undefined, out: Id[]) {
  if (!c) return;
  if (isGroup(c)) c.of.forEach((x) => conditionVars(x, out));
  else if (isNot(c)) conditionVars(c.of, out);
  else out.push(c.variableId);
}

/** How many conditions and effects mention each variable. */
export function variableUsage(g: StoryGraph): Record<Id, number> {
  const ids: Id[] = [];
  for (const e of g.edges) {
    conditionVars(e.condition, ids);
    for (const f of e.effects ?? []) ids.push(f.variableId);
  }
  for (const n of g.nodes) {
    for (const b of n.script) {
      if (b.type === 'line' || b.type === 'narration') conditionVars(b.condition, ids);
      else if (b.type === 'choice') {
        for (const o of b.options) {
          conditionVars(o.condition, ids);
          for (const f of o.effects ?? []) ids.push(f.variableId);
        }
      }
    }
  }
  const out: Record<Id, number> = {};
  for (const id of ids) out[id] = (out[id] ?? 0) + 1;
  return out;
}

export function nodeTitle(n: Pick<StoryNode, 'title' | 'kind'> | null | undefined): string {
  if (!n) return 'Missing node';
  return n.title.trim() || `Untitled ${KIND_LABEL[n.kind].toLowerCase()}`;
}
