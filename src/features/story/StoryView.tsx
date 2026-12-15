import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { openTab, updateStory, useProject } from '@/core/store';
import type { Id, StoryGraph, StoryNodeKind } from '@/core/types';
import { Button, EmptyState, Icon, IconButton, Menu, Popover, cx, useIsMobile, useIsTouch, type MenuItem } from '@/ui';
import { traceEnding } from './analysis';
import { addNodeAfter, addNodeAt, connect, deleteEdge, deleteNode } from './actions';
import Inspector from './Inspector';
import { M, computeLayout, fitView, laneIndexAt, rowAt, type MapLayout } from './layout';
import MapWorld, { type ConnectLine, type DragState } from './MapWorld';
import { nodeTitle } from './model';
import { addEdge, addNode, moveNode, nextFreeRow, tidyRows } from './ops';
import PlayThrough from './PlayThrough';
import { focusNode, select, setConnectFrom, setTrace, useAnalysis, useStory, useStoryUi } from './uiState';

/** The story map: one lane per ending, rows down the page. */
export default function StoryView() {
  const g = useStory();
  if (!g) {
    return (
      <EmptyState icon="story" title="This project has no branching story">
        Story maps belong to branching projects. Start one from the home screen.
      </EmptyState>
    );
  }
  return <StoryMap g={g} />;
}

type View = { x: number; y: number; zoom: number };
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2;
/** Height in px kept clear at the top for the lane headers. */
const HEADER = 34;

type Gesture =
  | { type: 'pan'; sx: number; sy: number; vx: number; vy: number; moved: boolean; edgeId: Id | null }
  | { type: 'pinch'; dist: number; zoom: number; wx: number; wy: number }
  | { type: 'node'; id: Id; sx: number; sy: number; startWorldX: number; moved: boolean }
  | { type: 'connect'; fromId: Id; sx: number; sy: number; moved: boolean };

function StoryMap({ g }: { g: StoryGraph }) {
  const mobile = useIsMobile();
  const touch = useIsTouch();
  const projectId = useProject((s) => s.manifest?.id ?? null);
  const selectionRaw = useStoryUi((s) => s.selection);
  const traceEndingId = useStoryUi((s) => (s.traceEndingId && g.endings.some((e) => e.id === s.traceEndingId) ? s.traceEndingId : null));
  const connectFrom = useStoryUi((s) => s.connectFrom);
  const focusSeq = useStoryUi((s) => s.focusSeq);
  const stored = useStoryUi((s) => (s.viewProjectId === projectId ? s.view : null));

  const selection = useMemo(() => {
    if (!selectionRaw) return null;
    const exists = selectionRaw.type === 'node' ? g.nodes.some((n) => n.id === selectionRaw.id) : g.edges.some((e) => e.id === selectionRaw.id);
    return exists ? selectionRaw : null;
  }, [selectionRaw, g.nodes, g.edges]);

  const layout = useMemo(() => computeLayout(g), [g]);
  const analysis = useAnalysis(g);
  const trace = useMemo(() => (traceEndingId ? traceEnding(g, traceEndingId) : null), [g, traceEndingId]);
  const warned = useMemo(() => new Set((g.edges.length ? (analysis?.warnings ?? []) : []).map((w) => w.nodeId).filter((x): x is Id => !!x)), [analysis, g.edges.length]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const view: View = stored ?? { x: 0, y: HEADER, zoom: 1 };
  const viewRef = useRef(view);
  viewRef.current = view;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const setView = useCallback((v: View) => useStoryUi.setState({ view: v, viewProjectId: projectId }), [projectId]);

  const [drag, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const setDrag = (d: DragState | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const [connectLine, setConnectLine] = useState<ConnectLine | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [play, setPlay] = useState<{ from: Id | null } | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(
    (wholeMap: boolean) => {
      const el = containerRef.current;
      if (!el) return;
      const l = layoutRef.current;
      const w = el.clientWidth;
      const h = el.clientHeight - HEADER;
      let v = fitView(l, w, h);
      // A long story does not fit on a screen legibly: show the top at a readable size instead.
      if (!wholeMap && v.zoom < 0.45) {
        const zoom = Math.max(0.45, Math.min(1, w / l.width));
        v = { zoom, x: l.width * zoom <= w ? (w - l.width * zoom) / 2 : 8, y: 0 };
      }
      setView({ ...v, y: v.y + HEADER });
    },
    [setView],
  );

  // First showing of this project's map: fit it.
  useEffect(() => {
    if (!stored && size.w > 0) fit(false);
  }, [stored, size.w, fit]);

  // Bring a node into view when asked (from the panel, a warning, a new node).
  const seenFocus = useRef(0);
  useEffect(() => {
    if (!size.w || focusSeq === seenFocus.current) return;
    seenFocus.current = focusSeq;
    const id = useStoryUi.getState().focusNodeId;
    const box = id ? layoutRef.current.nodes[id] : undefined;
    if (!box) return;
    const v = viewRef.current;
    const left = box.x * v.zoom + v.x;
    const top = box.y * v.zoom + v.y;
    const visible = left >= 8 && top >= HEADER + 4 && left + box.w * v.zoom <= size.w - 8 && top + box.h * v.zoom <= size.h - 8;
    if (visible) return;
    const zoom = Math.max(v.zoom, 0.6);
    setView({ zoom, x: size.w / 2 - (box.x + box.w / 2) * zoom, y: (size.h + HEADER) / 2 - (box.y + box.h / 2) * zoom });
  }, [focusSeq, size, setView, layout]);

  useEffect(() => {
    if (!selection) setSheetOpen(false);
  }, [selection]);

  /* ------------------------------ zoom ------------------------------ */

  const zoomAt = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = clientX == null ? rect.width / 2 : clientX - rect.left;
      const py = clientY == null ? rect.height / 2 : clientY - rect.top;
      const v = viewRef.current;
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom * factor));
      const k = zoom / v.zoom;
      setView({ zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
    },
    [setView],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY); // pinch on a trackpad
      } else if (e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY))) {
        zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); // a mouse wheel
      } else {
        setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }); // two fingers on a trackpad
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt, setView]);

  /* ------------------------------ pointer --------------------------- */

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number; key: string }>({ t: 0, x: 0, y: 0, key: '' });

  const toWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
  };

  const clearLongPress = () => {
    if (longPress.current) clearTimeout(longPress.current);
    longPress.current = null;
  };
  useEffect(() => clearLongPress, []);

  /** True when this tap follows another on the same thing closely enough to be a double tap. */
  const isDoubleTap = (key: string, x: number, y: number) => {
    const now = performance.now();
    const p = lastTap.current;
    const double = p.key === key && now - p.t < 380 && Math.hypot(p.x - x, p.y - y) < 28;
    lastTap.current = double ? { t: 0, x, y, key: '' } : { t: now, x, y, key };
    return double;
  };

  const createAt = (clientX: number, clientY: number, connectFromId?: Id) => {
    const l = layoutRef.current;
    if (!l.lanes.length) return;
    const p = toWorld(clientX, clientY);
    const lane = l.lanes[laneIndexAt(l, p.x)];
    const side = p.x > lane.left + M.laneW; // in the lane's gutter
    const row = rowAt(p.y);
    if (connectFromId) {
      let made: { node: Id; edge: Id | null } | null = null;
      updateStory((d) => {
        const node = addNode(d, { lanes: [lane.id], row, side });
        made = { node: node.id, edge: addEdge(d, connectFromId, node.id)?.id ?? null };
      });
      if (made) select({ type: 'node', id: (made as { node: Id }).node });
    } else {
      addNodeAt(row, [lane.id], 'scene', side);
    }
    if (!touch) setTimeout(() => document.querySelector<HTMLInputElement>('[data-story-title]')?.focus(), 60);
  };

  const tapNode = (id: Id, x: number, y: number) => {
    if (connectFrom && connectFrom !== id) {
      const edgeId = connect(connectFrom, id);
      setConnectFrom(null);
      if (edgeId) select({ type: 'edge', id: edgeId });
      return;
    }
    if (connectFrom) setConnectFrom(null);
    select({ type: 'node', id });
    if (isDoubleTap(id, x, y)) openTab('node', id);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    const el = e.currentTarget;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    if (pointers.current.size === 2) {
      clearLongPress();
      setDrag(null);
      setConnectLine(null);
      const [a, b] = [...pointers.current.values()];
      const mid = toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      gesture.current = { type: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: viewRef.current.zoom, wx: mid.x, wy: mid.y };
      return;
    }
    if (pointers.current.size > 2) return;

    const target = e.target as Element;
    const nodeEl = e.button === 0 ? target.closest<HTMLElement>('[data-node-id]') : null;
    const base = { sx: e.clientX, sy: e.clientY, moved: false };
    if (nodeEl && target.closest('[data-handle]')) {
      gesture.current = { type: 'connect', fromId: nodeEl.dataset.nodeId!, ...base };
    } else if (nodeEl) {
      gesture.current = { type: 'node', id: nodeEl.dataset.nodeId!, startWorldX: toWorld(e.clientX, e.clientY).x, ...base };
    } else {
      const edgeId = target.closest<HTMLElement | SVGElement>('[data-edge-id]')?.getAttribute('data-edge-id') ?? null;
      gesture.current = { type: 'pan', vx: viewRef.current.x, vy: viewRef.current.y, edgeId, ...base };
      if (e.pointerType !== 'mouse' && !edgeId) {
        const { clientX, clientY } = e;
        clearLongPress();
        longPress.current = setTimeout(() => {
          const gs = gesture.current;
          if (gs?.type === 'pan' && !gs.moved) {
            gs.moved = true; // so lifting the finger is not also a tap
            createAt(clientX, clientY);
          }
        }, 550);
      }
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pts = pointers.current;
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gesture.current;
    if (!gs) return;

    if (gs.type === 'pinch') {
      if (pts.size < 2) return;
      const [a, b] = [...pts.values()];
      const rect = containerRef.current!.getBoundingClientRect();
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (gs.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / gs.dist));
      setView({ zoom, x: (a.x + b.x) / 2 - rect.left - gs.wx * zoom, y: (a.y + b.y) / 2 - rect.top - gs.wy * zoom });
      return;
    }

    const dx = e.clientX - gs.sx;
    const dy = e.clientY - gs.sy;
    if (!gs.moved) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 4 : 9)) return;
      gs.moved = true;
      clearLongPress();
    }
    const zoom = viewRef.current.zoom;
    if (gs.type === 'pan') {
      setView({ zoom, x: gs.vx + dx, y: gs.vy + dy });
    } else if (gs.type === 'node') {
      const l = layoutRef.current;
      const box = l.nodes[gs.id];
      if (!box) return;
      const fixedLane = box.kind === 'ending';
      const world = toWorld(e.clientX, e.clientY);
      const first = l.laneById[box.lanes[0]]?.index ?? 0;
      const last = l.laneById[box.lanes[box.lanes.length - 1]]?.index ?? first;
      const wanted = fixedLane ? 0 : laneIndexAt(l, world.x) - laneIndexAt(l, gs.startWorldX);
      const laneDelta = Math.max(-first, Math.min(l.lanes.length - 1 - last, wanted));
      const wy = dy / zoom;
      setDrag({ id: gs.id, dx: fixedLane ? 0 : dx / zoom, dy: wy, row: rowAt(box.y + box.h / 2 + wy), laneDelta });
    } else {
      const world = toWorld(e.clientX, e.clientY);
      setConnectLine({ fromId: gs.fromId, x: world.x, y: world.y });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pts = pointers.current;
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    clearLongPress();
    const gs = gesture.current;
    if (!gs) return;
    if (gs.type === 'pinch') {
      if (pts.size === 0) gesture.current = null;
      return;
    }
    gesture.current = null;
    const cancelled = e.type === 'pointercancel';

    if (gs.type === 'node') {
      const d = dragRef.current;
      setDrag(null);
      if (cancelled) return;
      if (gs.moved && d) updateStory((s) => moveNode(s, d.id, d.row, d.laneDelta));
      else if (!gs.moved) tapNode(gs.id, e.clientX, e.clientY);
    } else if (gs.type === 'connect') {
      setConnectLine(null);
      if (cancelled) return;
      if (!gs.moved) return tapNode(gs.fromId, e.clientX, e.clientY);
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId;
      if (hit && hit !== gs.fromId) {
        const edgeId = connect(gs.fromId, hit);
        if (edgeId) select({ type: 'edge', id: edgeId });
      } else if (!hit && Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) > 40) {
        createAt(e.clientX, e.clientY, gs.fromId); // dropped on empty space: a new scene, connected
      }
    } else if (!gs.moved && !cancelled) {
      if (gs.edgeId) {
        select({ type: 'edge', id: gs.edgeId });
        setConnectFrom(null);
        return;
      }
      if (connectFrom) setConnectFrom(null);
      else if (isDoubleTap('map', e.clientX, e.clientY)) createAt(e.clientX, e.clientY);
      else select(null);
    }
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const v = viewRef.current;
    if (e.key === 'Escape') {
      if (connectFrom) setConnectFrom(null);
      else select(null);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
      e.preventDefault();
      void (selection.type === 'node' ? deleteNode(selection.id) : deleteEdge(selection.id));
    } else if (e.key === 'Enter' && selection?.type === 'node') openTab('node', selection.id);
    else if (e.key === '+' || e.key === '=') zoomAt(1.2);
    else if (e.key === '-') zoomAt(1 / 1.2);
    else if (e.key === '0') fit(true);
    else if (e.key === 'ArrowUp') setView({ ...v, y: v.y + 60 });
    else if (e.key === 'ArrowDown') setView({ ...v, y: v.y - 60 });
    else if (e.key === 'ArrowLeft') setView({ ...v, x: v.x + 60 });
    else if (e.key === 'ArrowRight') setView({ ...v, x: v.x - 60 });
    else return;
    if (e.key.startsWith('Arrow')) e.preventDefault();
  };

  /* ------------------------------ toolbar actions ------------------- */

  const addFromToolbar = (kind: StoryNodeKind, side = false) => {
    const sel = selection?.type === 'node' ? g.nodes.find((n) => n.id === selection.id) : undefined;
    let id: Id | null = null;
    if (sel && sel.kind !== 'ending') id = addNodeAfter(sel.id, kind, { side })?.nodeId ?? null;
    else {
      const lanes = sel ? sel.lanes : g.endings.slice(0, 1).map((x) => x.id);
      updateStory((d) => void (id = addNode(d, { kind, lanes, side, row: side ? 1 : nextFreeRow(d, lanes, 1) }).id));
    }
    if (id) {
      focusNode(id);
      if (!touch) setTimeout(() => document.querySelector<HTMLInputElement>('[data-story-title]')?.focus(), 60);
    }
  };

  const addItems: MenuItem[] = [
    { label: 'Scene', onSelect: () => addFromToolbar('scene') },
    { label: 'Decision', onSelect: () => addFromToolbar('decision') },
    { label: 'Event', onSelect: () => addFromToolbar('event') },
    { label: 'Side branch', separated: true, onSelect: () => addFromToolbar('scene', true) },
  ];

  const selNode = selection?.type === 'node' ? g.nodes.find((n) => n.id === selection.id) : undefined;
  const fresh = g.edges.length === 0 && g.nodes.length <= g.endings.length + 1;
  const hint = fresh
    ? touch
      ? 'Each lane leads to one ending. Press and hold on a lane to add a scene. Select a node and tap Connect to link it to the next.'
      : 'Each lane leads to one ending. Double-click a lane to add a scene. Drag from the dot under a node to connect it to the next.'
    : null;
  const traced = traceEndingId ? g.endings.find((x) => x.id === traceEndingId) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-paper-2 px-1.5 [scrollbar-width:none] coarse:h-12">
        <Menu items={addItems}>
          {(p) => (
            <Button {...p} size="sm" icon="plus" title={selNode ? 'Add a node after the selected one' : 'Add a node'}>
              Add
            </Button>
          )}
        </Menu>
        <Button size="sm" variant="ghost" title="Close up empty rows and separate overlapping nodes" onClick={() => updateStory(tidyRows)}>
          Tidy rows
        </Button>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />
        <TraceSelect g={g} value={traceEndingId} />
        <Warnings g={g} warnings={analysis?.warnings ?? []} />
        <Button size="sm" variant="ghost" icon="play" onClick={() => setPlay({ from: null })}>
          Play through
        </Button>
        <span className="min-w-2 flex-1" />
        <IconButton icon="zoomOut" size="sm" label="Zoom out" onClick={() => zoomAt(1 / 1.25)} />
        <button type="button" title="Actual size" className="w-11 shrink-0 rounded-sm text-center text-xs text-ink-2 tabular-nums hover:bg-paper-3 coarse:h-9" onClick={() => zoomAt(1 / view.zoom)}>
          {Math.round(view.zoom * 100)}%
        </button>
        <IconButton icon="zoomIn" size="sm" label="Zoom in" onClick={() => zoomAt(1.25)} />
        <Button size="sm" variant="ghost" title="Show the whole map" onClick={() => fit(true)}>
          Fit
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-hidden bg-paper-2">
          <div
            ref={containerRef}
            tabIndex={0}
            role="application"
            aria-label="Story map"
            className={cx('absolute inset-0 touch-none overflow-hidden outline-none', connectFrom ? 'cursor-crosshair' : drag ? 'cursor-grabbing' : 'cursor-default')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, transformOrigin: '0 0', width: layout.width, height: layout.height }}>
              <MapWorld g={g} layout={layout} analysis={analysis} trace={trace} traceEndingId={traceEndingId} selection={selection} drag={drag} connectLine={connectLine} connectFrom={connectFrom} warned={warned} touch={touch} hint={hint} />
            </div>
          </div>

          <LaneHeaders layout={layout} view={view} traceEndingId={traceEndingId} />

          {(connectFrom || traced) && (
            <div className="pointer-events-none absolute inset-x-0 top-10 flex justify-center px-2">
              <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-lg border border-line-strong bg-paper py-1 pr-1 pl-3 text-[0.8125rem] shadow-pop">
                {connectFrom ? (
                  <>
                    <span className="truncate">{touch ? 'Tap' : 'Click'} the node this leads to</span>
                    <Button size="sm" variant="ghost" onClick={() => setConnectFrom(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: traced!.color }} />
                    <span className="truncate">{trace?.connected ? `Paths to ${traced!.name || 'this ending'}` : `No path to ${traced!.name || 'this ending'} yet. Showing its lane.`}</span>
                    <Button size="sm" variant="ghost" onClick={() => setTrace(null)}>
                      Show all
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {mobile && selection && !sheetOpen && !connectFrom && (
            <div className="absolute inset-x-2 bottom-2 flex items-center gap-1 rounded-lg border border-line-strong bg-paper py-1 pr-1 pl-3 shadow-pop">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{selNode ? nodeTitle(selNode) : 'Connection'}</span>
              <Button size="sm" icon="edit" onClick={() => setSheetOpen(true)}>
                Edit
              </Button>
              {selNode && selNode.kind !== 'ending' && <IconButton icon="link" label="Connect to another node" onClick={() => setConnectFrom(selNode.id)} />}
              {selNode && <IconButton icon="dialog" label="Open script" onClick={() => openTab('node', selNode.id)} />}
              <IconButton icon="close" label="Deselect" onClick={() => select(null)} />
            </div>
          )}

          {mobile && selection && sheetOpen && (
            <div className="absolute inset-x-0 bottom-0 z-20 flex max-h-[70%] flex-col rounded-t-xl border-t border-line-strong bg-paper-2 shadow-pop">
              <Inspector selection={selection} analysis={analysis} onClose={() => setSheetOpen(false)} onPlayFrom={(id) => setPlay({ from: id })} />
            </div>
          )}
        </div>

        {!mobile && selection && (
          <aside className="flex w-76 shrink-0 flex-col border-l border-line bg-paper-2">
            <Inspector selection={selection} analysis={analysis} onClose={() => select(null)} onPlayFrom={(id) => setPlay({ from: id })} />
          </aside>
        )}
      </div>

      {play && <PlayThrough fromNodeId={play.from} onClose={() => setPlay(null)} />}
    </div>
  );
}

/** Ending names pinned along the top; they follow the lanes as the map moves. */
function LaneHeaders({ layout, view, traceEndingId }: { layout: MapLayout; view: View; traceEndingId: Id | null }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden border-b border-line bg-paper-2/92" style={{ height: HEADER }}>
      {layout.lanes.map((lane) => {
        const w = M.laneW * view.zoom;
        const on = traceEndingId === lane.id;
        return (
          <button
            key={lane.id}
            type="button"
            title={on ? 'Show all endings' : `Trace the paths to ${lane.name || 'this ending'}`}
            aria-pressed={on}
            onClick={() => setTrace(on ? null : lane.id)}
            className={cx('pointer-events-auto absolute top-0 flex h-full items-center justify-center gap-1.5 px-1 text-[0.8125rem] font-medium', traceEndingId && !on ? 'text-ink-3 opacity-60' : 'text-ink')}
            style={{ left: view.x + (lane.x - M.laneW / 2) * view.zoom, width: w }}
          >
            <span className="absolute inset-x-1 top-0 h-[3px] rounded-b-xs" style={{ background: lane.color }} />
            {w >= 56 ? <span className="truncate">{lane.name || 'Unnamed ending'}</span> : <span className="size-2 rounded-full" style={{ background: lane.color }} />}
            {on && <Icon name="eye" size="0.9rem" className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

function TraceSelect({ g, value }: { g: StoryGraph; value: Id | null }) {
  return (
    <select
      aria-label="Trace an ending"
      title="Dim everything that is not on a path to one ending"
      value={value ?? ''}
      onChange={(e) => setTrace(e.target.value || null)}
      className={cx('h-7 max-w-36 shrink-0 rounded-md border bg-paper px-1.5 text-[0.8125rem] focus:outline-none coarse:h-9', value ? 'border-accent text-ink' : 'border-line-strong text-ink-2')}
    >
      <option value="">Trace: all endings</option>
      {g.endings.map((e) => (
        <option key={e.id} value={e.id}>
          Trace: {e.name || 'Unnamed ending'}
        </option>
      ))}
    </select>
  );
}

function Warnings({ g, warnings }: { g: StoryGraph; warnings: { id: string; nodeId: Id | null; message: string }[] }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const unwired = g.edges.length === 0;
  const count = unwired ? 0 : warnings.length;
  return (
    <>
      <Button ref={setAnchor} size="sm" variant="ghost" icon={count ? 'warning' : 'check'} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={count ? 'text-ochre' : undefined}>
        <span className="text-ink-2">{count ? `${count} ${count === 1 ? 'warning' : 'warnings'}` : 'Checks'}</span>
      </Button>
      <Popover anchor={anchor} open={open} onClose={close} className="w-88">
        {unwired ? (
          <p className="p-3 text-sm text-ink-2">Nothing is connected yet. Once nodes are connected, this lists endings that cannot be reached, nodes that lead nowhere and options without a target.</p>
        ) : count === 0 ? (
          <p className="p-3 text-sm text-ink-2">No problems found. Every ending can be reached from the start and every node leads somewhere.</p>
        ) : (
          <ul className="p-1">
            {warnings.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  disabled={!w.nodeId}
                  onClick={() => {
                    if (w.nodeId) focusNode(w.nodeId);
                    close();
                  }}
                  className="flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-left text-[0.8125rem] text-ink hover:bg-paper-3 disabled:hover:bg-transparent coarse:py-2.5"
                >
                  <Icon name="warning" size="0.95rem" className="mt-0.5 shrink-0 text-ochre" />
                  <span>{w.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Popover>
    </>
  );
}
