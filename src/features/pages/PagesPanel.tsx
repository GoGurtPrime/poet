import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { PROJECT_TYPES } from '@/core/projectTypes';
import { createPage, deletePage, duplicatePage, openTab, updateManifest, updatePage, useProject } from '@/core/store';
import type { Id, Page } from '@/core/types';
import { Button, EmptyState, Icon, IconButton, Menu, PanelHeader, confirm, cx, type MenuItem } from '@/ui';
import { blockEnd, clampDepths, depthChanges, pageWords, reorder, shiftBlock, siblingTarget, type Row } from './logic';

const NO_PAGES: Id[] = [];

interface DragState {
  id: Id;
  block: Id[];
  /** The page the dragged block would land in front of; null = at the end. */
  before: Id | null;
}

export default function PagesPanel() {
  const type = useProject((s) => s.manifest?.type ?? 'novel');
  const order = useProject((s) => s.manifest?.pageOrder ?? NO_PAGES);
  const pages = useProject((s) => s.pages);
  const entities = useProject((s) => s.entities);
  const activePageId = useProject((s) => (s.activeTabId?.startsWith('page:') ? s.activeTabId.slice(5) : null));
  const noun = PROJECT_TYPES[type].pageNoun;

  const rows: Row[] = useMemo(() => order.filter((id) => pages[id]).map((id) => ({ id, depth: pages[id].depth })), [order, pages]);
  const totalWords = useMemo(() => rows.reduce((n, r) => n + pageWords(pages[r.id], entities), 0), [rows, pages, entities]);

  const [renaming, setRenaming] = useState<Id | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowEls = useRef(new Map<Id, HTMLElement>());
  const lastY = useRef(0);

  /** Write a new arrangement (order and depths) to the project. */
  const apply = useCallback((next: Row[]) => {
    const prev = rowsRef.current;
    if (next.length === prev.length && next.every((r, i) => r.id === prev[i].id)) {
      /* order unchanged */
    } else {
      const ids = next.map((r) => r.id);
      updateManifest((m) => {
        const extra = m.pageOrder.filter((id) => !ids.includes(id));
        m.pageOrder = [...ids, ...extra];
      });
    }
    const changes = depthChanges(prev, next);
    for (const [id, depth] of Object.entries(changes)) updatePage(id, { depth });
  }, []);

  /* ---------------------------- dragging ---------------------------- */

  const locate = useCallback((y: number, block: Id[]): Id | null => {
    for (const r of rowsRef.current) {
      if (block.includes(r.id)) continue;
      const el = rowEls.current.get(r.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y < rect.top + rect.height / 2) return r.id;
    }
    return null;
  }, []);

  const startDrag = (e: ReactPointerEvent, id: Id) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const i = rows.findIndex((r) => r.id === id);
    const end = blockEnd(rows, i);
    const block = rows.slice(i, end).map((r) => r.id);
    lastY.current = e.clientY;
    setDrag({ id, block, before: rows[end]?.id ?? null });
  };

  const dragging = drag?.id ?? null;
  useEffect(() => {
    if (!dragging) return;
    const update = () => {
      const d = dragRef.current;
      if (!d) return;
      const before = locate(lastY.current, d.block);
      if (before !== d.before) setDrag({ ...d, before });
    };
    const move = (e: PointerEvent) => {
      lastY.current = e.clientY;
      update();
    };
    const finish = (commit: boolean) => {
      const d = dragRef.current;
      setDrag(null);
      if (commit && d) apply(reorder(rowsRef.current, d.id, d.before));
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const key = (e: KeyboardEvent | globalThis.KeyboardEvent) => e.key === 'Escape' && finish(false);
    const tick = window.setInterval(() => {
      const box = scrollRef.current;
      if (!box) return;
      const r = box.getBoundingClientRect();
      const edge = 36;
      if (lastY.current < r.top + edge) box.scrollTop -= 10;
      else if (lastY.current > r.bottom - edge) box.scrollTop += 10;
      else return;
      update();
    }, 30);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key as any);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key as any);
    };
  }, [dragging, locate, apply]);

  /* ----------------------------- actions ---------------------------- */

  const addAtEnd = () => {
    const p = createPage();
    openTab('page', p.id);
  };

  const addRelative = (id: Id, nested: boolean) => {
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) return;
    const end = blockEnd(rows, i);
    const depth = Math.min(2, rows[i].depth + (nested ? 1 : 0)) as Page['depth'];
    const p = createPage({ afterId: rows[end - 1].id, depth });
    openTab('page', p.id);
  };

  const duplicate = (id: Id) => {
    const p = duplicatePage(id);
    if (p) openTab('page', p.id);
  };

  const move = (id: Id, dir: 'up' | 'down') => {
    const target = siblingTarget(rows, id, dir);
    if (target !== undefined) apply(reorder(rows, id, target));
  };

  const shift = (id: Id, delta: 1 | -1) => {
    const next = shiftBlock(rows, id, delta);
    if (next) apply(next);
  };

  const remove = async (id: Id) => {
    const page = pages[id];
    const i = rows.findIndex((r) => r.id === id);
    const nested = i >= 0 ? blockEnd(rows, i) - i - 1 : 0;
    const ok = await confirm({
      title: `Delete "${page.title || 'Untitled'}"?`,
      message: nested ? `Its text is deleted. The ${nested} nested ${nested === 1 ? noun.one.toLowerCase() : noun.many.toLowerCase()} below it stay.` : 'Its text is deleted. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const before = rowsRef.current;
    deletePage(id);
    const after = clampDepths(before.filter((r) => r.id !== id));
    for (const [pid, depth] of Object.entries(depthChanges(before.filter((r) => r.id !== id), after))) updatePage(pid, { depth });
  };

  const commitRename = (id: Id, value: string | null) => {
    setRenaming(null);
    if (value == null) return;
    const title = value.trim();
    if (title && title !== pages[id]?.title) updatePage(id, { title });
  };

  const menuFor = (id: Id): MenuItem[] => {
    const page = pages[id];
    const i = rows.findIndex((r) => r.id === id);
    const depth = rows[i]?.depth ?? 0;
    return [
      { label: 'Rename', icon: 'edit', onSelect: () => setRenaming(id) },
      { label: `Add ${noun.one.toLowerCase()} below`, icon: 'plus', onSelect: () => addRelative(id, false) },
      { label: 'Add nested', icon: 'plus', disabled: depth >= 2, onSelect: () => addRelative(id, true) },
      { label: 'Duplicate', icon: 'copy', onSelect: () => duplicate(id) },
      { label: 'Move up', icon: 'arrowUp', separated: true, disabled: siblingTarget(rows, id, 'up') === undefined, onSelect: () => move(id, 'up') },
      { label: 'Move down', icon: 'arrowDown', disabled: siblingTarget(rows, id, 'down') === undefined, onSelect: () => move(id, 'down') },
      { label: 'Indent', icon: 'indent', disabled: !shiftBlock(rows, id, 1), onSelect: () => shift(id, 1) },
      { label: 'Outdent', icon: 'outdent', disabled: !shiftBlock(rows, id, -1), onSelect: () => shift(id, -1) },
      {
        label: 'Exclude from export',
        separated: true,
        checked: !!page.excludeFromExport,
        onSelect: () => updatePage(id, { excludeFromExport: !page.excludeFromExport }),
      },
      { label: 'Delete', icon: 'trash', danger: true, separated: true, onSelect: () => void remove(id) },
    ];
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title={noun.many}>
        <IconButton icon="plus" label={`Add ${noun.one.toLowerCase()}`} onClick={addAtEnd} />
      </PanelHeader>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto py-1">
        {rows.length === 0 ? (
          <EmptyState icon="pages" title={`No ${noun.many.toLowerCase()} yet`} action={<Button variant="primary" icon="plus" onClick={addAtEnd}>Add {noun.one.toLowerCase()}</Button>} />
        ) : (
          <div role="list" aria-label={noun.many}>
            {rows.map((r) => {
              const page = pages[r.id];
              const isDragged = !!drag && drag.block.includes(r.id);
              return (
                <div
                  key={r.id}
                  role="listitem"
                  ref={(el) => {
                    if (el) rowEls.current.set(r.id, el);
                    else rowEls.current.delete(r.id);
                  }}
                  onKeyDown={(e: KeyboardEvent) => {
                    if (e.key === 'F2' && !renaming) {
                      e.preventDefault();
                      setRenaming(r.id);
                    }
                  }}
                  className={cx(
                    'group relative flex items-center gap-0.5 pr-1 coarse:min-h-11',
                    r.id === activePageId ? 'bg-accent-soft/70' : 'hover:bg-paper-3/70',
                    isDragged && 'opacity-40',
                  )}
                  style={{ paddingLeft: `${0.25 + r.depth * 1.1}rem` }}
                >
                  {drag && drag.before === r.id && !isDragged && <DropLine />}
                  <button
                    type="button"
                    aria-label={`Drag ${page.title || 'page'} to reorder`}
                    title="Drag to reorder"
                    onPointerDown={(e) => startDrag(e, r.id)}
                    className="flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-ink-3 hover:text-ink-2 active:cursor-grabbing coarse:size-9"
                  >
                    <Icon name="drag" size="1rem" />
                  </button>

                  {renaming === r.id ? (
                    <RenameInput initial={page.title} onDone={(v) => commitRename(r.id, v)} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openTab('page', r.id)}
                      onDoubleClick={() => setRenaming(r.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left coarse:py-2"
                    >
                      <span className={cx('min-w-0 flex-1 truncate', r.depth === 0 ? 'font-medium' : 'text-ink-2', page.excludeFromExport && 'text-ink-3')}>{page.title || 'Untitled'}</span>
                      {page.excludeFromExport && (
                        <span title="Left out of exports" className="shrink-0 text-ink-3">
                          <Icon name="eyeOff" size="0.9rem" />
                          <span className="sr-only">Left out of exports</span>
                        </span>
                      )}
                      <span className="shrink-0 text-xs text-ink-3 tabular-nums">{pageWords(page, entities).toLocaleString()}</span>
                    </button>
                  )}

                  <Menu items={menuFor(r.id)} align="end">
                    {(p) => <IconButton {...p} icon="more" label={`Actions for ${page.title || 'page'}`} size="sm" />}
                  </Menu>
                </div>
              );
            })}
            {drag && drag.before === null && (
              <div className="relative h-0">
                <DropLine />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line px-3 py-2 text-xs text-ink-3 tabular-nums">
        {totalWords.toLocaleString()} {totalWords === 1 ? 'word' : 'words'} in {rows.length} {rows.length === 1 ? noun.one.toLowerCase() : noun.many.toLowerCase()}
      </div>
    </div>
  );
}

function DropLine() {
  return <div className="pointer-events-none absolute inset-x-1 -top-px z-10 h-0.5 rounded-full bg-accent" />;
}

function RenameInput({ initial, onDone }: { initial: string; onDone(value: string | null): void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      ref={ref}
      value={value}
      aria-label="Title"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value);
        else if (e.key === 'Escape') {
          e.stopPropagation();
          finish(null);
        }
      }}
      className="h-7 min-w-0 flex-1 rounded-sm border border-accent bg-paper px-1.5 text-sm text-ink focus:outline-none coarse:h-9 coarse:text-base"
    />
  );
}
