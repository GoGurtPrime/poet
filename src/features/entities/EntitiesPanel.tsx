import { useDeferredValue, useMemo, useState } from 'react';
import { createEntity, openTab, useProject } from '@/core/store';
import { Button, EmptyState, Icon, IconButton, Menu, PanelHeader, TextInput, cx, prompt, type MenuItem } from '@/ui';
import { countAllRefs, storyUseCounts } from './logic';
import { BUILTIN_KINDS, kindIcon, kindLabel, kindPlural, markFresh, orderedKinds } from './kinds';

export default function EntitiesPanel() {
  const entities = useProject((s) => s.entities);
  const pages = useProject((s) => s.pages);
  const story = useProject((s) => s.story);
  const activeId = useProject((s) => (s.activeTabId?.startsWith('entity:') ? s.activeTabId.slice(7) : null));
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const deferredPages = useDeferredValue(pages);
  const counts = useMemo(() => {
    const refs = countAllRefs(deferredPages);
    const uses = storyUseCounts(story);
    const out: Record<string, number> = { ...refs };
    for (const [id, n] of Object.entries(uses)) out[id] = (out[id] ?? 0) + n;
    return out;
  }, [deferredPages, story]);

  const all = useMemo(() => Object.values(entities), [entities]);
  const q = filter.trim().toLowerCase();
  const groups = useMemo(() => {
    const matches = q ? all.filter((e) => e.name.toLowerCase().includes(q) || e.aliases.some((a) => a.value.toLowerCase().includes(q))) : all;
    return orderedKinds(all)
      .map((kind) => ({ kind, items: matches.filter((e) => e.kind === kind).sort((a, b) => a.name.localeCompare(b.name)) }))
      .filter((g) => g.items.length > 0);
  }, [all, q]);

  const add = (kind: string) => {
    const e = createEntity(kind, `New ${kindLabel(kind).toLowerCase()}`);
    markFresh(e.id);
    setCollapsed((c) => ({ ...c, [kind]: false }));
    openTab('entity', e.id);
  };

  const addItems: MenuItem[] = [
    ...BUILTIN_KINDS.map((k) => ({ label: kindLabel(k), icon: kindIcon(k), onSelect: () => add(k) })),
    {
      label: 'Another kind…',
      icon: 'plus' as const,
      separated: true,
      onSelect: async () => {
        const kind = await prompt({ title: 'New kind of entity', message: 'For example: vehicle, spell, faction.', placeholder: 'Kind', confirmLabel: 'Add' });
        if (kind?.trim()) add(kind.trim().toLowerCase());
      },
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Entities">
        <Menu items={addItems} align="end">
          {(p) => <IconButton {...p} icon="plus" label="Add an entity" />}
        </Menu>
      </PanelHeader>

      {all.length > 0 && (
        <div className="shrink-0 border-b border-line p-2">
          <TextInput type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" aria-label="Filter entities" />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto py-1">
        {all.length === 0 ? (
          <EmptyState icon="entities" title="No entities yet">
            Characters, places and other named things. Text refers to them by id, so renaming one renames it everywhere.
          </EmptyState>
        ) : groups.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-3">Nothing matches “{filter}”.</p>
        ) : (
          groups.map((g) => {
            const open = q ? true : !collapsed[g.kind];
            return (
              <section key={g.kind}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setCollapsed((c) => ({ ...c, [g.kind]: !c[g.kind] }))}
                  className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase hover:text-ink-2 coarse:py-2.5"
                >
                  <Icon name={open ? 'chevronDown' : 'chevronRight'} size="0.9rem" />
                  <span className="flex-1">{kindPlural(g.kind)}</span>
                  <span className="font-normal tabular-nums">{g.items.length}</span>
                </button>
                {open &&
                  g.items.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => openTab('entity', e.id)}
                      className={cx(
                        'flex w-full items-center gap-2 py-1 pr-3 pl-6 text-left coarse:py-2.5',
                        e.id === activeId ? 'bg-accent-soft/70' : 'hover:bg-paper-3/70',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cx('size-2.5 shrink-0 rounded-full', !e.color && 'border border-line-strong')}
                        style={e.color ? { background: e.color } : undefined}
                      />
                      <span className="min-w-0 flex-1 truncate">{e.name || 'Untitled'}</span>
                      {(counts[e.id] ?? 0) > 0 && <span className="shrink-0 text-xs text-ink-3 tabular-nums" title="Mentions">{counts[e.id]}</span>}
                    </button>
                  ))}
              </section>
            );
          })
        )}
      </div>

      {all.length === 0 && (
        <div className="shrink-0 border-t border-line p-2">
          <Menu items={addItems}>{(p) => <Button {...p} variant="primary" icon="plus" className="w-full">Add an entity</Button>}</Menu>
        </div>
      )}
    </div>
  );
}
