import { useEffect, useMemo, useRef, useState } from 'react';
import { docText } from '@/core/richdoc';
import { openTab, useProject } from '@/core/store';
import type { Id } from '@/core/types';
import { Button, Checkbox, Dialog, Segmented, cx } from '@/ui';
import { analyse } from './analysis';
import { choose, remainingEndings, startPlay, type PlayEntry, type PlayState } from './interpreter';
import { nodeTitle } from './model';
import { useStory } from './uiState';

/**
 * Reads the story as a player would: lines in order, choices as buttons,
 * conditions and effects applied. Nothing here changes the project.
 */
export default function PlayThrough({ fromNodeId, onClose }: { fromNodeId: Id | null; onClose(): void }) {
  const g = useStory();
  const entities = useProject((s) => s.entities);
  const pages = useProject((s) => s.pages);
  const [origin, setOrigin] = useState<'start' | 'node'>(fromNodeId ? 'node' : 'start');
  const [showDirections, setShowDirections] = useState(false);
  const [history, setHistory] = useState<PlayState[]>(() => (g ? [startPlay(g, fromNodeId)] : []));
  const reach = useMemo(() => (g ? analyse(g).reach : {}), [g]);
  const endRef = useRef<HTMLDivElement>(null);

  const state = history[history.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [history.length]);

  if (!g || !state) return null;

  const restart = (from: 'start' | 'node' = origin) => {
    setOrigin(from);
    setHistory([startPlay(g, from === 'node' ? fromNodeId : null)]);
  };
  const pick = (key: string) => {
    const next = choose(g, state, key);
    if (next !== state) setHistory((h) => [...h, next]);
  };

  const remaining = remainingEndings(state, reach);
  const here = g.nodes.find((n) => n.id === state.nodeId);
  const reached = state.status === 'ended' ? g.endings.find((e) => e.id === state.endingId) : undefined;

  const entry = (e: PlayEntry, i: number) => {
    switch (e.kind) {
      case 'node':
        return (
          <div key={i} className="flex items-center gap-2 pt-2 text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase first:pt-0">
            <span className="h-px flex-1 bg-line" />
            {e.title}
            <span className="h-px flex-1 bg-line" />
          </div>
        );
      case 'line': {
        const speaker = e.speakerLabel?.trim() || (e.speakerId ? entities[e.speakerId]?.name : '') || '';
        const color = (e.speakerId && entities[e.speakerId]?.color) || undefined;
        return (
          <p key={i} className="leading-relaxed">
            {speaker && (
              <span className="mr-2 text-[0.8125rem] font-semibold tracking-wide uppercase" style={{ color }}>
                {speaker}
              </span>
            )}
            {e.direction?.trim() && <span className="mr-1.5 text-ink-3 italic">({e.direction.trim().replace(/^\(|\)$/g, '')})</span>}
            <span className="whitespace-pre-wrap">{e.text || '…'}</span>
          </p>
        );
      }
      case 'narration':
        return (
          <p key={i} className="leading-relaxed whitespace-pre-wrap text-ink-2 italic">
            {e.text}
          </p>
        );
      case 'direction':
        return showDirections ? (
          <p key={i} className="rounded-sm bg-paper-3 px-2 py-1 font-mono text-xs whitespace-pre-wrap text-ink-3">
            {e.text}
          </p>
        ) : null;
      case 'page': {
        const page = pages[e.pageId];
        const text = page ? docText(page.content, entities).trim() : '';
        return (
          <div key={i} className="rounded-md border border-line bg-paper-2 px-3 py-2">
            <div className="text-[0.8125rem] font-semibold text-ink-2">{page ? page.title || 'Untitled' : 'Missing page'}</div>
            {text && <p className="mt-1 line-clamp-6 text-sm whitespace-pre-wrap text-ink-2">{text.slice(0, 900)}</p>}
          </div>
        );
      }
      case 'picked':
        return (
          <p key={i} className="pl-3 text-sm font-medium text-accent-strong">
            › {e.text}
          </p>
        );
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Play through"
      width="52rem"
      footer={
        <>
          <Checkbox className="mr-auto" label="Show directions" checked={showDirections} onChange={(e) => setShowDirections(e.target.checked)} />
          <Button variant="ghost" icon="undo" disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))}>
            Back
          </Button>
          <Button onClick={() => restart()}>Restart</Button>
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {fromNodeId && (
        <Segmented
          className="mb-3"
          value={origin}
          onChange={(v) => restart(v)}
          options={[
            { value: 'node', label: 'From this node' },
            { value: 'start', label: 'From the start' },
          ]}
        />
      )}
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="min-w-0 space-y-2">
          {state.log.map(entry)}

          {state.status === 'choice' && (
            <div className="space-y-1.5 pt-2">
              {state.prompt.trim() && <p className="font-medium">{state.prompt}</p>}
              {state.options.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  disabled={!o.available}
                  onClick={() => pick(o.key)}
                  className={cx(
                    'flex w-full items-baseline gap-2 rounded-md border px-3 py-2 text-left text-sm coarse:py-3',
                    o.available ? 'border-line-strong bg-paper shadow-raised hover:border-accent hover:bg-accent-soft/40' : 'border-line text-ink-3',
                  )}
                >
                  <span className="min-w-0 flex-1">{o.text}</span>
                  {o.requires && <span className="shrink-0 text-xs text-ink-3 italic">{o.available ? `if ${o.requires}` : `needs ${o.requires}`}</span>}
                </button>
              ))}
            </div>
          )}
          {state.status === 'ended' && (
            <div className="mt-2 rounded-md border px-3 py-2.5 text-sm font-medium" style={reached ? { borderColor: reached.color, background: `${reached.color}1c` } : undefined}>
              {reached ? `The end: ${reached.name || 'unnamed ending'}.` : 'The end.'}
            </div>
          )}
          {state.status === 'stuck' && <div className="mt-2 rounded-md border border-ochre/50 bg-ochre/10 px-3 py-2.5 text-sm">The story stops here. {state.note}</div>}
          <div ref={endRef} />
        </div>

        <aside className="space-y-3 border-t border-line pt-3 text-[0.8125rem] md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <div>
            <div className="mb-1 font-medium text-ink-2">Now at</div>
            {here ? (
              <button
                type="button"
                className="text-left text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent"
                onClick={() => {
                  onClose();
                  openTab('node', here.id);
                }}
              >
                {nodeTitle(here)}
              </button>
            ) : (
              <span className="text-ink-3">Nowhere</span>
            )}
          </div>
          <div>
            <div className="mb-1 font-medium text-ink-2">Endings in reach</div>
            <ul className="space-y-0.5">
              {g.endings.map((e) => {
                const open = remaining.includes(e.id);
                const locked = state.locked.includes(e.id);
                return (
                  <li key={e.id} className={cx('flex items-center gap-1.5', !open && 'text-ink-3')}>
                    <span className="size-2 shrink-0 rounded-full" style={open ? { background: e.color } : { boxShadow: `inset 0 0 0 1.5px ${e.color}` }} />
                    <span className={cx('min-w-0 flex-1 truncate', !open && 'line-through')}>{e.name || 'Unnamed ending'}</span>
                    {locked && <span className="shrink-0 text-xs">locked out</span>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <div className="mb-1 font-medium text-ink-2">Variables</div>
            {g.variables.length === 0 ? (
              <p className="text-ink-3">None defined.</p>
            ) : (
              <ul className="space-y-0.5">
                {g.variables.map((v) => {
                  const now = state.vars[v.id];
                  const changed = now !== undefined && now !== history[0].vars[v.id];
                  return (
                    <li key={v.id} className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate">{v.name || 'Unnamed'}</span>
                      <span className={cx('shrink-0 font-mono text-xs', changed ? 'font-bold text-accent-strong' : 'text-ink-2')}>{now === undefined ? '–' : String(now)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </Dialog>
  );
}
