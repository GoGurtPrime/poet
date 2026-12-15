import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { newId } from '@/core/ids';
import { PALETTE } from '@/core/project';
import { openTab, updateStory } from '@/core/store';
import type { Ending, Id, StoryGraph, StoryVariable } from '@/core/types';
import { EmptyState, Icon, IconButton, Menu, PanelHeader, Popover, TextInput, confirm, cx, prompt, type MenuItem } from '@/ui';
import { deleteEnding } from './actions';
import { ValueInput } from './ConditionEditor';
import { KIND_LABEL, coerce, defaultValue, nodeTitle, variableUsage } from './model';
import { addEnding, moveEnding } from './ops';
import { KindGlyph, LaneDots } from './parts';
import { setTrace, showOnMap, useStory, useStoryUi } from './uiState';

/** Side panel of the Story tool: endings, an outline of the nodes, and variables. */
export default function StoryPanel() {
  const g = useStory();
  if (!g) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <PanelHeader title="Story" />
        <EmptyState icon="story" title="No branching story">
          This project type has no story map.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Story">
        <IconButton icon="story" size="sm" label="Open the story map" onClick={() => openTab('story')} />
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Endings g={g} />
        <Outline g={g} />
        <Variables g={g} />
      </div>
    </div>
  );
}

function Section({ title, count, action, children, defaultOpen = true }: { title: string; count?: number; action?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line">
      <div className="flex h-9 items-center gap-1 pr-1.5 pl-1.5 coarse:h-11">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-1 rounded-sm py-1 text-left text-[0.8125rem] font-semibold text-ink-2 hover:text-ink">
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size="0.9rem" className="shrink-0 text-ink-3" />
          <span className="truncate">{title}</span>
          {count !== undefined && <span className="font-normal text-ink-3">{count}</span>}
        </button>
        {action}
      </div>
      {open && <div className="px-2 pb-2.5">{children}</div>}
    </section>
  );
}

const bare = 'min-w-0 flex-1 rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm text-ink hover:border-line focus:border-accent focus:bg-paper focus:outline-none coarse:py-1.5 coarse:text-base';

/* ------------------------------ endings --------------------------- */

function ColorSwatch({ ending }: { ending: Ending }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const set = (color: string) =>
    updateStory((g) => {
      const e = g.endings.find((x) => x.id === ending.id);
      if (e) e.color = color;
    });
  return (
    <>
      <button ref={setAnchor} type="button" aria-label="Change colour" title="Change colour" onClick={() => setOpen((o) => !o)} className="flex size-6 shrink-0 items-center justify-center rounded-sm hover:bg-paper-3 coarse:size-9">
        <span className="size-3.5 rounded-xs border border-ink/20" style={{ background: ending.color }} />
      </button>
      <Popover anchor={anchor} open={open} onClose={close} className="p-2">
        <div className="grid grid-cols-4 gap-1.5">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              onClick={() => {
                set(c);
                close();
              }}
              className={cx('size-7 rounded-sm border coarse:size-9', c === ending.color ? 'border-ink ring-1 ring-ink' : 'border-ink/20')}
              style={{ background: c }}
            />
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2 text-[0.8125rem] text-ink-2">
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(ending.color) ? ending.color : '#888888'} onChange={(e) => set(e.target.value)} className="h-7 w-9 cursor-pointer rounded-xs border border-line-strong bg-paper p-0.5" />
          Another colour
        </label>
      </Popover>
    </>
  );
}

function Endings({ g }: { g: StoryGraph }) {
  const traceEndingId = useStoryUi((s) => s.traceEndingId);
  const edit = (id: Id, fn: (e: Ending) => void) =>
    updateStory((d) => {
      const e = d.endings.find((x) => x.id === id);
      if (e) fn(e);
    });
  return (
    <Section title="Endings" count={g.endings.length} action={<IconButton icon="plus" size="sm" label="Add an ending" disabled={g.endings.length >= 12} onClick={() => updateStory((d) => void addEnding(d))} />}>
      <ul className="space-y-0.5">
        {g.endings.map((e, i) => {
          const tracing = traceEndingId === e.id;
          const items: MenuItem[] = [
            { label: 'Move up (left on the map)', icon: 'arrowUp', disabled: i === 0, onSelect: () => updateStory((d) => moveEnding(d, e.id, -1)) },
            { label: 'Move down (right on the map)', icon: 'arrowDown', disabled: i === g.endings.length - 1, onSelect: () => updateStory((d) => moveEnding(d, e.id, 1)) },
            {
              label: e.summary ? 'Edit summary' : 'Add a summary',
              icon: 'edit',
              onSelect: async () => {
                const text = await prompt({ title: `Summary of ${e.name || 'this ending'}`, initial: e.summary, placeholder: 'How the story ends here' });
                if (text != null) edit(e.id, (x) => void (x.summary = text.trim()));
              },
            },
            {
              label: 'Show its ending node',
              icon: 'flag',
              disabled: !g.nodes.some((n) => n.kind === 'ending' && n.endingId === e.id),
              onSelect: () => {
                const n = g.nodes.find((x) => x.kind === 'ending' && x.endingId === e.id);
                if (n) showOnMap(n.id);
              },
            },
            { label: 'Remove ending', icon: 'trash', danger: true, separated: true, disabled: g.endings.length <= 1, onSelect: () => void deleteEnding(e.id) },
          ];
          return (
            <li key={e.id}>
              <div className="flex items-center gap-0.5">
                <ColorSwatch ending={e} />
                <input
                  aria-label="Ending name"
                  className={bare}
                  value={e.name}
                  placeholder="Unnamed ending"
                  onChange={(ev) =>
                    updateStory((d) => {
                      const x = d.endings.find((y) => y.id === e.id);
                      if (!x) return;
                      // An ending node still carrying the ending's name follows the rename.
                      for (const n of d.nodes) if (n.kind === 'ending' && n.endingId === e.id && n.title === x.name) n.title = ev.target.value;
                      x.name = ev.target.value;
                    })
                  }
                />
                <IconButton
                  icon={tracing ? 'eye' : 'eyeOff'}
                  size="sm"
                  active={tracing}
                  label={tracing ? 'Stop tracing' : 'Trace: dim everything not on a path to this ending'}
                  onClick={() => {
                    setTrace(tracing ? null : e.id);
                    if (!tracing) openTab('story');
                  }}
                />
                <Menu items={items} align="end">
                  {(p) => <IconButton {...p} icon="more" size="sm" label="More" />}
                </Menu>
              </div>
              {e.summary && <p className="mb-1 ml-7 line-clamp-2 text-xs text-ink-3">{e.summary}</p>}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 px-1 text-xs text-ink-3">Each ending is a lane on the map, left to right in this order.</p>
    </Section>
  );
}

/* ------------------------------ outline --------------------------- */

function Outline({ g }: { g: StoryGraph }) {
  const [filter, setFilter] = useState('');
  const selectedId = useStoryUi((s) => (s.selection?.type === 'node' ? s.selection.id : null));
  const laneIndex = useMemo(() => new Map(g.endings.map((e, i) => [e.id, i])), [g.endings]);
  const nodes = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const first = (lanes: Id[]) => Math.min(...lanes.map((l) => laneIndex.get(l) ?? 99), 99);
    return g.nodes
      .filter((n) => !q || nodeTitle(n).toLowerCase().includes(q) || n.summary.toLowerCase().includes(q) || KIND_LABEL[n.kind].toLowerCase() === q)
      .sort((a, b) => a.row - b.row || Number(a.side) - Number(b.side) || first(a.lanes) - first(b.lanes));
  }, [g.nodes, filter, laneIndex]);

  return (
    <Section title="Outline" count={g.nodes.length}>
      {g.nodes.length > 8 && <TextInput className="mb-1.5" type="search" value={filter} placeholder="Filter nodes" aria-label="Filter nodes" onChange={(e) => setFilter(e.target.value)} />}
      {nodes.length === 0 ? (
        <p className="px-1 py-2 text-[0.8125rem] text-ink-3">No node matches.</p>
      ) : (
        <ul>
          {nodes.map((n, i) => {
            const newRow = i === 0 || Math.round(nodes[i - 1].row) !== Math.round(n.row);
            return (
              <li key={n.id} className={cx('group flex items-center', newRow && i > 0 && 'mt-0.5 border-t border-line/60 pt-0.5')}>
                <span className="w-5 shrink-0 text-right text-[0.6875rem] text-ink-3 tabular-nums">{newRow ? Math.round(n.row) + 1 : ''}</span>
                <button
                  type="button"
                  title={n.summary || undefined}
                  onClick={() => showOnMap(n.id)}
                  onDoubleClick={() => openTab('node', n.id)}
                  className={cx('ml-1 flex min-w-0 flex-1 items-center gap-1.5 rounded-sm px-1.5 py-1 text-left text-sm coarse:py-2', selectedId === n.id ? 'bg-accent-soft text-ink' : 'text-ink hover:bg-paper-3', n.side && 'pl-4 text-[0.8125rem] text-ink-2')}
                >
                  <KindGlyph kind={n.kind} size="0.95rem" className="shrink-0 text-ink-3" />
                  <span className={cx('min-w-0 flex-1 truncate', !n.title.trim() && 'text-ink-3 italic')}>{nodeTitle(n)}</span>
                  <LaneDots endings={g.endings} on={n.lanes} />
                </button>
                <IconButton icon="dialog" size="sm" label="Open script" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 coarse:opacity-100" onClick={() => openTab('node', n.id)} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/* ------------------------------ variables ------------------------- */

function Variables({ g }: { g: StoryGraph }) {
  const usage = useMemo(() => variableUsage(g), [g]);
  const edit = (id: Id, fn: (v: StoryVariable) => void) =>
    updateStory((d) => {
      const v = d.variables.find((x) => x.id === id);
      if (v) fn(v);
    });
  const add = () => {
    const id = newId('var');
    updateStory((d) => void d.variables.push({ id, name: '', type: 'flag', initial: false, description: '' }));
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-var-name="${id}"]`)?.focus(), 30);
  };
  const remove = async (v: StoryVariable) => {
    const n = usage[v.id] ?? 0;
    if (n > 0) {
      const ok = await confirm({
        title: `Delete "${v.name || 'this variable'}"?`,
        message: `It is used in ${n} ${n === 1 ? 'place' : 'places'}. Conditions that test it will never be met, and effects on it will do nothing.`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
    }
    updateStory((d) => void (d.variables = d.variables.filter((x) => x.id !== v.id)));
  };
  return (
    <Section title="Variables" count={g.variables.length} action={<IconButton icon="plus" size="sm" label="Add a variable" onClick={add} />}>
      {g.variables.length === 0 ? (
        <p className="px-1 text-[0.8125rem] text-ink-3">Variables remember what the player did: a flag such as met_guard, a number such as trust. Conditions test them and effects change them.</p>
      ) : (
        <ul className="space-y-1.5">
          {g.variables.map((v) => {
            const n = usage[v.id] ?? 0;
            return (
              <li key={v.id} className="rounded-md border border-line bg-paper px-1.5 py-1">
                <div className="flex items-center gap-1">
                  <input data-var-name={v.id} aria-label="Variable name" className={cx(bare, 'font-mono text-[0.8125rem]')} value={v.name} placeholder="name" onChange={(e) => edit(v.id, (x) => void (x.name = e.target.value))} />
                  <IconButton icon="trash" size="sm" label="Delete variable" onClick={() => void remove(v)} />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pl-1 text-xs text-ink-3">
                  <select
                    aria-label="Type"
                    className="h-7 rounded-sm border border-line-strong bg-paper px-1 text-[0.8125rem] text-ink coarse:h-9 coarse:text-base"
                    value={v.type}
                    onChange={(e) =>
                      edit(v.id, (x) => {
                        x.type = e.target.value as StoryVariable['type'];
                        x.initial = x.type === 'flag' ? false : x.type === 'number' ? coerce(x.initial, 'number') : defaultValue('text');
                      })
                    }
                  >
                    <option value="flag">Flag</option>
                    <option value="number">Number</option>
                    <option value="text">Text</option>
                  </select>
                  <span>starts as</span>
                  <ValueInput type={v.type} value={v.initial} onChange={(val) => edit(v.id, (x) => void (x.initial = val))} />
                  <span className="ml-auto shrink-0" title="Conditions and effects that mention this variable">
                    {n === 0 ? 'not used' : `used ${n}×`}
                  </span>
                </div>
                <input aria-label="Description" className={cx(bare, 'mt-0.5 w-full text-[0.8125rem] text-ink-2')} value={v.description} placeholder="What it means" onChange={(e) => edit(v.id, (x) => void (x.description = e.target.value))} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
