import { describe, expect, it } from 'vitest';
import type { Condition, Id, StoryGraph } from '@/core/types';
import { analyse, traceEnding } from '@/features/story/analysis';
import { choose, startPlay, type PlayState } from '@/features/story/interpreter';
import { M, computeLayout } from '@/features/story/layout';
import { isGroup, isNot } from '@/features/story/model';
import { end, nd, va } from './kit';
import { buildStory } from './story';
import { BEATS, ENDINGS, ENTITIES, VARIABLES } from './world';

const g: StoryGraph = buildStory();
const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
const edgeById = new Map(g.edges.map((e) => [e.id, e]));

function conditionVars(c: Condition | null | undefined, out: Id[] = []): Id[] {
  if (!c) return out;
  if (isGroup(c)) c.of.forEach((x) => conditionVars(x, out));
  else if (isNot(c)) conditionVars(c.of, out);
  else out.push(c.variableId);
  return out;
}

/** Play from the start, picking the option whose text contains each entry in turn. */
function play(picks: string[]): PlayState {
  let s = startPlay(g);
  for (const pick of picks) {
    expect(s.status, `waiting for a choice before "${pick}" (${s.note})`).toBe('choice');
    const option = s.options.find((o) => o.text.includes(pick));
    expect(option, `no option "${pick}" at ${s.nodeId}: ${s.options.map((o) => o.text).join(' | ')}`).toBeDefined();
    expect(option!.available, `option "${pick}" is closed at ${s.nodeId} (${option!.requires})`).toBe(true);
    s = choose(g, s, option!.key);
  }
  return s;
}

describe('demo story: structure', () => {
  it('returns the endings and variables of the world file', () => {
    expect(g.endings).toBe(ENDINGS);
    expect(g.variables).toBe(VARIABLES);
  });

  it('defines every beat', () => {
    for (const key of Object.values(BEATS)) expect(nodeById.has(nd(key)), key).toBe(true);
  });

  it('has one start and one ending node per ending', () => {
    expect(g.nodes.filter((n) => n.kind === 'start')).toHaveLength(1);
    for (const e of ENDINGS) {
      const nodes = g.nodes.filter((n) => n.kind === 'ending' && n.endingId === e.id);
      expect(nodes, e.name).toHaveLength(1);
      expect(nodes[0].lanes).toEqual([e.id]);
    }
    expect(g.nodes.filter((n) => n.kind === 'ending')).toHaveLength(ENDINGS.length);
  });

  it('is the size it was asked to be', () => {
    const blocks = g.nodes.reduce((n, x) => n + x.script.length, 0);
    expect(g.nodes.length).toBeGreaterThanOrEqual(30);
    expect(g.nodes.length).toBeLessThanOrEqual(36);
    expect(blocks).toBeGreaterThanOrEqual(150);
    for (const n of g.nodes) {
      expect(n.title.trim(), n.id).not.toBe('');
      expect(n.summary.trim(), n.id).not.toBe('');
      expect(n.script.length, n.id).toBeGreaterThanOrEqual(3);
    }
    expect(g.nodes.filter((n) => n.side).length).toBeGreaterThanOrEqual(5);
    expect(g.edges.filter((e) => e.lockOut.length).length).toBeGreaterThanOrEqual(4);
    expect(g.nodes.flatMap((n) => n.script).filter((b) => b.type === 'page').length).toBeLessThanOrEqual(2);
  });

  it('uses unique ids', () => {
    const ids: Id[] = [...g.nodes.map((n) => n.id), ...g.edges.map((e) => e.id)];
    for (const n of g.nodes) {
      for (const b of n.script) {
        ids.push(b.id);
        if (b.type === 'choice') for (const o of b.options) ids.push(o.id);
      }
    }
    const seen = new Set<Id>();
    const dup = ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
    expect(dup).toEqual([]);
  });

  it('wires every edge and every option', () => {
    for (const e of g.edges) {
      expect(nodeById.has(e.from), `${e.id} from`).toBe(true);
      expect(nodeById.has(e.to), `${e.id} to`).toBe(true);
      expect(nodeById.get(e.to)!.row, `${e.id} runs down the page`).toBeGreaterThanOrEqual(nodeById.get(e.from)!.row);
    }
    for (const n of g.nodes) {
      const bound = new Set<Id>();
      for (const b of n.script) {
        if (b.type !== 'choice') continue;
        expect(b.options.length, b.id).toBeGreaterThanOrEqual(2);
        for (const o of b.options) {
          expect(o.edgeId, o.id).not.toBeNull();
          const edge = edgeById.get(o.edgeId!);
          expect(edge, `${o.id} -> ${o.edgeId}`).toBeDefined();
          expect(edge!.from, `${o.id} leaves its own node`).toBe(n.id);
          bound.add(edge!.id);
        }
      }
      // A node that asks for a choice has no way out that the choice does not offer.
      const out = g.edges.filter((e) => e.from === n.id);
      if (bound.size) for (const e of out) expect(bound.has(e.id), `${e.id} is offered by a choice`).toBe(true);
      else if (n.kind !== 'ending') expect(out, `${n.id} has one plain way out`).toHaveLength(1);
      else expect(out).toHaveLength(0);
    }
  });

  it('refers only to entities and variables that exist', () => {
    const entities = new Set(ENTITIES.map((e) => e.id));
    const locations = new Set(ENTITIES.filter((e) => e.kind === 'location').map((e) => e.id));
    const characters = new Set(ENTITIES.filter((e) => e.kind === 'character').map((e) => e.id));
    const variables = new Set(VARIABLES.map((v) => v.id));
    const used: Id[] = [];
    for (const n of g.nodes) {
      if (n.locationId) expect(locations.has(n.locationId), `${n.id} location`).toBe(true);
      for (const id of n.entityIds) expect(entities.has(id), `${n.id} entity ${id}`).toBe(true);
      expect(new Set(n.entityIds).size, `${n.id} lists an entity twice`).toBe(n.entityIds.length);
      for (const b of n.script) {
        if (b.type === 'line') {
          if (b.speakerId) expect(characters.has(b.speakerId), `${b.id} speaker`).toBe(true);
          else expect(b.speakerLabel, `${b.id} needs a label`).toBeTruthy();
          // The Wayfarer is never voiced.
          expect(b.speakerId).not.toBe('en_wayfarer');
          conditionVars(b.condition, used);
        } else if (b.type === 'narration') conditionVars(b.condition, used);
        else if (b.type === 'choice') {
          for (const o of b.options) {
            conditionVars(o.condition, used);
            for (const f of o.effects ?? []) used.push(f.variableId);
          }
        }
      }
    }
    for (const e of g.edges) {
      conditionVars(e.condition, used);
      for (const f of e.effects) used.push(f.variableId);
    }
    for (const id of used) expect(variables.has(id), id).toBe(true);
    // Every variable is both changed somewhere and read somewhere.
    for (const v of VARIABLES) expect(used.filter((id) => id === v.id).length, v.name).toBeGreaterThanOrEqual(2);
  });

  it('only uses lanes that exist, and lays out without collisions', () => {
    const lanes = new Set(ENDINGS.map((e) => e.id));
    const slots = new Set<string>();
    for (const n of g.nodes) {
      expect(n.lanes.length, n.id).toBeGreaterThan(0);
      for (const l of n.lanes) expect(lanes.has(l), `${n.id} lane ${l}`).toBe(true);
      // Lanes of a bar are neighbours, so the bar covers no lane it is not on.
      const idx = n.lanes.map((l) => ENDINGS.findIndex((e) => e.id === l)).sort((a, b) => a - b);
      expect(idx[idx.length - 1] - idx[0], `${n.id} lanes are adjacent`).toBe(idx.length - 1);
      if (n.side) continue;
      for (const l of n.lanes) {
        const slot = `${l}@${n.row}`;
        expect(slots.has(slot), `two nodes at ${slot}`).toBe(false);
        slots.add(slot);
      }
    }
    // Rows start at 0 and none is skipped.
    const rows = [...new Set(g.nodes.map((n) => n.row))].sort((a, b) => a - b);
    expect(rows).toEqual(rows.map((_, i) => i));

    // No two boxes overlap on the drawn map, and no side node was pushed off its row.
    const layout = computeLayout(g);
    const boxes = Object.values(layout.nodes);
    for (let i = 0; i < boxes.length; i++) {
      for (let k = i + 1; k < boxes.length; k++) {
        const a = boxes[i];
        const b = boxes[k];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
    }
    for (const n of g.nodes.filter((x) => x.side)) {
      const box = layout.nodes[n.id];
      expect(box.y + box.h / 2, `${n.id} sits on its row`).toBeCloseTo(M.top + M.cardH / 2 + n.row * M.rowH, 5);
    }
  });
});

describe('demo story: analysis', () => {
  const a = analyse(g);

  it('raises no warnings', () => {
    expect(a.warnings.map((w) => w.message)).toEqual([]);
  });

  it('can reach every ending from the start', () => {
    expect(a.startId).toBe(nd(BEATS.arrival));
    expect(a.reach[a.startId!]).toEqual(ENDINGS.map((e) => e.id));
    for (const e of ENDINGS) expect(traceEnding(g, e.id).connected, e.name).toBe(true);
  });

  it('closes lanes where the story says it does', () => {
    expect(a.lockedIn[nd('varr_stores')]).toEqual([end('tide')]);
    expect(a.open[nd('varr_stores')]).not.toContain(end('tide'));
    expect(a.open[nd(BEATS.nightOfLanterns)]).toEqual(ENDINGS.map((e) => e.id));
    const locks = g.edges.filter((e) => e.lockOut.length).map((e) => [e.id, ...e.lockOut]);
    expect(locks).toEqual([
      ['ed_oath_swear', end('tide')],
      ['ed_ilse_exposed', end('tide')],
      ['ed_chapel_stay', end('silence')],
      ['ed_voice_stay', end('silence')],
      ['ed_turn_break', end('reeve')],
    ]);
  });
});

describe('demo story: play-throughs', () => {
  it('reaches The Bell Silenced with the Concord', () => {
    const s = play(['Take the rope', "apprentice's oil", 'hear the Magister', "You'll have the clapper", 'fair price', 'with the Magister', 'Keep to the marks', 'Take the Clapper', 'Unmake the bell']);
    expect(s.status).toBe('ended');
    expect(s.nodeId).toBe(nd(BEATS.endSilence));
    expect(s.endingId).toBe(end('silence'));
  });

  it("reaches The Reeve's Peace by swearing and keeping the oath", () => {
    const s = play(['Old Tongue', 'Drink alone', 'Swear', 'heard enough scholars', 'has to hold it', 'Reeve can see you', 'Keep to the marks', 'Take the Clapper', 'Stand aside']);
    expect(s.status).toBe('ended');
    expect(s.nodeId).toBe(nd(BEATS.endReeve));
    expect(s.locked).toEqual([end('tide')]);
  });

  it('reaches The Tide Returns through the chapel', () => {
    const s = play(['Take the rope', 'Drink alone', 'Neither', 'into the water', 'Stay to the end', 'with the Choir', 'Keep to the marks', 'Take the Clapper', 'Strike the ninth tide']);
    expect(s.status).toBe('ended');
    expect(s.nodeId).toBe(nd(BEATS.endTide));
    expect(s.locked).toEqual([end('silence')]);
  });

  it('reaches Warden of the Fen with the Wardens', () => {
    const s = play(['Take the rope', 'lantern at the hearth', 'Neither', 'Follow the lantern', "I'll carry it", 'Hold the light steady', 'With the Elder', 'Keep to the marks', 'Leave it in his hands', 'Take the lantern']);
    expect(s.status).toBe('ended');
    expect(s.nodeId).toBe(nd(BEATS.endWarden));
    expect(s.vars[va('fen_trust')]).toBe(5);
  });

  it('crosses from the Reeve to the Wardens by the ledger and the broken oath', () => {
    const before = play(['Take the rope', 'Drink alone', 'Swear', 'Read the page', 'Cut the page out', 'posts along the bank', "Cut tonight's notch", 'Hold the light steady', 'With the Elder', 'Tell the Captain', 'Break the oath', 'Leave it in his hands']);
    expect(before.nodeId).toBe(nd(BEATS.theThroat));
    expect(before.options.filter((o) => o.available).map((o) => o.toNodeId)).toEqual([nd(BEATS.endWarden)]);
    expect(before.locked).toEqual([end('tide'), end('reeve')]);
    const s = choose(g, before, before.options.find((o) => o.available)!.key);
    expect(s.endingId).toBe(end('warden'));
  });

  it('crosses from the Concord to the Choir by sparing Ilse', () => {
    const s = play(['Take the rope', 'Drink alone', 'hear the Magister', 'Go after the apprentice', 'where the pages go', 'east sill', 'Kneel beside her', 'with the Choir', 'Keep to the marks', 'Take the Clapper', 'Strike the ninth tide']);
    expect(s.endingId).toBe(end('tide'));
    expect(s.vars[va('spared_ilse')]).toBe(true);
    expect(s.log.some((x) => x.kind === 'narration' && x.text.startsWith('Ilse is waist-deep'))).toBe(true);
  });

  it('shows conditional lines only to those who earned them', () => {
    const sworn = play(['Take the rope', 'Drink alone', 'Swear', 'Go up to the Spire']);
    expect(sworn.log.some((x) => x.kind === 'narration' && x.text.startsWith('Captain Varr waits'))).toBe(true);
    const free = play(['Take the rope', 'Drink alone', 'hear the Magister']);
    expect(free.log.some((x) => x.kind === 'narration' && x.text.startsWith('Captain Varr waits'))).toBe(false);
    expect(free.options.find((o) => o.text.includes('Reeve has his answer'))!.available).toBe(false);
  });

  it('never strands the player, and never arrives at an ending it has locked out', () => {
    const seen = new Set<string>();
    const endings = new Set<Id>();
    let ends = 0;
    const walk = (s: PlayState) => {
      if (s.status === 'ended') {
        ends++;
        endings.add(s.endingId!);
        expect(s.locked, `arrived at ${s.endingId} after locking it out`).not.toContain(s.endingId);
        return;
      }
      expect(s.status, `${s.nodeId}: ${s.note}`).toBe('choice');
      const open = s.options.filter((o) => o.available);
      expect(open.length, `no open option at ${s.nodeId}`).toBeGreaterThan(0);
      // Where the story goes from here depends only on the node, the variables and the locks.
      const key = `${s.nodeId}|${JSON.stringify(s.vars)}|${[...s.locked].sort().join(',')}`;
      if (seen.has(key)) return;
      seen.add(key);
      for (const o of open) walk(choose(g, { ...s, log: [] }, o.key));
    };
    walk(startPlay(g));
    expect(ends).toBeGreaterThan(0);
    expect([...endings].sort()).toEqual(ENDINGS.map((e) => e.id).sort());
  });
});
