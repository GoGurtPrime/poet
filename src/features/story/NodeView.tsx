import { useState } from 'react';
import { openTab, updateStory, useProject } from '@/core/store';
import type { Id, StoryNode, StoryNodeKind } from '@/core/types';
import { Button, EmptyState, Icon, Select, cx } from '@/ui';
import { KINDS, KIND_LABEL, nodeTitle } from './model';
import { setNodeKind } from './ops';
import { KindGlyph, LaneChips } from './parts';
import PlayThrough from './PlayThrough';
import ScriptEditor from './ScriptEditor';
import { showOnMap, useStory } from './uiState';

/** The script editor for one node of the story. */
export default function NodeView({ nodeId }: { nodeId: Id }) {
  const g = useStory();
  const node = g?.nodes.find((n) => n.id === nodeId);
  const entities = useProject((s) => s.entities);
  const [playing, setPlaying] = useState(false);

  if (!g || !node) {
    return (
      <EmptyState icon="dialog" title="This node no longer exists">
        It was deleted from the story map. Close this tab.
      </EmptyState>
    );
  }

  const edit = (fn: (n: StoryNode) => void) =>
    updateStory((d) => {
      const n = d.nodes.find((x) => x.id === nodeId);
      if (n) fn(n);
    });
  const locations = Object.values(entities)
    .filter((e) => e.kind === 'location')
    .sort((a, b) => a.name.localeCompare(b.name));
  const incoming = g.edges.filter((e) => e.to === nodeId);
  const outgoing = g.edges.filter((e) => e.from === nodeId);
  const find = (id: Id) => g.nodes.find((n) => n.id === id);
  const bare = 'rounded-sm border border-transparent bg-transparent hover:border-line focus:border-line-strong focus:bg-paper focus:outline-none';

  const link = (id: Id, key: string, label: string, before: boolean) => {
    const n = find(id);
    return (
      <button
        key={key}
        type="button"
        onClick={() => n && openTab('node', n.id)}
        title={label ? `${nodeTitle(n)}: ${label}` : nodeTitle(n)}
        className="inline-flex max-w-56 items-center gap-1 rounded-sm border border-line bg-paper px-1.5 py-0.5 text-[0.8125rem] text-ink hover:border-line-strong hover:bg-paper-3 coarse:py-1.5"
      >
        {before && <Icon name="arrowLeft" size="0.8rem" className="shrink-0 text-ink-3" />}
        <span className="truncate">{nodeTitle(n)}</span>
        {label && <span className="max-w-24 truncate text-ink-3 italic">{label}</span>}
        {!before && <Icon name="arrowRight" size="0.8rem" className="shrink-0 text-ink-3" />}
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-3 pt-4 pb-24 md:px-6">
          <header className="mb-4 border-b border-line pb-3">
            <div className="flex items-start gap-2">
              <KindGlyph kind={node.kind} size="1.35rem" className="mt-1.5 shrink-0 text-ink-3" />
              <input
                aria-label="Title"
                value={node.title}
                placeholder={`Untitled ${KIND_LABEL[node.kind].toLowerCase()}`}
                onChange={(e) => edit((n) => void (n.title = e.target.value))}
                className={cx(bare, 'min-w-0 flex-1 px-1.5 py-0.5 text-xl font-semibold placeholder:font-normal placeholder:text-ink-3')}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pl-1">
              <Select aria-label="Kind" className="h-7! w-auto! text-[0.8125rem]! coarse:h-9!" value={node.kind} onChange={(e) => updateStory((d) => setNodeKind(d, nodeId, e.target.value as StoryNodeKind))}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </Select>
              <LaneChips endings={g.endings} lanes={node.lanes} />
              {node.side && <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs text-ink-2">Side branch</span>}
              <span className="inline-flex items-center gap-1 text-[0.8125rem] text-ink-3">
                <Icon name="location" size="0.95rem" />
                <Select aria-label="Location" className="h-7! w-auto! max-w-44 text-[0.8125rem]! coarse:h-9!" value={node.locationId ?? ''} onChange={(e) => edit((n) => void (n.locationId = e.target.value || null))}>
                  <option value="">No location</option>
                  {node.locationId && !entities[node.locationId] && <option value={node.locationId}>Missing location</option>}
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name || 'Unnamed'}
                    </option>
                  ))}
                </Select>
              </span>
              <span className="flex-1" />
              <Button size="sm" variant="ghost" icon="story" onClick={() => showOnMap(nodeId)}>
                Show on map
              </Button>
              <Button size="sm" icon="play" onClick={() => setPlaying(true)}>
                Play through
              </Button>
            </div>

            <textarea
              aria-label="Summary"
              rows={node.summary.length > 110 ? 3 : node.summary ? 2 : 1}
              value={node.summary}
              placeholder="Summary: what happens here"
              onChange={(e) => edit((n) => void (n.summary = e.target.value))}
              className={cx(bare, 'mt-2 block w-full resize-none px-1.5 py-1 text-sm text-ink-2 placeholder:text-ink-3 coarse:text-base')}
            />

            {(incoming.length > 0 || outgoing.length > 0) && (
              <nav aria-label="Connected nodes" className="mt-2 space-y-1 pl-1">
                {incoming.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-12 shrink-0 text-xs text-ink-3">From</span>
                    {incoming.map((e) => link(e.from, e.id, '', true))}
                  </div>
                )}
                {outgoing.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-12 shrink-0 text-xs text-ink-3">Leads to</span>
                    {outgoing.map((e) => link(e.to, e.id, e.label, false))}
                  </div>
                )}
              </nav>
            )}
          </header>

          <ScriptEditor node={node} />
        </div>
      </div>
      {playing && <PlayThrough fromNodeId={nodeId} onClose={() => setPlaying(false)} />}
    </div>
  );
}
