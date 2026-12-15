import type { Draft } from 'immer';
import { newId } from '@/core/ids';
import type { Board, BoardConnector, BoardItem, BoardStroke, Id } from '@/core/types';
import { translatePoints } from './geometry';

/** Changes to a board, written as immer recipes. */

type B = Draft<Board>;

export const newItemId = () => newId('bi');
export const newStrokeId = () => newId('bs');
export const newConnectorId = () => newId('bc');

export const topZ = (b: Board | B) => b.items.reduce((m, i) => Math.max(m, i.z), 0);
export const bottomZ = (b: Board | B) => b.items.reduce((m, i) => Math.min(m, i.z), 0);

/** Remove items, strokes and connectors by id, and connectors left without an end. */
export function removeIds(b: B, ids: Set<Id>) {
  b.items = b.items.filter((i) => !ids.has(i.id));
  b.strokes = b.strokes.filter((s) => !ids.has(s.id));
  const live = new Set(b.items.map((i) => i.id));
  b.connectors = b.connectors.filter((c) => !ids.has(c.id) && live.has(c.from) && live.has(c.to));
}

export function moveIds(b: B, ids: Set<Id>, dx: number, dy: number) {
  const r = (v: number) => Math.round(v * 10) / 10;
  for (const i of b.items) {
    if (ids.has(i.id)) {
      i.x = r(i.x + dx);
      i.y = r(i.y + dy);
    }
  }
  for (const s of b.strokes) if (ids.has(s.id)) s.points = translatePoints(s.points, dx, dy);
}

/**
 * Copies of the given items and strokes, offset by (dx, dy), plus copies of
 * the connectors that join two copied items. Returns the records and new ids.
 */
export function cloneSelection(board: Board, ids: Set<Id>, dx: number, dy: number) {
  const map = new Map<Id, Id>();
  let z = topZ(board);
  const items: BoardItem[] = board.items
    .filter((i) => ids.has(i.id))
    .sort((a, b) => a.z - b.z)
    .map((i) => {
      const id = newItemId();
      map.set(i.id, id);
      return { ...i, id, x: i.x + dx, y: i.y + dy, z: ++z };
    });
  const strokes: BoardStroke[] = board.strokes
    .filter((s) => ids.has(s.id))
    .map((s) => {
      const id = newStrokeId();
      map.set(s.id, id);
      return { ...s, id, points: translatePoints(s.points, dx, dy) };
    });
  const connectors: BoardConnector[] = board.connectors
    .filter((c) => map.has(c.from) && map.has(c.to))
    .map((c) => ({ ...c, id: newConnectorId(), from: map.get(c.from)!, to: map.get(c.to)! }));
  return { items, strokes, connectors, ids: new Set(map.values()) };
}

export function bringToFront(b: B, ids: Set<Id>) {
  let z = topZ(b);
  for (const i of [...b.items].sort((a, c) => a.z - c.z)) if (ids.has(i.id)) i.z = ++z;
}

export function sendToBack(b: B, ids: Set<Id>) {
  let z = bottomZ(b);
  for (const i of [...b.items].sort((a, c) => c.z - a.z)) if (ids.has(i.id)) i.z = --z;
}
