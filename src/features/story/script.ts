import { newId } from '@/core/ids';
import type { ChoiceOption, DialogLine, Id, ScriptBlock, StoryGraph } from '@/core/types';
import { addNode, nextFreeRow, removeEdge } from './ops';

/**
 * Edits to a node's script. Block and option ids are the keys a game uses
 * for subtitles, voice-over and translation: once given, an id is never
 * changed, whatever is done to the block, and `extensions` travel with it.
 */

export type BlockType = ScriptBlock['type'];

export const BLOCK_LABEL: Record<BlockType, string> = { line: 'Line', narration: 'Narration', direction: 'Direction', choice: 'Choice', page: 'Page' };

/** Order in which Tab steps through the kinds of an empty block. */
export const TYPE_CYCLE: BlockType[] = ['line', 'narration', 'direction', 'choice'];

export function makeOption(): ChoiceOption {
  return { id: newId('op'), text: '', edgeId: null };
}

export function makeBlock(type: BlockType, speaker?: Pick<DialogLine, 'speakerId' | 'speakerLabel'>): ScriptBlock {
  switch (type) {
    case 'line': {
      const line: DialogLine = { id: newId('ln'), type: 'line', speakerId: speaker?.speakerId ?? null, text: '' };
      if (speaker?.speakerLabel) line.speakerLabel = speaker.speakerLabel;
      return line;
    }
    case 'choice':
      return { id: newId('ch'), type: 'choice', prompt: '', options: [makeOption()] };
    case 'page':
      return { id: newId('ln'), type: 'page', pageId: '' };
    default:
      return { id: newId('ln'), type, text: '' };
  }
}

const textOf = (b: ScriptBlock): string => (b.type === 'choice' ? b.prompt : b.type === 'page' ? '' : b.text);

/** Nothing written in it yet. */
export function isEmptyBlock(b: ScriptBlock): boolean {
  if (b.type === 'page') return !b.pageId;
  if (b.type === 'choice') return !b.prompt.trim() && b.options.every((o) => !o.text.trim() && !o.edgeId);
  return !b.text.trim();
}

/** The same block as another kind. Keeps the id, the text, the condition where it applies, and extensions. */
export function convertBlock(b: ScriptBlock, type: BlockType): ScriptBlock {
  if (b.type === type) return b;
  const keep = b.extensions ? { extensions: b.extensions } : {};
  const condition = (b.type === 'line' || b.type === 'narration') && b.condition ? { condition: b.condition } : {};
  const text = textOf(b);
  switch (type) {
    case 'line':
      return { id: b.id, type, speakerId: null, text, ...condition, ...keep };
    case 'narration':
      return { id: b.id, type, text, ...condition, ...keep };
    case 'direction':
      return { id: b.id, type, text, ...keep };
    case 'choice':
      return { id: b.id, type, prompt: text, options: [makeOption()], ...keep };
    case 'page':
      return { id: b.id, type, pageId: '', ...keep };
  }
}

const speakerKey = (l: Pick<DialogLine, 'speakerId' | 'speakerLabel'>) => `${l.speakerId ?? ''}|${l.speakerLabel ?? ''}`;

/**
 * Who speaks next after the line at `index`: the most recent earlier speaker
 * who is not the current one, as in a two-handed exchange. Nobody if this is
 * the first voice in the script.
 */
export function nextSpeaker(script: ScriptBlock[], index: number): Pick<DialogLine, 'speakerId' | 'speakerLabel'> {
  const cur = script[index];
  if (cur?.type !== 'line') return { speakerId: null };
  const key = speakerKey(cur);
  for (let i = index - 1; i >= 0; i--) {
    const b = script[i];
    if (b.type === 'line' && speakerKey(b) !== key) return b.speakerLabel ? { speakerId: b.speakerId, speakerLabel: b.speakerLabel } : { speakerId: b.speakerId };
  }
  return { speakerId: null };
}

/** Move the block at `from` so that it ends up before what was at `to` (`to` may be script.length). */
export function moveBlock(script: ScriptBlock[], from: number, to: number) {
  if (from < 0 || from >= script.length) return;
  const target = Math.max(0, Math.min(script.length, to));
  if (target === from || target === from + 1) return;
  const [b] = script.splice(from, 1);
  script.splice(target > from ? target - 1 : target, 0, b);
}

/** Remove a block. Edges that existed only for its options go with it. */
export function removeBlock(g: StoryGraph, nodeId: Id, blockId: Id) {
  const node = g.nodes.find((n) => n.id === nodeId);
  const block = node?.script.find((b) => b.id === blockId);
  if (!node || !block) return;
  if (block.type === 'choice') for (const o of block.options) if (o.edgeId) removeEdge(g, o.edgeId);
  node.script = node.script.filter((b) => b.id !== blockId);
}

export function removeOption(g: StoryGraph, nodeId: Id, blockId: Id, optionId: Id) {
  const block = g.nodes.find((n) => n.id === nodeId)?.script.find((b) => b.id === blockId);
  if (block?.type !== 'choice') return;
  const opt = block.options.find((o) => o.id === optionId);
  if (opt?.edgeId) removeEdge(g, opt.edgeId);
  block.options = block.options.filter((o) => o.id !== optionId);
}

/**
 * Point a choice option at a node. `target` is a node id, '' for "stays in
 * this node", or { title } to make a new scene below this node and go there.
 * Each option has its own edge, so two options may lead to the same node
 * with different effects.
 */
export function setOptionTarget(g: StoryGraph, nodeId: Id, blockId: Id, optionId: Id, target: Id | '' | { title: string }): Id | null {
  const node = g.nodes.find((n) => n.id === nodeId);
  const block = node?.script.find((b) => b.id === blockId);
  const opt = block?.type === 'choice' ? block.options.find((o) => o.id === optionId) : undefined;
  if (!node || !opt) return null;
  const edge = opt.edgeId ? g.edges.find((e) => e.id === opt.edgeId) : undefined;
  if (target === '') {
    if (edge) removeEdge(g, edge.id);
    opt.edgeId = null;
    return null;
  }
  let toId: Id;
  if (typeof target === 'string') {
    if (target === nodeId || !g.nodes.some((n) => n.id === target)) return null;
    toId = target;
  } else {
    toId = addNode(g, { kind: 'scene', title: target.title, lanes: node.lanes, row: nextFreeRow(g, node.lanes, Math.round(node.row) + 1) }).id;
  }
  if (edge) edge.to = toId;
  else {
    const id = newId('ed');
    g.edges.push({ id, from: nodeId, to: toId, label: opt.text, condition: null, effects: [], lockOut: [] });
    opt.edgeId = id;
  }
  return toId;
}
