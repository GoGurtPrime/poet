import { closeTab, getProject, updateStory } from '@/core/store';
import type { Id, StoryNodeKind } from '@/core/types';
import { confirm } from '@/ui';
import { nodeTitle } from './model';
import { addEdge, addNode, endingRemovalImpact, nextFreeRow, removeEdge, removeEnding, removeNode } from './ops';
import { focusNode, select, useStoryUi } from './uiState';

/** Things the user does from more than one place. They ask before destroying anything. */

export async function deleteNode(id: Id): Promise<boolean> {
  const g = getProject().story;
  const node = g?.nodes.find((n) => n.id === id);
  if (!g || !node) return false;
  const edges = g.edges.filter((e) => e.from === id || e.to === id).length;
  const lines = node.script.length;
  const parts = [lines ? `its script (${lines} ${lines === 1 ? 'block' : 'blocks'})` : '', edges ? `${edges} ${edges === 1 ? 'connection' : 'connections'}` : ''].filter(Boolean);
  const ok = await confirm({
    title: `Delete "${nodeTitle(node)}"?`,
    message: parts.length ? `This also removes ${parts.join(' and ')}.` : 'The node is empty and not connected.',
    confirmLabel: 'Delete',
    danger: true,
  });
  if (!ok) return false;
  updateStory((d) => removeNode(d, id));
  closeTab(`node:${id}`);
  const ui = useStoryUi.getState();
  if (ui.selection?.id === id) select(null);
  if (ui.connectFrom === id) useStoryUi.setState({ connectFrom: null });
  return true;
}

export async function deleteEdge(id: Id): Promise<boolean> {
  const g = getProject().story;
  const edge = g?.edges.find((e) => e.id === id);
  if (!g || !edge) return false;
  const from = nodeTitle(g.nodes.find((n) => n.id === edge.from));
  const to = nodeTitle(g.nodes.find((n) => n.id === edge.to));
  if (!(await confirm({ title: 'Delete this connection?', message: `From "${from}" to "${to}".`, confirmLabel: 'Delete', danger: true }))) return false;
  updateStory((d) => removeEdge(d, id));
  if (useStoryUi.getState().selection?.id === id) select(null);
  return true;
}

export async function deleteEnding(id: Id): Promise<boolean> {
  const g = getProject().story;
  const ending = g?.endings.find((e) => e.id === id);
  if (!g || !ending || g.endings.length <= 1) return false;
  const { removed, trimmed } = endingRemovalImpact(g, id);
  const ok = await confirm({
    title: `Remove "${ending.name || 'Unnamed ending'}"?`,
    message:
      `Its lane is removed from the map. ` +
      (removed.length ? `${removed.length} ${removed.length === 1 ? 'node that is' : 'nodes that are'} only on this lane will be deleted with ${removed.length === 1 ? 'its' : 'their'} scripts. ` : '') +
      (trimmed ? `${trimmed} shared ${trimmed === 1 ? 'node stays' : 'nodes stay'} on the other lanes.` : ''),
    confirmLabel: 'Remove ending',
    danger: true,
  });
  if (!ok) return false;
  let gone: Id[] = [];
  updateStory((d) => void (gone = removeEnding(d, id)));
  gone.forEach((n) => closeTab(`node:${n}`));
  const ui = useStoryUi.getState();
  useStoryUi.setState({
    traceEndingId: ui.traceEndingId === id ? null : ui.traceEndingId,
    selection: ui.selection && gone.includes(ui.selection.id) ? null : ui.selection,
  });
  return true;
}

/** Add a node below another, on the same lanes, and connect the two. */
export function addNodeAfter(fromId: Id, kind: StoryNodeKind = 'scene', opts: { side?: boolean; title?: string; label?: string } = {}): { nodeId: Id; edgeId: Id | null } | null {
  let out: { nodeId: Id; edgeId: Id | null } | null = null;
  updateStory((g) => {
    const from = g.nodes.find((n) => n.id === fromId);
    if (!from) return;
    const lanes = opts.side ? from.lanes.slice(0, 1) : from.lanes;
    const row = opts.side ? Math.round(from.row) : nextFreeRow(g, lanes, Math.round(from.row) + 1);
    const node = addNode(g, { kind, title: opts.title ?? '', lanes, row, side: opts.side });
    const edge = from.kind === 'ending' ? null : addEdge(g, from.id, node.id, opts.label ?? '');
    out = { nodeId: node.id, edgeId: edge?.id ?? null };
  });
  return out;
}

/** Add a node at a place on the map. */
export function addNodeAt(row: number, lanes: Id[], kind: StoryNodeKind = 'scene', side = false): Id | null {
  let id: Id | null = null;
  updateStory((g) => void (id = addNode(g, { kind, lanes, row, side }).id));
  if (id) focusNode(id);
  return id;
}

export function connect(from: Id, to: Id): Id | null {
  let id: Id | null = null;
  updateStory((g) => void (id = addEdge(g, from, to)?.id ?? null));
  return id;
}
