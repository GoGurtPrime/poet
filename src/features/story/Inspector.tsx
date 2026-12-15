import { openTab, updateStory, useProject } from '@/core/store';
import type { Id, StoryEdge, StoryNode, StoryNodeKind } from '@/core/types';
import { Button, Checkbox, Field, Icon, IconButton, Select, TextArea, TextInput, cx } from '@/ui';
import type { Analysis } from './analysis';
import { addNodeAfter, deleteEdge, deleteNode } from './actions';
import { ConditionEditor, EffectsEditor } from './ConditionEditor';
import { KINDS, KIND_LABEL, nodeTitle } from './model';
import { insertRow, setNodeEnding, setNodeKind, setNodeLanes } from './ops';
import { EndingToggle, KindGlyph, LaneDots, SectionLabel } from './parts';
import { focusNode, select, setConnectFrom, useStory, type Selection } from './uiState';

/**
 * Editor for the selected node or edge. Sits beside the map on desktop and
 * in a bottom sheet on a phone; the content is the same.
 */

const editNode = (id: Id, fn: (n: StoryNode) => void) =>
  updateStory((g) => {
    const n = g.nodes.find((x) => x.id === id);
    if (n) fn(n);
  });

const editEdge = (id: Id, fn: (e: StoryEdge) => void) =>
  updateStory((g) => {
    const e = g.edges.find((x) => x.id === id);
    if (e) fn(e);
  });

function NodeLink({ node, onClick }: { node: StoryNode | undefined; onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex max-w-full items-center gap-1 rounded-sm px-1 py-0.5 text-left text-[0.8125rem] text-ink hover:bg-paper-3 coarse:py-1.5">
      {node && <KindGlyph kind={node.kind} size="0.9rem" className="shrink-0 text-ink-3" />}
      <span className="truncate">{nodeTitle(node)}</span>
    </button>
  );
}

function NodeInspector({ node, analysis, onPlayFrom }: { node: StoryNode; analysis: Analysis | null; onPlayFrom?(id: Id): void }) {
  const g = useStory()!;
  const entities = useProject((s) => s.entities);
  const all = Object.values(entities).sort((a, b) => a.name.localeCompare(b.name));
  const locations = all.filter((e) => e.kind === 'location');
  const linkable = all.filter((e) => !node.entityIds.includes(e.id) && e.id !== node.locationId);
  const outgoing = g.edges.filter((e) => e.from === node.id);
  const incoming = g.edges.filter((e) => e.to === node.id);
  const isEnding = node.kind === 'ending';
  const allOn = g.endings.every((e) => node.lanes.includes(e.id));
  const open = analysis?.open[node.id] ?? [];
  const wired = outgoing.length + incoming.length > 0;

  return (
    <div className="space-y-3.5">
      <Field label="Title">
        <TextInput data-story-title value={node.title} placeholder={`Untitled ${KIND_LABEL[node.kind].toLowerCase()}`} onChange={(e) => editNode(node.id, (n) => void (n.title = e.target.value))} />
      </Field>

      <div className="flex gap-2">
        <Field label="Kind" className="flex-1">
          <Select value={node.kind} onChange={(e) => updateStory((d) => setNodeKind(d, node.id, e.target.value as StoryNodeKind))}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        {isEnding && (
          <Field label="Concludes" className="flex-1">
            <Select value={node.endingId ?? ''} onChange={(e) => updateStory((d) => setNodeEnding(d, node.id, e.target.value))}>
              {g.endings.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name || 'Unnamed ending'}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>

      <Field label="Summary">
        <TextArea rows={3} value={node.summary} placeholder="What happens here, in a sentence or two" onChange={(e) => editNode(node.id, (n) => void (n.summary = e.target.value))} />
      </Field>

      {!isEnding && (
        <div>
          <SectionLabel>Lanes</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {g.endings.length > 1 && (
              <button
                type="button"
                role="checkbox"
                aria-checked={allOn}
                onClick={() => updateStory((d) => setNodeLanes(d, node.id, allOn ? [node.lanes[0]] : d.endings.map((e) => e.id)))}
                className={cx('h-7 rounded-sm border px-2 text-[0.8125rem] coarse:h-9', allOn ? 'border-ink-2 bg-paper-3 text-ink' : 'border-line text-ink-3')}
              >
                All
              </button>
            )}
            {g.endings.map((e) => (
              <EndingToggle
                key={e.id}
                ending={e}
                on={node.lanes.includes(e.id)}
                disabled={node.lanes.length === 1 && node.lanes[0] === e.id}
                onChange={(on) => updateStory((d) => setNodeLanes(d, node.id, on ? [...node.lanes, e.id] : node.lanes.filter((l) => l !== e.id)))}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-3">The endings this moment belongs to. A moment on several lanes is drawn as a bar across them.</p>
          {node.kind !== 'start' && (
            <Checkbox
              className="mt-2"
              label="Side branch"
              checked={node.side}
              onChange={(e) =>
                updateStory((d) => {
                  const n = d.nodes.find((x) => x.id === node.id);
                  if (!n) return;
                  n.side = e.target.checked;
                  setNodeLanes(d, n.id, n.lanes); // back on the lane: make room if the slot is taken
                })
              }
            />
          )}
          {node.side && <p className="mt-1 text-xs text-ink-3">An optional detour, drawn small beside its lane. Connect it back to the lane, or across to another.</p>}
        </div>
      )}

      {wired && !isEnding && (
        <div>
          <SectionLabel>Endings still open from here</SectionLabel>
          {open.length ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[0.8125rem]">
              {g.endings
                .filter((e) => open.includes(e.id))
                .map((e) => (
                  <span key={e.id} className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: e.color }} />
                    {e.name || 'Unnamed ending'}
                  </span>
                ))}
            </div>
          ) : (
            <p className="text-[0.8125rem] text-ink-3">None. No path leads from this node to an ending.</p>
          )}
        </div>
      )}

      <Field label="Location">
        <Select value={node.locationId ?? ''} onChange={(e) => editNode(node.id, (n) => void (n.locationId = e.target.value || null))}>
          <option value="">None</option>
          {node.locationId && !entities[node.locationId] && <option value={node.locationId}>Missing location</option>}
          {locations.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name || 'Unnamed'}
            </option>
          ))}
        </Select>
      </Field>

      <div>
        <SectionLabel>Linked entities</SectionLabel>
        {node.entityIds.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {node.entityIds.map((id) => (
              <span key={id} className="inline-flex items-center gap-0.5 rounded-sm border border-line bg-paper py-0.5 pr-0.5 pl-1.5 text-[0.8125rem]">
                <button type="button" className="max-w-36 truncate hover:underline" onClick={() => entities[id] && openTab('entity', id)}>
                  {entities[id]?.name || 'Missing entity'}
                </button>
                <button type="button" aria-label="Remove link" className="flex size-5 items-center justify-center rounded-xs text-ink-3 hover:bg-paper-3 hover:text-ink coarse:size-7" onClick={() => editNode(node.id, (n) => void (n.entityIds = n.entityIds.filter((x) => x !== id)))}>
                  <Icon name="close" size="0.75rem" />
                </button>
              </span>
            ))}
          </div>
        )}
        {linkable.length > 0 ? (
          <Select
            value=""
            aria-label="Link an entity"
            onChange={(e) => {
              const id = e.target.value;
              if (id) editNode(node.id, (n) => void n.entityIds.push(id));
            }}
          >
            <option value="">Link a character, item, event…</option>
            {linkable.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name || 'Unnamed'} ({e.kind})
              </option>
            ))}
          </Select>
        ) : (
          node.entityIds.length === 0 && <p className="text-[0.8125rem] text-ink-3">The project has no entities to link yet.</p>
        )}
      </div>

      {(incoming.length > 0 || outgoing.length > 0) && (
        <div>
          <SectionLabel>Connections</SectionLabel>
          <ul className="space-y-0.5">
            {incoming.map((e) => (
              <li key={e.id} className="flex items-center gap-1 text-[0.8125rem] text-ink-3">
                <span className="w-9 shrink-0">from</span>
                <NodeLink node={g.nodes.find((n) => n.id === e.from)} onClick={() => select({ type: 'edge', id: e.id })} />
              </li>
            ))}
            {outgoing.map((e) => (
              <li key={e.id} className="flex items-center gap-1 text-[0.8125rem] text-ink-3">
                <span className="w-9 shrink-0">to</span>
                <NodeLink node={g.nodes.find((n) => n.id === e.to)} onClick={() => select({ type: 'edge', id: e.id })} />
                {e.label && <span className="truncate italic">{e.label}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
        <Button variant="primary" size="sm" icon="dialog" onClick={() => openTab('node', node.id)}>
          Open script
        </Button>
        {!isEnding && (
          <>
            <Button size="sm" icon="link" onClick={() => setConnectFrom(node.id)}>
              Connect
            </Button>
            <Button
              size="sm"
              icon="plus"
              title="Add a scene below this node and connect it"
              onClick={() => {
                const made = addNodeAfter(node.id);
                if (made) focusNode(made.nodeId);
              }}
            >
              Next scene
            </Button>
            <Button
              size="sm"
              icon="branch"
              title="Add a small side branch beside this node and connect it"
              onClick={() => {
                const made = addNodeAfter(node.id, 'scene', { side: true });
                if (made) focusNode(made.nodeId);
              }}
            >
              Side branch
            </Button>
          </>
        )}
        <Button size="sm" title="Open an empty row below this node" onClick={() => updateStory((d) => insertRow(d, Math.round(node.row) + 1))}>
          Insert row
        </Button>
        {onPlayFrom && (
          <Button size="sm" icon="play" onClick={() => onPlayFrom(node.id)}>
            Play from here
          </Button>
        )}
        <Button size="sm" variant="danger" icon="trash" onClick={() => void deleteNode(node.id)}>
          Delete
        </Button>
      </div>
    </div>
  );
}

function EdgeInspector({ edge }: { edge: StoryEdge }) {
  const g = useStory()!;
  const from = g.nodes.find((n) => n.id === edge.from);
  const to = g.nodes.find((n) => n.id === edge.to);
  const crossing = !!from && !!to && !from.lanes.some((l) => to.lanes.includes(l));
  let option: { text: string; node: string } | null = null;
  for (const n of g.nodes) for (const b of n.script) if (b.type === 'choice') for (const o of b.options) if (o.edgeId === edge.id) option = { text: o.text, node: nodeTitle(n) };
  const taken: { text: string; node: string } | null = option;

  return (
    <div className="space-y-3.5">
      <div className="rounded-md border border-line bg-paper px-1.5 py-1">
        <div className="flex items-center gap-1 text-[0.8125rem] text-ink-3">
          <span className="w-9 shrink-0 pl-1">from</span>
          <NodeLink node={from} onClick={() => from && focusNode(from.id)} />
        </div>
        <div className="flex items-center gap-1 text-[0.8125rem] text-ink-3">
          <span className="w-9 shrink-0 pl-1">to</span>
          <NodeLink node={to} onClick={() => to && focusNode(to.id)} />
        </div>
      </div>
      {crossing && <p className="text-xs text-ink-3">This connection crosses lanes: the story shifts from one ending's path to another's.</p>}
      {taken && (
        <p className="text-xs text-ink-3">
          Taken by the option "{taken.text || 'untitled'}" in "{taken.node}".
        </p>
      )}

      <Field label="Label" hint="Shown on the map, and as the option text when the player chooses between connections.">
        <TextInput value={edge.label} placeholder="For example: Take the key" onChange={(e) => editEdge(edge.id, (x) => void (x.label = e.target.value))} />
      </Field>

      <div>
        <SectionLabel>Condition</SectionLabel>
        <ConditionEditor value={edge.condition} onChange={(c) => editEdge(edge.id, (x) => void (x.condition = c))} />
      </div>

      <div>
        <SectionLabel>Effects</SectionLabel>
        <EffectsEditor value={edge.effects ?? []} onChange={(v) => editEdge(edge.id, (x) => void (x.effects = v))} />
      </div>

      <div>
        <SectionLabel>Locks out</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {g.endings.map((e) => (
            <EndingToggle
              key={e.id}
              ending={e}
              struck
              on={(edge.lockOut ?? []).includes(e.id)}
              onChange={(on) => editEdge(edge.id, (x) => void (x.lockOut = g.endings.map((y) => y.id).filter((id) => (id === e.id ? on : (x.lockOut ?? []).includes(id)))))}
            />
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-3">Endings that can no longer be reached once the story takes this connection.</p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
        <Button
          size="sm"
          title="Swap the two ends"
          disabled={!!taken}
          onClick={() =>
            editEdge(edge.id, (x) => {
              [x.from, x.to] = [x.to, x.from];
            })
          }
        >
          Reverse
        </Button>
        <Button size="sm" variant="danger" icon="trash" onClick={() => void deleteEdge(edge.id)}>
          Delete
        </Button>
      </div>
    </div>
  );
}

export default function Inspector({ selection, analysis, onClose, onPlayFrom }: { selection: NonNullable<Selection>; analysis: Analysis | null; onClose(): void; onPlayFrom?(id: Id): void }) {
  const g = useStory();
  const node = selection.type === 'node' ? g?.nodes.find((n) => n.id === selection.id) : undefined;
  const edge = selection.type === 'edge' ? g?.edges.find((e) => e.id === selection.id) : undefined;
  if (!g || (!node && !edge)) return null;
  return (
    <>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-3 coarse:h-12">
        {node ? <KindGlyph kind={node.kind} className="text-ink-3" /> : <Icon name="arrowDown" className="text-ink-3" />}
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{node ? KIND_LABEL[node.kind] : 'Connection'}</h2>
        {node && <LaneDots endings={g.endings} on={node.lanes} />}
        <IconButton icon="close" size="sm" label="Close" onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {node ? <NodeInspector key={node.id} node={node} analysis={analysis} onPlayFrom={onPlayFrom} /> : <EdgeInspector key={edge!.id} edge={edge!} />}
      </div>
    </>
  );
}
