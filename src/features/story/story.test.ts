import { describe, expect, it } from 'vitest';
import { makeStory } from '@/core/project';
import type { ChoiceBlock, Condition, DialogLine, StoryGraph, StoryNode } from '@/core/types';
import { analyse, traceEnding } from './analysis';
import { applyEffects, choose, evalCondition, remainingEndings, startPlay } from './interpreter';
import { M, computeLayout, edgeGeometry, fitView, laneIndexAt, linkPath, rowAt, rowY } from './layout';
import { describeCondition, variableUsage } from './model';
import { convertBlock, isEmptyBlock, makeBlock, moveBlock, nextSpeaker, removeBlock, removeOption, setOptionTarget } from './script';
import { addEdge, addEnding, addNode, endingRemovalImpact, insertRow, moveEnding, moveNode, removeEdge, removeEnding, removeNode, setNodeKind, slotTaken, tidyRows } from './ops';

/**
 * A small story with three endings A, B, C:
 *
 *   start ──► crossroads ──► a1 ──► endA
 *                 │  └─(locks A)──► bc ──► endB
 *                 │                  └───► endC
 */
function sample() {
  const g = makeStory(3);
  const [A, B, C] = g.endings.map((e) => e.id);
  const start = g.nodes[0];
  const endOf = (id: string) => g.nodes.find((n) => n.endingId === id)!;
  const cross = addNode(g, { kind: 'decision', title: 'Crossroads', lanes: [A, B, C], row: 1 });
  const a1 = addNode(g, { title: 'Alone', lanes: [A], row: 2 });
  const bc = addNode(g, { title: 'Together', lanes: [B, C], row: 2 });
  addEdge(g, start.id, cross.id);
  addEdge(g, cross.id, a1.id);
  const lock = addEdge(g, cross.id, bc.id)!;
  lock.lockOut = [A];
  addEdge(g, a1.id, endOf(A).id);
  addEdge(g, bc.id, endOf(B).id);
  addEdge(g, bc.id, endOf(C).id);
  return { g, A, B, C, start, cross, a1, bc, lock, endA: endOf(A), endB: endOf(B), endC: endOf(C) };
}

describe('analysis', () => {
  it('finds the endings still open at each node', () => {
    const s = sample();
    const a = analyse(s.g);
    expect(a.open[s.start.id]).toEqual([s.A, s.B, s.C]);
    expect(a.open[s.cross.id]).toEqual([s.A, s.B, s.C]);
    expect(a.open[s.a1.id]).toEqual([s.A]);
    expect(a.open[s.bc.id]).toEqual([s.B, s.C]);
    expect(a.lockedIn[s.bc.id]).toEqual([s.A]);
    expect(a.warnings).toEqual([]);
  });

  it('treats a lock-out as closing an ending even when an edge leads there', () => {
    const s = sample();
    addEdge(s.g, s.bc.id, s.endA.id); // a way to A after A was locked out
    const a = analyse(s.g);
    expect(a.reach[s.bc.id]).toEqual([s.A, s.B, s.C]);
    expect(a.open[s.bc.id]).toEqual([s.B, s.C]);
  });

  it('only counts a lock-out that lies on every way in', () => {
    const s = sample();
    addEdge(s.g, s.a1.id, s.bc.id); // a second way into bc that does not lock A
    addEdge(s.g, s.bc.id, s.endA.id);
    expect(analyse(s.g).open[s.bc.id]).toEqual([s.A, s.B, s.C]);
  });

  it('copes with loops', () => {
    const s = sample();
    addEdge(s.g, s.bc.id, s.cross.id);
    const a = analyse(s.g);
    expect(a.open[s.cross.id]).toEqual([s.A, s.B, s.C]);
    expect(a.open[s.bc.id]).toEqual([s.B, s.C]);
  });

  it('reports what is not wired up', () => {
    const g = makeStory(2);
    const kinds = analyse(g).warnings.map((w) => w.kind);
    expect(kinds.filter((k) => k === 'ending-no-path')).toHaveLength(2);
    expect(kinds).toContain('dead-end');
    expect(kinds).not.toContain('unreachable'); // the ending nodes are already reported

    const s = sample();
    const stray = addNode(s.g, { title: 'Stray', lanes: [s.B], row: 4 });
    removeEdge(s.g, s.g.edges.find((e) => e.to === s.endC.id)!.id);
    const choice: ChoiceBlock = { id: 'ch_1', type: 'choice', prompt: '', options: [{ id: 'op_1', text: 'Leave', edgeId: null }] };
    s.cross.script.push(choice);
    const w = analyse(s.g).warnings;
    expect(w.find((x) => x.kind === 'unreachable')?.nodeId).toBe(stray.id);
    expect(w.find((x) => x.kind === 'ending-no-path')?.nodeId).toBe(s.endC.id);
    expect(w.find((x) => x.kind === 'option-no-edge')?.nodeId).toBe(s.cross.id);
    expect(w.some((x) => x.kind === 'lane-claim')).toBe(false); // C is unreachable everywhere: reported once
  });

  it('warns when a node claims a lane it cannot reach', () => {
    const s = sample();
    s.bc.lanes = [s.A, s.B, s.C];
    const w = analyse(s.g).warnings.filter((x) => x.kind === 'lane-claim');
    expect(w).toHaveLength(1);
    expect(w[0].nodeId).toBe(s.bc.id);
  });

  it('warns about a missing start', () => {
    const g = makeStory(1);
    g.nodes[0].kind = 'scene';
    expect(analyse(g).warnings.some((w) => w.kind === 'no-start')).toBe(true);
  });

  it('traces the paths to an ending', () => {
    const s = sample();
    const t = traceEnding(s.g, s.A);
    expect(t.connected).toBe(true);
    expect([...t.nodes].sort()).toEqual([s.start.id, s.cross.id, s.a1.id, s.endA.id].sort());
    expect(t.edges.has(s.lock.id)).toBe(false);
    const tb = traceEnding(s.g, s.B);
    expect(tb.nodes.has(s.bc.id)).toBe(true);
    expect(tb.nodes.has(s.a1.id)).toBe(false);
  });

  it('falls back to the lane when nothing is connected', () => {
    const g = makeStory(2);
    const t = traceEnding(g, g.endings[1].id);
    expect(t.connected).toBe(false);
    expect(t.nodes.size).toBe(2); // the start and that ending's node
  });
});

describe('layout', () => {
  it('puts lanes in columns and rows down the page', () => {
    const g = makeStory(3);
    const l = computeLayout(g);
    expect(l.lanes.map((x) => x.x)).toEqual([M.pad + M.laneW / 2, M.pad + M.laneW * 1.5, M.pad + M.laneW * 2.5]);
    const start = l.nodes[g.nodes[0].id];
    expect(start.shape).toBe('bar');
    expect(start.x).toBe(l.lanes[0].x - M.cardW / 2);
    expect(start.x + start.w).toBe(l.lanes[2].x + M.cardW / 2);
    const end = l.nodes[g.nodes[2].id];
    expect(end.shape).toBe('card');
    expect(end.y + end.h / 2).toBe(rowY(6));
    expect(rowAt(rowY(6) + 20)).toBe(6);
    expect(laneIndexAt(l, l.lanes[1].x)).toBe(1);
    expect(laneIndexAt(l, 99999)).toBe(2);
  });

  it('bundles threads inside a shared node and fans them out below', () => {
    const g = makeStory(3);
    const l = computeLayout(g);
    const start = l.nodes[g.nodes[0].id];
    const xs = g.endings.map((e) => start.threadX[e.id]);
    expect(xs[1] - xs[0]).toBe(M.threadGap);
    expect(xs[1]).toBe(start.x + start.w / 2);
    expect(l.threads).toHaveLength(3);
    // each thread ends on its own lane
    l.threads.forEach((t, i) => expect(t.d.endsWith(`L${l.lanes[i].x} ${rowY(6) - M.cardH / 2}`)).toBe(true));
  });

  it('gives a lane a gutter for side nodes and keeps them clear of other nodes', () => {
    const g = makeStory(2);
    const [A] = g.endings.map((e) => e.id);
    const plain = computeLayout(g);
    const side = addNode(g, { title: 'Detour', lanes: [A], row: 0, side: true });
    const l = computeLayout(g);
    expect(l.lanes[0].width).toBe(M.laneW + M.gutter);
    expect(l.lanes[1].x).toBe(plain.lanes[1].x + M.gutter);
    const pill = l.nodes[side.id];
    const bar = l.nodes[g.nodes[0].id];
    expect(pill.shape).toBe('pill');
    expect(pill.y).toBeGreaterThan(bar.y + bar.h); // stepped down past the start bar
  });

  it('bends early when leaving a bundle and late when joining one', () => {
    const away = linkPath(100, 0, 300, 200, 300);
    expect(away.d.startsWith('M100 0C')).toBe(true);
    const join = linkPath(300, 0, 100, 200, 300);
    expect(join.d.startsWith('M300 0L300')).toBe(true);
    expect(linkPath(50, 0, 50, 80, 50).d).toBe('M50 0L50 80');
  });

  it('draws one stroke per shared lane and marks crossings', () => {
    const s = sample();
    const l = computeLayout(s.g);
    const shared = edgeGeometry(l, { id: 'e' }, l.nodes[s.start.id], l.nodes[s.cross.id]);
    expect(shared.strokes).toHaveLength(3);
    expect(shared.crossing).toBe(false);
    const cross = edgeGeometry(l, { id: 'e' }, l.nodes[s.a1.id], l.nodes[s.endB.id]);
    expect(cross.crossing).toBe(true);
    expect(cross.strokes).toHaveLength(1);
    expect(cross.fromColor).not.toBe(cross.toColor);
    const back = edgeGeometry(l, { id: 'e' }, l.nodes[s.endA.id], l.nodes[s.a1.id]);
    expect(back.arrow.dir).toBe('down');
    const flat = edgeGeometry(l, { id: 'e' }, l.nodes[s.a1.id], l.nodes[s.bc.id]);
    expect(flat.arrow.dir).toBe('right');
  });

  it('stays within bounds for a large story', () => {
    const g = makeStory(8);
    const ids = g.endings.map((e) => e.id);
    for (let i = 0; i < 100; i++) addNode(g, { title: `n${i}`, lanes: [ids[i % 8]], row: 1 + Math.floor(i / 8) });
    const l = computeLayout(g);
    const boxes = Object.values(l.nodes);
    expect(boxes).toHaveLength(109);
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(l.width);
      expect(b.y + b.h).toBeLessThanOrEqual(l.height);
    }
    // no two main nodes overlap
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
    const v = fitView(l, 360, 600);
    expect(v.zoom).toBeGreaterThanOrEqual(0.15);
  });
});

describe('ops', () => {
  it('makes room instead of stacking nodes in one slot', () => {
    const g = makeStory(2);
    const [A, B] = g.endings.map((e) => e.id);
    const a = addNode(g, { lanes: [A], row: 2 });
    const b = addNode(g, { lanes: [B], row: 2 }); // other lane: no clash
    expect([a.row, b.row]).toEqual([2, 2]);
    const c = addNode(g, { lanes: [A, B], row: 2 }); // spans both: they move down
    expect(c.row).toBe(2);
    expect(g.nodes.find((n) => n.id === a.id)!.row).toBe(3);
    expect(g.nodes.find((n) => n.endingId === A)!.row).toBe(7);
    expect(slotTaken(g, 2, [A], c.id)).toBe(false);
    const side = addNode(g, { lanes: [A], row: 2, side: true });
    expect(side.row).toBe(2); // side nodes do not take a slot
  });

  it('moves a node between rows and lanes', () => {
    const g = makeStory(3);
    const [A, B, C] = g.endings.map((e) => e.id);
    const n = addNode(g, { lanes: [A, B], row: 1 });
    moveNode(g, n.id, 3, 1);
    expect(n.row).toBe(3);
    expect(n.lanes).toEqual([B, C]);
    moveNode(g, n.id, 3, 5); // clamped at the last lane
    expect(n.lanes).toEqual([B, C]);
    const end = g.nodes.find((x) => x.endingId === A)!;
    moveNode(g, end.id, 8, 2); // an ending node stays on its lane
    expect(end.lanes).toEqual([A]);
    expect(end.row).toBe(8);
  });

  it('removes a node with its edges and frees the options that used them', () => {
    const s = sample();
    const edge = s.g.edges.find((e) => e.from === s.cross.id && e.to === s.a1.id)!;
    s.cross.script.push({ id: 'ch_1', type: 'choice', prompt: '', options: [{ id: 'op_1', text: 'Go alone', edgeId: edge.id }] });
    removeNode(s.g, s.a1.id);
    expect(s.g.edges.some((e) => e.from === s.a1.id || e.to === s.a1.id)).toBe(false);
    expect((s.cross.script[0] as ChoiceBlock).options[0].edgeId).toBeNull();
    expect((s.cross.script[0] as ChoiceBlock).options[0].id).toBe('op_1');
  });

  it('does not duplicate edges or connect a node to itself', () => {
    const s = sample();
    const n = s.g.edges.length;
    expect(addEdge(s.g, s.start.id, s.cross.id)!.id).toBe(s.g.edges[0].id);
    expect(addEdge(s.g, s.start.id, s.start.id)).toBeNull();
    expect(s.g.edges).toHaveLength(n);
  });

  it('adds an ending with its lane and node, keeping shared moments shared', () => {
    const s = sample();
    const e = addEnding(s.g);
    expect(s.g.endings).toHaveLength(4);
    expect(new Set(s.g.endings.map((x) => x.color)).size).toBe(4);
    expect(s.start.lanes).toContain(e.id);
    expect(s.cross.lanes).toContain(e.id);
    expect(s.bc.lanes).not.toContain(e.id);
    const node = s.g.nodes.find((n) => n.endingId === e.id)!;
    expect(node.row).toBe(s.endA.row);
  });

  it('removes an ending: its own nodes go, shared nodes leave the lane', () => {
    const s = sample();
    const impact = endingRemovalImpact(s.g, s.A);
    expect(impact.removed.map((n) => n.id).sort()).toEqual([s.a1.id, s.endA.id].sort());
    expect(impact.trimmed).toBe(2);
    removeEnding(s.g, s.A);
    expect(s.g.endings.map((e) => e.id)).toEqual([s.B, s.C]);
    expect(s.g.nodes.some((n) => n.lanes.includes(s.A))).toBe(false);
    expect(s.lock.lockOut).toEqual([]);
    expect(s.g.edges.every((e) => s.g.nodes.some((n) => n.id === e.from) && s.g.nodes.some((n) => n.id === e.to))).toBe(true);
    removeEnding(s.g, s.B);
    removeEnding(s.g, s.C); // the last ending cannot be removed
    expect(s.g.endings).toHaveLength(1);
  });

  it('reorders endings and keeps node lanes in lane order', () => {
    const s = sample();
    moveEnding(s.g, s.C, -1);
    expect(s.g.endings.map((e) => e.id)).toEqual([s.A, s.C, s.B]);
    expect(s.bc.lanes).toEqual([s.C, s.B]);
  });

  it('turns a node into an ending on one lane and back', () => {
    const s = sample();
    setNodeKind(s.g, s.bc.id, 'ending');
    expect(s.bc.lanes).toEqual([s.B]);
    expect(s.bc.endingId).toBe(s.B);
    setNodeKind(s.g, s.bc.id, 'scene');
    expect(s.bc.endingId).toBeUndefined();
  });

  it('tidies rows', () => {
    const g = makeStory(2);
    const [A] = g.endings.map((e) => e.id);
    const a = addNode(g, { lanes: [A], row: 3 });
    a.row = 2.6;
    insertRow(g, 1);
    tidyRows(g);
    expect(g.nodes[0].row).toBe(0);
    expect(a.row).toBe(1);
    expect(g.nodes.find((n) => n.endingId === A)!.row).toBe(2);
    // two nodes forced into one slot are separated
    const b = addNode(g, { lanes: [A], row: 5 });
    b.row = 1;
    tidyRows(g);
    expect(new Set([a.row, b.row]).size).toBe(2);
  });
});

describe('conditions', () => {
  const vars = { v_flag: true, v_num: 3, v_text: 'north' };
  it('evaluates comparisons, groups and negation', () => {
    expect(evalCondition(null, vars)).toBe(true);
    expect(evalCondition({ op: '==', variableId: 'v_flag', value: true }, vars)).toBe(true);
    expect(evalCondition({ op: '>=', variableId: 'v_num', value: 3 }, vars)).toBe(true);
    expect(evalCondition({ op: '<', variableId: 'v_num', value: 3 }, vars)).toBe(false);
    expect(evalCondition({ op: '!=', variableId: 'v_text', value: 'south' }, vars)).toBe(true);
    expect(evalCondition({ op: '==', variableId: 'gone', value: true }, vars)).toBe(false);
    const both: Condition = { op: 'all', of: [{ op: '==', variableId: 'v_flag', value: true }, { op: '>', variableId: 'v_num', value: 5 }] };
    expect(evalCondition(both, vars)).toBe(false);
    expect(evalCondition({ op: 'any', of: both.of }, vars)).toBe(true);
    expect(evalCondition({ op: 'not', of: both }, vars)).toBe(true);
    expect(evalCondition({ op: 'all', of: [] }, vars)).toBe(true);
    expect(evalCondition({ op: 'any', of: [] }, vars)).toBe(false);
  });

  it('applies effects without changing the input', () => {
    const out = applyEffects(
      [
        { variableId: 'v_num', op: 'add', value: 2 },
        { variableId: 'v_flag', op: 'set', value: false },
        { variableId: 'v_text', op: 'set', value: 'south' },
        { variableId: 'gone', op: 'set', value: 1 },
      ],
      vars,
    );
    expect(out).toEqual({ v_flag: false, v_num: 5, v_text: 'south' });
    expect(vars.v_num).toBe(3);
  });

  it('describes conditions in words and counts variable use', () => {
    const g = makeStory(1);
    g.variables.push({ id: 'v1', name: 'trust', type: 'number', initial: 0, description: '' }, { id: 'v2', name: 'met_guard', type: 'flag', initial: false, description: '' });
    const c: Condition = { op: 'all', of: [{ op: '>=', variableId: 'v1', value: 3 }, { op: 'not', of: { op: '==', variableId: 'v2', value: true } }] };
    expect(describeCondition(c, g.variables)).toBe('trust ≥ 3 and not met_guard');
    expect(describeCondition({ op: '==', variableId: 'v2', value: false }, g.variables)).toBe('not met_guard');
    const edge = addEdge(g, g.nodes[0].id, g.nodes[1].id)!;
    edge.condition = c;
    edge.effects = [{ variableId: 'v1', op: 'add', value: 1 }];
    expect(variableUsage(g)).toEqual({ v1: 2, v2: 1 });
  });
});

describe('play through', () => {
  const line = (id: string, text: string, extra: Partial<DialogLine> = {}): DialogLine => ({ id, type: 'line', speakerId: null, text, ...extra });

  function playable() {
    const s = sample();
    s.g.variables.push({ id: 'v_trust', name: 'trust', type: 'number', initial: 0, description: '' });
    s.start.script.push(line('ln_1', 'Hello.'), { id: 'ln_2', type: 'narration', text: 'Rain.' }, line('ln_3', 'Only if trusted.', { condition: { op: '>', variableId: 'v_trust', value: 0 } }));
    const toA = s.g.edges.find((e) => e.to === s.a1.id)!;
    s.cross.script.push({
      id: 'ch_1',
      type: 'choice',
      prompt: 'Which way?',
      options: [
        { id: 'op_a', text: 'Alone', edgeId: toA.id },
        { id: 'op_b', text: 'Together', edgeId: s.lock.id, effects: [{ variableId: 'v_trust', op: 'add', value: 2 }] },
        { id: 'op_c', text: 'Secret', edgeId: null, condition: { op: '>', variableId: 'v_trust', value: 10 } },
      ],
    });
    return s;
  }

  it('reads lines, follows single edges and stops at a choice', () => {
    const s = playable();
    const p = startPlay(s.g);
    expect(p.status).toBe('choice');
    expect(p.nodeId).toBe(s.cross.id);
    expect(p.prompt).toBe('Which way?');
    expect(p.log.filter((e) => e.kind === 'line')).toHaveLength(1); // the conditional line is skipped
    expect(p.log.filter((e) => e.kind === 'node')).toHaveLength(2);
    expect(p.options.map((o) => o.available)).toEqual([true, true, false]);
    expect(p.options[2].requires).toBe('trust > 10');
  });

  it('applies effects and lock-outs, then lists plain edges as options', () => {
    const s = playable();
    const reach = analyse(s.g).reach;
    const p0 = startPlay(s.g);
    expect(remainingEndings(p0, reach)).toEqual([s.A, s.B, s.C]);
    const p1 = choose(s.g, p0, 'opt:op_b');
    expect(p0.vars.v_trust).toBe(0); // earlier state untouched
    expect(p1.vars.v_trust).toBe(2);
    expect(p1.locked).toEqual([s.A]);
    expect(p1.nodeId).toBe(s.bc.id);
    expect(p1.status).toBe('choice');
    expect(p1.options.map((o) => o.text)).toEqual([s.endB.title, s.endC.title]);
    expect(remainingEndings(p1, reach)).toEqual([s.B, s.C]);
    const p2 = choose(s.g, p1, p1.options[1].key);
    expect(p2.status).toBe('ended');
    expect(p2.endingId).toBe(s.C);
  });

  it('refuses an unavailable option and reaches an ending through single edges', () => {
    const s = playable();
    const p0 = startPlay(s.g);
    expect(choose(s.g, p0, 'opt:op_c')).toBe(p0);
    const p1 = choose(s.g, p0, 'opt:op_a');
    expect(p1.status).toBe('ended');
    expect(p1.endingId).toBe(s.A);
  });

  it('carries on inside the node when an option has no edge', () => {
    const g = makeStory(1);
    const start = g.nodes[0];
    start.script.push({ id: 'ch_1', type: 'choice', prompt: '', options: [{ id: 'op_1', text: 'Wait', edgeId: null }] }, line('ln_after', 'Later.'));
    addEdge(g, start.id, g.nodes[1].id);
    const p = choose(g, startPlay(g), 'opt:op_1');
    expect(p.log.some((e) => e.kind === 'line' && e.id === 'ln_after')).toBe(true);
    expect(p.status).toBe('ended');
  });

  it('prefers the only edge whose condition is met, and says when none is', () => {
    const g = makeStory(2);
    g.variables.push({ id: 'v', name: 'key', type: 'flag', initial: false, description: '' });
    const [start, endA, endB] = g.nodes as StoryNode[];
    const a = addEdge(g, start.id, endA.id)!;
    a.condition = { op: '==', variableId: 'v', value: true };
    const b = addEdge(g, start.id, endB.id)!;
    b.condition = { op: '==', variableId: 'v', value: false };
    expect(startPlay(g).endingId).toBe(g.endings[1].id);
    b.condition = { op: '==', variableId: 'v', value: true };
    const stuck = startPlay(g);
    expect(stuck.status).toBe('stuck');
    expect(stuck.note).toMatch(/condition/);
  });

  it('stops at dead ends and endless loops', () => {
    const g: StoryGraph = makeStory(1);
    expect(startPlay(g).status).toBe('stuck');
    const mid = addNode(g, { lanes: [g.endings[0].id], row: 1 });
    addEdge(g, g.nodes[0].id, mid.id);
    addEdge(g, mid.id, g.nodes[0].id);
    const p = startPlay(g);
    expect(p.status).toBe('stuck');
    expect(p.note).toMatch(/loops/);
  });

  it('can begin at any node', () => {
    const s = playable();
    const p = startPlay(s.g, s.a1.id);
    expect(p.status).toBe('ended');
    expect(p.endingId).toBe(s.A);
  });
});

describe('script', () => {
  const line = (id: string, speakerId: string | null, text = 'x'): DialogLine => ({ id, type: 'line', speakerId, text });

  it('alternates to the previous other speaker', () => {
    const script = [line('1', 'ann'), line('2', 'bob'), line('3', 'ann'), line('4', 'ann')];
    expect(nextSpeaker(script, 3)).toEqual({ speakerId: 'bob' });
    expect(nextSpeaker(script, 1)).toEqual({ speakerId: 'ann' });
    expect(nextSpeaker(script, 0)).toEqual({ speakerId: null });
    const labelled = [{ ...line('1', null), speakerLabel: 'Guard' }, line('2', 'ann')];
    expect(nextSpeaker(labelled, 1)).toEqual({ speakerId: null, speakerLabel: 'Guard' });
  });

  it('never changes an id when a block changes kind', () => {
    const b: DialogLine = { ...line('ln_keep', 'ann', 'Hello'), condition: { op: '==', variableId: 'v', value: true }, extensions: { 'studio.vo': { file: 'a.wav' } } };
    const n = convertBlock(b, 'narration');
    expect(n).toMatchObject({ id: 'ln_keep', type: 'narration', text: 'Hello', extensions: { 'studio.vo': { file: 'a.wav' } } });
    expect('condition' in n && n.condition).toBeTruthy();
    const d = convertBlock(n, 'direction');
    expect(d.id).toBe('ln_keep');
    expect('condition' in d).toBe(false);
    const c = convertBlock(d, 'choice');
    expect(c).toMatchObject({ id: 'ln_keep', type: 'choice', prompt: 'Hello' });
    expect(convertBlock(c, 'line')).toMatchObject({ id: 'ln_keep', type: 'line', text: 'Hello', speakerId: null });
    expect(convertBlock(b, 'line')).toBe(b);
  });

  it('knows an empty block and makes blocks with fresh ids', () => {
    expect(isEmptyBlock(makeBlock('line'))).toBe(true);
    expect(isEmptyBlock(makeBlock('choice'))).toBe(true);
    expect(isEmptyBlock(line('1', 'ann', ' hi '))).toBe(false);
    expect(makeBlock('line').id).not.toBe(makeBlock('line').id);
    expect(makeBlock('choice').id.startsWith('ch_')).toBe(true);
    expect(makeBlock('line', { speakerId: 'ann' })).toMatchObject({ speakerId: 'ann' });
  });

  it('moves blocks without touching them', () => {
    const script = [line('a', null), line('b', null), line('c', null)];
    const b = script[1];
    moveBlock(script, 1, 0);
    expect(script.map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(script[0]).toBe(b);
    moveBlock(script, 0, 3);
    expect(script.map((x) => x.id)).toEqual(['a', 'c', 'b']);
    moveBlock(script, 1, 2); // onto itself: nothing
    expect(script.map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('wires choice options to nodes and unwires them', () => {
    const g = makeStory(2);
    const start = g.nodes[0];
    const target = g.nodes[1];
    start.script.push({ id: 'ch_1', type: 'choice', prompt: '', options: [{ id: 'op_1', text: 'Go', edgeId: null }, { id: 'op_2', text: 'Stay', edgeId: null }] });
    const opt = () => (start.script[0] as ChoiceBlock).options;

    expect(setOptionTarget(g, start.id, 'ch_1', 'op_1', target.id)).toBe(target.id);
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0]).toMatchObject({ from: start.id, to: target.id, label: 'Go' });
    expect(opt()[0].edgeId).toBe(g.edges[0].id);

    const made = setOptionTarget(g, start.id, 'ch_1', 'op_2', { title: 'Cellar' })!;
    const cellar = g.nodes.find((n) => n.id === made)!;
    expect(cellar).toMatchObject({ title: 'Cellar', lanes: start.lanes, row: 1 });
    expect(g.edges).toHaveLength(2);

    const edgeId = opt()[0].edgeId;
    setOptionTarget(g, start.id, 'ch_1', 'op_1', made); // repoint: same edge
    expect(opt()[0].edgeId).toBe(edgeId);
    expect(g.edges.find((e) => e.id === edgeId)!.to).toBe(made);

    setOptionTarget(g, start.id, 'ch_1', 'op_1', '');
    expect(opt()[0].edgeId).toBeNull();
    expect(g.edges).toHaveLength(1);
    expect(setOptionTarget(g, start.id, 'ch_1', 'op_1', start.id)).toBeNull(); // not to itself

    removeOption(g, start.id, 'ch_1', 'op_2');
    expect(g.edges).toHaveLength(0);
    expect(opt().map((o) => o.id)).toEqual(['op_1']);

    setOptionTarget(g, start.id, 'ch_1', 'op_1', target.id);
    removeBlock(g, start.id, 'ch_1');
    expect(start.script).toHaveLength(0);
    expect(g.edges).toHaveLength(0);
  });
});
