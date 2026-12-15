import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import type { Draft } from 'immer';
import { addMedia, getProject, openTab, updateBoard, useProject } from '@/core/store';
import type { Board, BoardItem, Id, MediaAsset, ProjectRef } from '@/core/types';
import { pickMedia, recordAudio } from '@/features/media';
import { cx, toast, toastError, useIsMobile, useIsTouch } from '@/ui';
import { BoardApiContext, INTERACTIVE, type BoardApi } from './context';
import {
  clampZoom,
  connectorGeometry,
  fitView,
  inflate,
  intersects,
  polylineHit,
  rectFromPoints,
  resizeRect,
  simplify,
  smoothPath,
  toBoard,
  unionRects,
  visibleRect,
  zoomAt,
  type Corner,
  type Rect,
  type Vec,
  type View,
} from './geometry';
import { History, snapshotOf, type Snapshot } from './history';
import { ItemView } from './items/ItemView';
import { ConnectPreview, ConnectorsLayer, Marquee, SelectionOverlay, StrokesLayer, strokeInfo } from './layers';
import { bringToFront, cloneSelection, moveIds, newConnectorId, newItemId, newStrokeId, removeIds, sendToBack, topZ } from './ops';
import { DEFAULT_NOTE_COLOR, INKS, MIN_SIZE, PEN_WIDTHS, SIZES } from './palette';
import { RefPicker } from './RefPicker';
import { SelectionBar } from './SelectionBar';
import { PenOptions, TOOL_KEYS, Toolbar, type InsertKind, type Tool } from './Toolbar';

/** A thought board: an infinite, pannable, zoomable surface of notes, drawings and media. */
export default function BoardView({ boardId }: { boardId: string }) {
  const exists = useProject((s) => !!s.boards[boardId]);
  if (!exists) return <div className="flex flex-1 items-center justify-center p-8 text-sm text-ink-3">This board no longer exists.</div>;
  return <BoardCanvas key={boardId} boardId={boardId} />;
}

/* ------------------------------------------------------------------ */

type Live =
  | { kind: 'move'; ids: Set<Id>; dx: number; dy: number }
  | { kind: 'resize'; id: Id; rect: Rect }
  | { kind: 'marquee'; rect: Rect }
  | { kind: 'draw'; d: string }
  | { kind: 'erase'; ids: Set<Id> }
  | { kind: 'connect'; from: Id; pt: Vec; target: Id | null }
  | null;

type Gesture =
  | { k: 'none' }
  | { k: 'pan'; sx: number; sy: number; view: View }
  | { k: 'pinch'; dist: number; mid: Vec; view: View }
  | { k: 'move'; ids: Set<Id>; start: Vec }
  | { k: 'resize'; id: Id; corner: Corner; start: Rect; startPt: Vec; aspect?: number; rect?: Rect }
  | { k: 'marquee'; start: Vec; base: Set<Id> }
  | { k: 'draw'; pts: number[] }
  | { k: 'erase'; ids: Set<Id>; last: Vec }
  | { k: 'connect'; from: Id; target: Id | null }
  | { k: 'pending' };

interface Down {
  pos: Vec;
  board: Vec;
  touch: boolean;
  moved: boolean;
  /** What was under the pointer: an item id, a connector id, or null for empty space. */
  key: string | null;
  shift: boolean;
}

const EMPTY = new Set<Id>();
const r1 = (v: number) => Math.round(v);
const isEditable = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function BoardCanvas({ boardId }: { boardId: Id }) {
  const board = useProject((s) => s.boards[boardId])!;
  const mobile = useIsMobile();
  const touchUi = useIsTouch();

  /* ----------------------------- state ---------------------------- */

  const [view, setViewState] = useState<View>(() => ({ ...board.view }));
  const viewRef = useRef(view);
  const setView = useCallback((v: View) => {
    viewRef.current = v;
    setViewState(v);
  }, []);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tool, setToolState] = useState<Tool>('select');
  const [pen, setPen] = useState({ color: INKS[0], width: PEN_WIDTHS[1] });
  const [selection, setSelection] = useState<Set<Id>>(EMPTY);
  const [editingId, setEditingId] = useState<Id | null>(null);
  const [live, setLive] = useState<Live>(null);
  const [connectFrom, setConnectFrom] = useState<Id | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const history = useRef(new History(50));
  const noteColor = useRef<string | null>(DEFAULT_NOTE_COLOR);

  const rootRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);

  const setTool = useCallback((t: Tool) => {
    setToolState(t);
    setConnectFrom(null);
  }, []);

  /* ----------------------------- changes -------------------------- */

  const current = () => getProject().boards[boardId];

  const commit = useCallback(
    (fn: (b: Draft<Board>) => void) => {
      const b = getProject().boards[boardId];
      if (!b) return;
      history.current.push(snapshotOf(b));
      updateBoard(boardId, fn);
      bump();
    },
    [boardId],
  );

  const restore = (s: Snapshot | null) => {
    if (!s) return;
    updateBoard(boardId, (d) => {
      d.items = s.items as typeof d.items;
      d.strokes = s.strokes as typeof d.strokes;
      d.connectors = s.connectors as typeof d.connectors;
    });
    editRef.current = null;
    setEditingId(null);
    const ids = new Set([...s.items.map((i) => i.id), ...s.strokes.map((x) => x.id), ...s.connectors.map((c) => c.id)]);
    setSelection((sel) => new Set([...sel].filter((id) => ids.has(id))));
    bump();
  };
  const undo = () => {
    const b = current();
    if (b) restore(history.current.undo(snapshotOf(b)));
  };
  const redo = () => {
    const b = current();
    if (b) restore(history.current.redo(snapshotOf(b)));
  };

  /* ----------------------------- editing -------------------------- */

  const editRef = useRef<{ id: Id; hStart: number; pushed: boolean } | null>(null);

  const startEditing = (id: Id, justCreated = false) => {
    const it = current()?.items.find((i) => i.id === id);
    if (!it && !current()?.connectors.some((c) => c.id === id)) return;
    editRef.current = { id, hStart: it?.h ?? 0, pushed: justCreated };
    flushSync(() => {
      setEditingId(id);
      setSelection(new Set([id]));
    });
  };

  const stopEditing = useCallback(() => {
    const e = editRef.current;
    editRef.current = null;
    setEditingId(null);
    if (!e) return;
    const it = getProject().boards[boardId]?.items.find((i) => i.id === e.id);
    // A bare text item with nothing in it would be invisible: drop it.
    if (it && it.type === 'text' && !it.text?.trim()) {
      updateBoard(boardId, (d) => removeIds(d, new Set([it.id])));
      setSelection(EMPTY);
    }
  }, [boardId]);

  const api = useMemo<BoardApi>(
    () => ({
      setText(id, text, needH) {
        const b = getProject().boards[boardId];
        const e = editRef.current;
        if (!b) return;
        if (e && e.id === id && !e.pushed) {
          history.current.push(snapshotOf(b));
          e.pushed = true;
          bump();
        }
        updateBoard(boardId, (d) => {
          const it = d.items.find((i) => i.id === id);
          if (!it) return;
          it.text = text;
          if (needH != null) it.h = it.type === 'text' ? Math.max(SIZES.text.h, Math.ceil(needH)) : Math.max(e?.hStart ?? it.h, Math.ceil(needH));
        });
      },
      stopEditing,
      openRef: (ref: ProjectRef) => openTab(ref.kind, ref.id),
    }),
    [boardId, stopEditing],
  );

  const setLabelRef = useRef<(id: Id, label: string) => void>(() => {});
  const onLabel = useCallback((id: Id, label: string) => setLabelRef.current(id, label), []);
  const setLabel = (setLabelRef.current = (id: Id, label: string) => {
    setEditingId(null);
    editRef.current = null;
    const c = current()?.connectors.find((x) => x.id === id);
    const next = label.trim();
    if (c && (c.label ?? '') !== next)
      commit((d) => {
        const x = d.connectors.find((k) => k.id === id);
        if (x) {
          if (next) x.label = next;
          else delete x.label;
        }
      });
  });

  /* ----------------------------- adding --------------------------- */

  const viewCenter = (): Vec => toBoard(viewRef.current, size.w / 2, size.h / 2);

  const addItem = (partial: Omit<BoardItem, 'id' | 'z'>): Id => {
    const id = newItemId();
    commit((d) => void d.items.push({ ...partial, id, z: topZ(d) + 1 } as BoardItem));
    setSelection(new Set([id]));
    return id;
  };

  const addTextItem = (type: 'note' | 'text', p: Vec, text = '') => {
    const sz = SIZES[type];
    const id = addItem({
      type,
      x: r1(p.x - (type === 'note' ? sz.w / 2 : 8)),
      y: r1(p.y - (type === 'note' ? sz.h / 2 : sz.h / 2)),
      w: sz.w,
      h: sz.h,
      text,
      ...(type === 'note' && noteColor.current ? { color: noteColor.current } : {}),
    });
    if (!text) startEditing(id, true);
    return id;
  };

  const placeImage = (asset: MediaAsset, p: Vec) => {
    let w = asset.width ?? 240;
    let h = asset.height ?? 180;
    const s = Math.min(1, SIZES.imageMax / Math.max(w, h));
    w = r1(w * s);
    h = r1(h * s);
    addItem({ type: 'image', mediaId: asset.id, x: r1(p.x - w / 2), y: r1(p.y - h / 2), w, h });
  };

  const placeAudio = (asset: MediaAsset, p: Vec, title: string) => {
    const { w, h } = SIZES.audio;
    addItem({ type: 'audio', mediaId: asset.id, text: title, x: r1(p.x - w / 2), y: r1(p.y - h / 2), w, h });
  };

  const placeRef = (ref: ProjectRef, p: Vec) => {
    const { w, h } = SIZES.ref;
    addItem({ type: 'ref', ref, x: r1(p.x - w / 2), y: r1(p.y - h / 2), w, h });
  };

  const baseName = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, '') || 'Audio';

  const insertFiles = async (files: File[], at: Vec) => {
    let p = at;
    let skipped = 0;
    for (const f of files) {
      const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('audio/') ? 'audio' : null;
      if (!kind) {
        skipped++;
        continue;
      }
      try {
        const asset = await addMedia(f, f.name || (kind === 'image' ? 'image' : 'audio'));
        if (kind === 'image') placeImage(asset, p);
        else placeAudio(asset, p, baseName(f.name));
        p = { x: p.x + 28, y: p.y + 28 };
      } catch (err) {
        toastError(err);
      }
    }
    if (skipped) toast(skipped === 1 ? 'That file is not an image or audio, so it was left out.' : `${skipped} files are not images or audio and were left out.`);
  };

  const onInsert = (kind: InsertKind) => {
    const at = viewCenter();
    setTool('select');
    if (kind === 'ref') return setPickerOpen(true);
    const run = async () => {
      if (kind === 'image') {
        const a = await pickMedia('image');
        if (a) placeImage(a, at);
      } else if (kind === 'audio') {
        const a = await pickMedia('audio');
        if (a) placeAudio(a, at, baseName(a.name));
      } else {
        const a = await recordAudio();
        if (a) placeAudio(a, at, `Recording ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      }
    };
    run().catch(toastError);
  };

  /* ----------------------------- selection ops -------------------- */

  const deleteSelection = () => {
    if (!selection.size) return;
    const ids = selection;
    commit((d) => removeIds(d, ids));
    setSelection(EMPTY);
  };

  const duplicateSelection = () => {
    const b = current();
    if (!b || !selection.size) return;
    const c = cloneSelection(b, selection, 24, 24);
    if (!c.ids.size) return;
    commit((d) => {
      d.items.push(...c.items);
      d.strokes.push(...c.strokes);
      d.connectors.push(...c.connectors);
    });
    setSelection(c.ids);
  };

  const nudge = (dx: number, dy: number) => {
    if (!selection.size) return;
    const ids = selection;
    commit((d) => moveIds(d, ids, dx, dy));
  };

  /* ----------------------------- view ----------------------------- */

  const zoomBy = (f: number) => setView(zoomAt(viewRef.current, viewRef.current.zoom * f, size.w / 2, size.h / 2));
  const actualSize = () => setView(zoomAt(viewRef.current, 1, size.w / 2, size.h / 2));
  const fit = () => {
    const b = current();
    if (!b) return;
    const box = unionRects([...b.items, ...b.strokes.map((s) => strokeInfo(s).bounds)]);
    if (!box) return setView({ x: size.w / 2, y: size.h / 2, zoom: 1 });
    setView(fitView(box, size.w, size.h, mobile ? 24 : 48));
  };

  // Persist the view a moment after it stops changing.
  useEffect(() => {
    const t = setTimeout(() => {
      const b = getProject().boards[boardId];
      if (b && (b.view.x !== r1(view.x) || b.view.y !== r1(view.y) || b.view.zoom !== view.zoom)) {
        updateBoard(boardId, (d) => void (d.view = { x: r1(view.x), y: r1(view.y), zoom: Math.round(view.zoom * 1000) / 1000 }));
      }
    }, 600);
    return () => clearTimeout(t);
  }, [view, boardId]);
  useEffect(
    () => () => {
      const v = viewRef.current;
      const b = getProject().boards[boardId];
      if (b && (b.view.x !== r1(v.x) || b.view.y !== r1(v.y) || b.view.zoom !== v.zoom)) updateBoard(boardId, (d) => void (d.view = { x: r1(v.x), y: r1(v.y), zoom: v.zoom }));
    },
    [boardId],
  );

  // A board that has never been viewed: put its origin in the middle, or show what is on it.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current || !size.w || !size.h) return;
    placed.current = true;
    const v = viewRef.current;
    if (v.x !== 0 || v.y !== 0 || v.zoom !== 1) return;
    if (board.items.length || board.strokes.length) fit();
    else setView({ x: Math.round(size.w / 2), y: Math.round(size.h / 2), zoom: 1 });
  });

  useLayoutEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  /* ----------------------------- derived -------------------------- */

  const sorted = useMemo(() => [...board.items].sort((a, b) => a.z - b.z), [board.items]);

  const rects = useMemo(() => {
    const m = new Map<Id, Rect>();
    for (const i of board.items) {
      if (live?.kind === 'move' && live.ids.has(i.id)) m.set(i.id, { x: i.x + live.dx, y: i.y + live.dy, w: i.w, h: i.h });
      else if (live?.kind === 'resize' && live.id === i.id) m.set(i.id, live.rect);
      else m.set(i.id, i);
    }
    return m;
  }, [board.items, live]);

  const visible = inflate(visibleRect(view, size.w || 1, size.h || 1), 160 / view.zoom);

  /* ----------------------------- pointer input -------------------- */

  const pointers = useRef(new Map<number, Vec>());
  const gesture = useRef<Gesture>({ k: 'none' });
  const down = useRef<Down | null>(null);
  const lastTap = useRef<{ t: number; pos: Vec; key: string | null } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spaceHeld = useRef(false);
  const lastPointer = useRef<Vec | null>(null);

  const local = (e: { clientX: number; clientY: number }): Vec => {
    const r = surfaceRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const clearLongPress = () => {
    if (longPress.current) clearTimeout(longPress.current);
    longPress.current = null;
  };

  const abortGesture = () => {
    clearLongPress();
    gesture.current = { k: 'none' };
    setLive(null);
  };

  const strokeAt = (p: Vec, radius: number): Id | null => {
    const b = current();
    if (!b) return null;
    for (let i = b.strokes.length - 1; i >= 0; i--) {
      const s = b.strokes[i];
      const r = radius + s.width / 2;
      const info = strokeInfo(s);
      if (p.x < info.bounds.x - r || p.x > info.bounds.x + info.bounds.w + r || p.y < info.bounds.y - r || p.y > info.bounds.y + info.bounds.h + r) continue;
      if (polylineHit(s.points, p.x, p.y, r)) return s.id;
    }
    return null;
  };

  const eraseAlong = (g: Extract<Gesture, { k: 'erase' }>, p: Vec, touch: boolean) => {
    const b = current();
    if (!b) return;
    const radius = (touch ? 14 : 9) / viewRef.current.zoom;
    const dist = Math.hypot(p.x - g.last.x, p.y - g.last.y);
    const steps = Math.max(1, Math.ceil(dist / radius));
    let changed = false;
    for (let k = 1; k <= steps; k++) {
      const q = { x: g.last.x + ((p.x - g.last.x) * k) / steps, y: g.last.y + ((p.y - g.last.y) * k) / steps };
      for (const s of b.strokes) {
        if (g.ids.has(s.id)) continue;
        const r = radius + s.width / 2;
        const bb = strokeInfo(s).bounds;
        if (q.x < bb.x - r || q.x > bb.x + bb.w + r || q.y < bb.y - r || q.y > bb.y + bb.h + r) continue;
        if (polylineHit(s.points, q.x, q.y, r)) {
          g.ids.add(s.id);
          changed = true;
        }
      }
    }
    g.last = p;
    if (changed) setLive({ kind: 'erase', ids: new Set(g.ids) });
  };

  const itemIdAt = (clientX: number, clientY: number): Id | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const host = el?.closest<HTMLElement>('[data-item-id]');
    return host && surfaceRef.current?.contains(host) ? (host.dataset.itemId ?? null) : null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    if (e.button === 2) return;
    // Let text fields, players and buttons inside items work normally.
    if (target.closest(INTERACTIVE)) return;
    e.preventDefault();
    if (document.activeElement !== surfaceRef.current) surfaceRef.current?.focus({ preventScroll: true });
    if (editRef.current) stopEditing();
    surfaceRef.current?.setPointerCapture(e.pointerId);

    const pos = local(e);
    pointers.current.set(e.pointerId, pos);

    if (pointers.current.size === 2) {
      // A second finger: whatever the first was doing becomes a pan and pinch.
      abortGesture();
      down.current = null;
      const [a, b] = [...pointers.current.values()];
      gesture.current = { k: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: viewRef.current };
      return;
    }
    if (pointers.current.size > 2) return;

    const v = viewRef.current;
    const bp = toBoard(v, pos.x, pos.y);
    const touch = e.pointerType === 'touch';
    const handle = target.closest<HTMLElement>('[data-handle]');
    const itemEl = target.closest<HTMLElement>('[data-item-id]');
    const connEl = target.closest<HTMLElement>('[data-connector-id]');
    const itemId = itemEl?.dataset.itemId ?? null;
    const connId = connEl?.getAttribute('data-connector-id') ?? null;
    down.current = { pos, board: bp, touch, moved: false, key: itemId ?? connId, shift: e.shiftKey };

    if (tool === 'pan' || e.button === 1 || spaceHeld.current) {
      gesture.current = { k: 'pan', sx: pos.x, sy: pos.y, view: v };
      return;
    }

    if (tool === 'pen') {
      gesture.current = { k: 'draw', pts: [bp.x, bp.y] };
      setLive({ kind: 'draw', d: smoothPath([bp.x, bp.y]) });
      return;
    }
    if (tool === 'eraser') {
      const g: Gesture = { k: 'erase', ids: new Set(), last: bp };
      gesture.current = g;
      eraseAlong(g, bp, touch);
      return;
    }
    if (tool === 'connector') {
      if (itemId) {
        gesture.current = { k: 'connect', from: itemId, target: null };
      } else {
        gesture.current = { k: 'pan', sx: pos.x, sy: pos.y, view: v };
      }
      return;
    }

    // Select, note and text tools.
    if (handle && selection.size === 1) {
      const id = [...selection][0];
      const it = current()?.items.find((i) => i.id === id);
      if (it) {
        gesture.current = { k: 'resize', id, corner: handle.dataset.handle as Corner, start: { x: it.x, y: it.y, w: it.w, h: it.h }, startPt: bp, aspect: it.type === 'image' ? it.w / it.h : undefined };
        return;
      }
    }
    if (itemId) {
      let ids = selection;
      if (e.shiftKey) {
        ids = new Set(selection);
        if (ids.has(itemId)) {
          ids.delete(itemId);
          setSelection(ids);
          gesture.current = { k: 'none' };
          return;
        }
        ids.add(itemId);
        setSelection(ids);
      } else if (!selection.has(itemId)) {
        ids = new Set([itemId]);
        setSelection(ids);
      }
      gesture.current = { k: 'move', ids, start: bp };
      return;
    }
    if (connId) {
      if (e.shiftKey) {
        const ids = new Set(selection);
        if (ids.has(connId)) ids.delete(connId);
        else ids.add(connId);
        setSelection(ids);
      } else setSelection(new Set([connId]));
      gesture.current = { k: 'none' };
      return;
    }
    if (tool === 'select') {
      const sid = strokeAt(bp, (touch ? 10 : 5) / v.zoom);
      if (sid) {
        let ids = selection;
        if (e.shiftKey) {
          ids = new Set(selection);
          if (ids.has(sid)) ids.delete(sid);
          else ids.add(sid);
        } else if (!selection.has(sid)) ids = new Set([sid]);
        setSelection(ids);
        gesture.current = ids.has(sid) ? { k: 'move', ids, start: bp } : { k: 'none' };
        return;
      }
      if (!touch) {
        const base = e.shiftKey ? selection : EMPTY;
        if (!e.shiftKey) setSelection(EMPTY);
        gesture.current = { k: 'marquee', start: bp, base };
        return;
      }
    }
    // Touch on empty space (select tool), or the note and text tools: a tap,
    // a pan if the finger moves, or a long press to add a note.
    setSelection(EMPTY);
    gesture.current = { k: 'pending' };
    if (touch && tool === 'select') {
      longPress.current = setTimeout(() => {
        longPress.current = null;
        if (gesture.current.k !== 'pending' || !down.current || down.current.moved) return;
        gesture.current = { k: 'none' };
        down.current = null;
        navigator.vibrate?.(8);
        addTextItem('note', bp);
      }, 520);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pos = local(e);
    lastPointer.current = toBoard(viewRef.current, pos.x, pos.y);
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, pos);
    const g = gesture.current;

    if (g.k === 'pinch') {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoom = clampZoom(g.view.zoom * (dist / g.dist));
      const anchor = toBoard(g.view, g.mid.x, g.mid.y);
      setView({ zoom, x: mid.x - anchor.x * zoom, y: mid.y - anchor.y * zoom });
      return;
    }

    const d = down.current;
    if (!d) return;
    if (!d.moved && Math.hypot(pos.x - d.pos.x, pos.y - d.pos.y) > (d.touch ? 8 : 3)) {
      d.moved = true;
      clearLongPress();
    }
    const v = viewRef.current;
    const bp = toBoard(v, pos.x, pos.y);

    switch (g.k) {
      case 'pending':
        if (d.moved) {
          gesture.current = { k: 'pan', sx: d.pos.x, sy: d.pos.y, view: v };
          setView({ ...v, x: v.x + pos.x - d.pos.x, y: v.y + pos.y - d.pos.y });
        }
        return;
      case 'pan':
        setView({ ...g.view, x: g.view.x + pos.x - g.sx, y: g.view.y + pos.y - g.sy });
        return;
      case 'move':
        if (d.moved) setLive({ kind: 'move', ids: g.ids, dx: bp.x - g.start.x, dy: bp.y - g.start.y });
        return;
      case 'resize': {
        if (!d.moved) return;
        const it = current()?.items.find((i) => i.id === g.id);
        const minH = it?.type === 'audio' ? 72 : it?.type === 'ref' ? 48 : MIN_SIZE.h;
        g.rect = resizeRect(g.start, g.corner, bp.x - g.startPt.x, bp.y - g.startPt.y, MIN_SIZE.w, minH, g.aspect);
        setLive({ kind: 'resize', id: g.id, rect: g.rect });
        return;
      }
      case 'marquee':
        if (d.moved) setLive({ kind: 'marquee', rect: rectFromPoints(g.start, bp) });
        return;
      case 'draw': {
        const n = g.pts.length;
        if (Math.hypot(bp.x - g.pts[n - 2], bp.y - g.pts[n - 1]) * v.zoom < 1.5) return;
        g.pts.push(bp.x, bp.y);
        setLive({ kind: 'draw', d: smoothPath(g.pts) });
        return;
      }
      case 'erase':
        eraseAlong(g, bp, d.touch);
        return;
      case 'connect': {
        if (!d.moved) return;
        const t = itemIdAt(e.clientX, e.clientY);
        g.target = t && t !== g.from ? t : null;
        setLive({ kind: 'connect', from: g.from, pt: bp, target: g.target });
        return;
      }
    }
  };

  const finish = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g.k === 'pinch') {
      if (pointers.current.size < 2) gesture.current = { k: 'none' };
      down.current = null;
      return;
    }
    clearLongPress();
    const d = down.current;
    down.current = null;
    gesture.current = { k: 'none' };
    if (cancelled || !d) {
      setLive(null);
      return;
    }
    const pos = local(e);
    const bp = toBoard(viewRef.current, pos.x, pos.y);

    switch (g.k) {
      case 'move':
        setLive(null);
        if (d.moved) {
          const dx = bp.x - g.start.x;
          const dy = bp.y - g.start.y;
          if (dx || dy) commit((b) => moveIds(b, g.ids, dx, dy));
        }
        break;
      case 'resize':
        setLive(null);
        if (d.moved && g.rect) {
          const r = g.rect;
          commit((b) => {
            const it = b.items.find((i) => i.id === g.id);
            if (it) Object.assign(it, { x: r1(r.x), y: r1(r.y), w: r1(r.w), h: r1(r.h) });
          });
        }
        break;
      case 'marquee': {
        setLive(null);
        if (!d.moved) break;
        const box = rectFromPoints(g.start, bp);
        const b = current();
        if (!b) break;
        const ids = new Set(g.base);
        for (const i of b.items) if (intersects(box, i)) ids.add(i.id);
        for (const s of b.strokes) if (intersects(box, strokeInfo(s).bounds)) ids.add(s.id);
        setSelection(ids);
        break;
      }
      case 'draw': {
        setLive(null);
        const pts = simplify(g.pts, 0.8 / viewRef.current.zoom);
        const id = newStrokeId();
        commit((b) => void b.strokes.push({ id, points: pts, color: pen.color, width: pen.width }));
        break;
      }
      case 'erase':
        setLive(null);
        if (g.ids.size) commit((b) => removeIds(b, g.ids));
        break;
      case 'connect':
        setLive(null);
        if (d.moved && g.target) connect(g.from, g.target);
        break;
      default:
        setLive(null);
    }

    if (!d.moved) onTap(d, bp);
  };

  const connect = (from: Id, to: Id) => {
    const b = current();
    if (!b || from === to) return;
    if (b.connectors.some((c) => (c.from === from && c.to === to) || (c.from === to && c.to === from))) {
      toast('Those two are already connected.');
      return;
    }
    const id = newConnectorId();
    commit((d) => void d.connectors.push({ id, from, to }));
    setSelection(new Set([id]));
  };

  const onTap = (d: Down, bp: Vec) => {
    const now = performance.now();
    const lt = lastTap.current;
    const isDouble = !!lt && now - lt.t < 380 && Math.hypot(lt.pos.x - d.pos.x, lt.pos.y - d.pos.y) < (d.touch ? 28 : 8) && lt.key === d.key;
    lastTap.current = isDouble ? null : { t: now, pos: d.pos, key: d.key };
    const b = current();
    if (!b) return;
    const item = d.key ? b.items.find((i) => i.id === d.key) : undefined;
    const conn = d.key && !item ? b.connectors.find((c) => c.id === d.key) : undefined;

    if (tool === 'connector') {
      if (!item) return setConnectFrom(null);
      if (connectFrom && connectFrom !== item.id) {
        connect(connectFrom, item.id);
        setConnectFrom(null);
      } else setConnectFrom(connectFrom === item.id ? null : item.id);
      return;
    }
    if (tool === 'pen' || tool === 'eraser' || tool === 'pan') return;

    if (!isDouble) {
      if ((tool === 'note' || tool === 'text') && !d.key) {
        addTextItem(tool, bp);
        setToolState('select');
        return;
      }
      // A plain click on one of several selected items selects just that one.
      if (d.key && !d.shift && selection.size > 1 && selection.has(d.key)) setSelection(new Set([d.key]));
      return;
    }

    if (item) {
      if (item.type === 'note' || item.type === 'text' || item.type === 'audio') startEditing(item.id);
      else if (item.type === 'ref' && item.ref && refExists(item.ref)) api.openRef(item.ref);
    } else if (conn) {
      startEditing(conn.id);
    } else if (!d.key) {
      addTextItem('note', bp);
    }
  };

  /* ----------------------------- wheel / safari gestures ---------- */

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest?.('[data-interactive], textarea')) {
        const t = e.target as HTMLElement;
        if (t.scrollHeight > t.clientHeight) return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const v = viewRef.current;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
      if (e.ctrlKey || e.metaKey) {
        setView(zoomAt(v, v.zoom * Math.exp(-e.deltaY * unit * 0.0025), sx, sy));
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        setView({ ...v, x: v.x - dx * unit, y: v.y - dy * unit });
      }
    };
    // Safari on macOS sends trackpad pinches as gesture events.
    let gStart: { zoom: number; v: View } | null = null;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gStart = { zoom: viewRef.current.zoom, v: viewRef.current };
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as Event & { scale: number; clientX: number; clientY: number };
      if (!gStart) return;
      const r = el.getBoundingClientRect();
      setView(zoomAt(viewRef.current, gStart.zoom * ge.scale, ge.clientX - r.left, ge.clientY - r.top));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
    };
  }, [setView]);

  /* ----------------------------- keyboard and clipboard ----------- */

  const ours = (target: EventTarget | null) => {
    if (isEditable(target)) return false;
    if (document.querySelector('[role="dialog"]')) return false;
    const a = document.activeElement;
    return !a || a === document.body || !!rootRef.current?.contains(a);
  };

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (e.type === 'keyup') {
      if (e.key === ' ') spaceHeld.current = false;
      return;
    }
    if (e.defaultPrevented || !ours(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && k === 'y') {
      e.preventDefault();
      redo();
    } else if (mod && k === 'd') {
      e.preventDefault();
      duplicateSelection();
    } else if (mod && k === 'a') {
      e.preventDefault();
      const b = current();
      if (b) setSelection(new Set([...b.items.map((i) => i.id), ...b.strokes.map((s) => s.id)]));
    } else if (mod && (k === '=' || k === '+')) {
      e.preventDefault();
      zoomBy(1.25);
    } else if (mod && k === '-') {
      e.preventDefault();
      zoomBy(0.8);
    } else if (mod && k === '0') {
      e.preventDefault();
      actualSize();
    } else if (e.shiftKey && e.code === 'Digit1') {
      e.preventDefault();
      fit();
    } else if (k === 'delete' || k === 'backspace') {
      if (selection.size) {
        e.preventDefault();
        deleteSelection();
      }
    } else if (k === 'escape') {
      setSelection(EMPTY);
      setConnectFrom(null);
      if (tool !== 'select') setTool('select');
    } else if (k.startsWith('arrow') && selection.size) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      nudge(k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0);
    } else if (k === 'enter' && selection.size === 1) {
      const id = [...selection][0];
      const it = current()?.items.find((i) => i.id === id);
      if (it && (it.type === 'note' || it.type === 'text' || it.type === 'audio')) {
        e.preventDefault();
        startEditing(id);
      }
    } else if (k === ' ' && !mod) {
      e.preventDefault();
      spaceHeld.current = true;
    } else if (!mod && !e.altKey && TOOL_KEYS[k]) {
      setTool(TOOL_KEYS[k]);
    }
  };

  const pasteHandler = useRef<(e: ClipboardEvent) => void>(() => {});
  pasteHandler.current = (e: ClipboardEvent) => {
    if (!ours(e.target) || !e.clipboardData) return;
    const at = lastPointer.current && intersects(visibleRect(viewRef.current, size.w, size.h), { ...lastPointer.current, w: 0, h: 0 }) ? lastPointer.current : viewCenter();
    const files = [...e.clipboardData.files];
    if (files.length) {
      e.preventDefault();
      void insertFiles(files, at);
      return;
    }
    const text = e.clipboardData.getData('text/plain');
    if (text.trim()) {
      e.preventDefault();
      const id = addTextItem('note', at, text.trim());
      // Fit the height to the pasted text once it has been laid out.
      requestAnimationFrame(() => {
        const el = surfaceRef.current?.querySelector<HTMLElement>(`[data-text-for="${id}"]`);
        if (el && el.scrollHeight > el.clientHeight) updateBoard(boardId, (d) => {
          const it = d.items.find((i) => i.id === id);
          if (it) it.h = Math.min(800, el.scrollHeight + 2);
        });
      });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e);
    const onPaste = (e: ClipboardEvent) => pasteHandler.current(e);
    const onBlur = () => (spaceHeld.current = false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('paste', onPaste);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => () => clearLongPress(), []);

  /* ----------------------------- selection bar -------------------- */

  const refExists = (ref: ProjectRef) => {
    const s = getProject();
    return ref.kind === 'page' ? !!s.pages[ref.id] : ref.kind === 'entity' ? !!s.entities[ref.id] : ref.kind === 'board' ? !!s.boards[ref.id] : !!s.story?.nodes.some((n) => n.id === ref.id);
  };

  const selItems = board.items.filter((i) => selection.has(i.id));
  const selStrokes = board.strokes.filter((s) => selection.has(s.id));
  const selConns = board.connectors.filter((c) => selection.has(c.id));
  const nothingLive = !live || live.kind === 'erase' || live.kind === 'draw';

  let selBox: Rect | null = null;
  if (selection.size && !editingId && nothingLive) {
    const parts: Rect[] = [...selItems.map((i) => rects.get(i.id) ?? i), ...selStrokes.map((s) => strokeInfo(s).bounds)];
    for (const c of selConns) {
      const a = rects.get(c.from);
      const b = rects.get(c.to);
      if (a && b) {
        const m = connectorGeometry(a, b).mid;
        parts.push({ x: m.x - 4, y: m.y - 4, w: 8, h: 8 });
      }
    }
    const u = unionRects(parts);
    if (u) selBox = { x: u.x * view.zoom + view.x, y: u.y * view.zoom + view.y, w: u.w * view.zoom, h: u.h * view.zoom };
  }

  const single = selection.size === 1 ? (selItems[0] ?? null) : null;
  const singleConn = selection.size === 1 ? (selConns[0] ?? null) : null;
  const firstNote = selItems.find((i) => i.type === 'note');
  const inkTarget = selItems.find((i) => i.type === 'text') ?? selStrokes[0] ?? selConns[0];

  /* ----------------------------- render --------------------------- */

  const g = (() => {
    let s = 24 * view.zoom;
    while (s < 12) s *= 2;
    return s;
  })();
  const surfaceStyle: CSSProperties = {
    backgroundImage: 'radial-gradient(circle, color-mix(in srgb, var(--color-line-strong) 75%, transparent) 0.9px, transparent 1.4px)',
    backgroundSize: `${g}px ${g}px`,
    backgroundPosition: `${view.x - g / 2}px ${view.y - g / 2}px`,
  };
  const cursor =
    tool === 'pan' ? (gesture.current.k === 'pan' ? 'cursor-grabbing' : 'cursor-grab') : tool === 'pen' || tool === 'eraser' || tool === 'note' || tool === 'text' ? 'cursor-crosshair' : '';

  const selRects: Rect[] = [];
  for (const i of selItems) selRects.push(rects.get(i.id) ?? i);
  for (const s of selStrokes) {
    if (live?.kind === 'move' && live.ids.has(s.id)) {
      const b = strokeInfo(s).bounds;
      selRects.push({ ...b, x: b.x + live.dx, y: b.y + live.dy });
    } else selRects.push(strokeInfo(s).bounds);
  }
  if (connectFrom && rects.get(connectFrom)) selRects.push(rects.get(connectFrom)!);
  const handleRect = tool === 'select' && single && !editingId && selStrokes.length === 0 ? (rects.get(single.id) ?? null) : null;

  const isEmpty = board.items.length === 0 && board.strokes.length === 0;
  const toolbar = (
    <Toolbar
      compact={mobile}
      tool={tool}
      setTool={setTool}
      onInsert={onInsert}
      canUndo={history.current.canUndo}
      canRedo={history.current.canRedo}
      onUndo={undo}
      onRedo={redo}
      zoom={view.zoom}
      onZoomIn={() => zoomBy(1.25)}
      onZoomOut={() => zoomBy(0.8)}
      onFit={fit}
      onActualSize={actualSize}
    />
  );

  return (
    <BoardApiContext.Provider value={api}>
      <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
        {!mobile && toolbar}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={surfaceRef}
            tabIndex={-1}
            aria-label={`Board ${board.name}`}
            className={cx('absolute inset-0 touch-none overflow-hidden bg-paper outline-none select-none', cursor)}
            style={surfaceStyle}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => finish(e, false)}
            onPointerCancel={(e) => finish(e, true)}
            onPointerLeave={() => !pointers.current.size && (lastPointer.current = null)}
            onContextMenu={(e) => {
              if (!(e.target as Element).closest('textarea, input')) e.preventDefault();
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }
            }}
            onDrop={(e) => {
              const files = [...e.dataTransfer.files];
              if (!files.length) return;
              e.preventDefault();
              const p = local(e);
              void insertFiles(files, toBoard(viewRef.current, p.x, p.y));
            }}
          >
            <div className="absolute top-0 left-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
              <ConnectorsLayer connectors={board.connectors} rects={rects} selection={selection} editingId={editingId} onLabel={onLabel} />
              {sorted.map((i) => {
                const r = rects.get(i.id)!;
                if (!selection.has(i.id) && editingId !== i.id && !intersects(r, visible)) return null;
                return <ItemView key={i.id} item={i} x={r.x} y={r.y} w={r.w} h={r.h} editing={editingId === i.id} />;
              })}
              <StrokesLayer
                strokes={board.strokes}
                visible={visible}
                hidden={live?.kind === 'erase' ? live.ids : null}
                moving={live?.kind === 'move' ? live : null}
                selection={selection}
                live={live?.kind === 'draw' ? { d: live.d, color: pen.color, width: pen.width } : null}
              />
              <SelectionOverlay rects={selRects} handlesFor={handleRect} zoom={view.zoom} touch={touchUi} />
              {live?.kind === 'marquee' && <Marquee rect={live.rect} zoom={view.zoom} />}
              {live?.kind === 'connect' && rects.get(live.from) && <ConnectPreview from={rects.get(live.from)!} to={live.pt} target={live.target ? (rects.get(live.target) ?? null) : null} />}
            </div>
          </div>

          {isEmpty && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-ink-3">
              {touchUi ? 'Press and hold to add a note' : 'Double-click anywhere to add a note'}
            </div>
          )}

          {tool === 'connector' && (
            <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2">
              <span className="rounded-md border border-line bg-paper/95 px-2.5 py-1 text-xs text-ink-2 shadow-raised">
                {connectFrom ? 'Now choose the item to connect to' : touchUi ? 'Tap an item, then another to connect them' : 'Drag from one item to another, or click both'}
              </span>
            </div>
          )}

          {tool === 'pen' && (
            <div className={cx('absolute flex justify-center', mobile ? 'inset-x-0 bottom-2 px-2' : 'top-2 left-2')}>
              <PenOptions color={pen.color} width={pen.width} onColor={(color) => setPen((p) => ({ ...p, color }))} onWidth={(width) => setPen((p) => ({ ...p, width }))} />
            </div>
          )}

          {selBox && (
            <SelectionBar
              box={selBox}
              containerW={size.w}
              containerH={size.h}
              hasNotes={!!firstNote}
              hasInk={!!inkTarget}
              current={firstNote ? (firstNote.color ?? null) : (inkTarget?.color ?? INKS[0])}
              canEdit={!!(single && (single.type === 'note' || single.type === 'text' || single.type === 'audio')) || !!singleConn}
              editLabel={singleConn ? 'Edit label' : single?.type === 'audio' ? 'Edit title' : 'Edit text'}
              canOpen={!!(single?.type === 'ref' && single.ref && refExists(single.ref))}
              canArrange={selItems.length > 0}
              canDuplicate={selItems.length + selStrokes.length > 0}
              onNoteColor={(c) => {
                noteColor.current = c;
                const ids = selection;
                commit((b) => {
                  for (const i of b.items)
                    if (ids.has(i.id) && i.type === 'note') {
                      if (c) i.color = c;
                      else delete i.color;
                    }
                });
              }}
              onInk={(c) => {
                const ids = selection;
                commit((b) => {
                  for (const i of b.items) if (ids.has(i.id) && i.type === 'text') i.color = c;
                  for (const s of b.strokes) if (ids.has(s.id)) s.color = c;
                  for (const x of b.connectors) if (ids.has(x.id)) x.color = c;
                });
              }}
              onEdit={() => (singleConn ? startEditing(singleConn.id) : single && startEditing(single.id))}
              onOpen={() => single?.ref && api.openRef(single.ref)}
              onFront={() => {
                const ids = selection;
                commit((b) => bringToFront(b, ids));
              }}
              onBack={() => {
                const ids = selection;
                commit((b) => sendToBack(b, ids));
              }}
              onDuplicate={duplicateSelection}
              onDelete={deleteSelection}
            />
          )}
        </div>
        {mobile && toolbar}
        <RefPicker
          open={pickerOpen}
          boardId={boardId}
          onClose={() => setPickerOpen(false)}
          onPick={(ref) => {
            setPickerOpen(false);
            placeRef(ref, viewCenter());
          }}
        />
      </div>
    </BoardApiContext.Provider>
  );
}
