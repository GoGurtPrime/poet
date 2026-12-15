/**
 * Pure geometry for thought boards. No React, no DOM.
 *
 * Board coordinates are unitless; 1 unit = 1 CSS px at zoom 1. The view maps a
 * board point to the screen (relative to the surface's top-left corner) as
 *   screen = board * zoom + (view.x, view.y)
 */

export interface Vec {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const clampZoom = (z: number) => clamp(z, MIN_ZOOM, MAX_ZOOM);

export const toBoard = (v: View, sx: number, sy: number): Vec => ({ x: (sx - v.x) / v.zoom, y: (sy - v.y) / v.zoom });
export const toScreen = (v: View, bx: number, by: number): Vec => ({ x: bx * v.zoom + v.x, y: by * v.zoom + v.y });

/** Zoom to `zoom`, keeping the board point under screen point (sx, sy) where it is. */
export function zoomAt(v: View, zoom: number, sx: number, sy: number): View {
  const z = clampZoom(zoom);
  const b = toBoard(v, sx, sy);
  return { zoom: z, x: sx - b.x * z, y: sy - b.y * z };
}

/** The board rectangle visible in a surface of the given size. */
export function visibleRect(v: View, width: number, height: number): Rect {
  return { x: -v.x / v.zoom, y: -v.y / v.zoom, w: width / v.zoom, h: height / v.zoom };
}

/** A view that shows `r` centred in a surface of the given size, with padding in screen px. */
export function fitView(r: Rect, width: number, height: number, pad = 48, maxZoom = 1.5): View {
  const zw = (width - pad * 2) / Math.max(r.w, 1);
  const zh = (height - pad * 2) / Math.max(r.h, 1);
  const zoom = clampZoom(Math.min(zw, zh, maxZoom));
  return { zoom, x: width / 2 - (r.x + r.w / 2) * zoom, y: height / 2 - (r.y + r.h / 2) * zoom };
}

/* ----------------------------- rectangles ------------------------- */

export function rectFromPoints(a: Vec, b: Vec): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

export function containsPoint(r: Rect, p: Vec, slop = 0): boolean {
  return p.x >= r.x - slop && p.x <= r.x + r.w + slop && p.y >= r.y - slop && p.y <= r.y + r.h + slop;
}

export function inflate(r: Rect, d: number): Rect {
  return { x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 };
}

/** Smallest rectangle around all of `rects`, or null when there are none. */
export function unionRects(rects: Iterable<Rect>): Rect | null {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export type Corner = 'nw' | 'ne' | 'sw' | 'se';

/**
 * Resize `start` by dragging `corner` by (dx, dy). Keeps the opposite corner in
 * place. With `aspect` (w / h) the result keeps that ratio.
 */
export function resizeRect(start: Rect, corner: Corner, dx: number, dy: number, minW: number, minH: number, aspect?: number): Rect {
  const west = corner === 'nw' || corner === 'sw';
  const north = corner === 'nw' || corner === 'ne';
  let w = Math.max(minW, start.w + (west ? -dx : dx));
  let h = Math.max(minH, start.h + (north ? -dy : dy));
  if (aspect && aspect > 0) {
    // Follow whichever axis moved further, relative to the size.
    if (w / start.w > h / start.h) h = w / aspect;
    else w = h * aspect;
    if (w < minW) {
      w = minW;
      h = w / aspect;
    }
    if (h < minH) {
      h = minH;
      w = h * aspect;
    }
  }
  return { x: west ? start.x + start.w - w : start.x, y: north ? start.y + start.h - h : start.y, w, h };
}

/* ----------------------------- strokes ---------------------------- */

/** Distance from p to the segment a–b. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return Math.sqrt(cx * cx + cy * cy);
}

/** Bounding box of flattened points [x0, y0, x1, y1, ...]. */
export function pointsBounds(pts: number[]): Rect {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Whether a polyline passes within `radius` of p. */
export function polylineHit(pts: number[], px: number, py: number, radius: number): boolean {
  if (pts.length === 2) return Math.hypot(pts[0] - px, pts[1] - py) <= radius;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    if (distToSegment(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= radius) return true;
  }
  return false;
}

/**
 * Ramer–Douglas–Peucker simplification of flattened points. Keeps the first
 * and last point; drops points closer than `tolerance` to the simplified line.
 */
export function simplify(pts: number[], tolerance: number): number[] {
  const n = pts.length / 2;
  if (n <= 2) return pts.slice();
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = -1;
    let idx = -1;
    const ax = pts[a * 2],
      ay = pts[a * 2 + 1],
      bx = pts[b * 2],
      by = pts[b * 2 + 1];
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(pts[i * 2], pts[i * 2 + 1], ax, ay, bx, by);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > tolerance) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(round2(pts[i * 2]), round2(pts[i * 2 + 1]));
  return out;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * A smooth SVG path through flattened points: quadratic curves whose control
 * points are the input points and whose ends are the midpoints between them.
 */
export function smoothPath(pts: number[]): string {
  const n = pts.length / 2;
  if (n === 0) return '';
  const f = (v: number) => String(Math.round(v * 10) / 10);
  if (n === 1) return `M${f(pts[0])} ${f(pts[1])}l0.01 0`;
  if (n === 2) return `M${f(pts[0])} ${f(pts[1])}L${f(pts[2])} ${f(pts[3])}`;
  let d = `M${f(pts[0])} ${f(pts[1])}`;
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 2],
      y = pts[i * 2 + 1];
    const mx = (x + pts[i * 2 + 2]) / 2,
      my = (y + pts[i * 2 + 3]) / 2;
    d += `Q${f(x)} ${f(y)} ${f(mx)} ${f(my)}`;
  }
  d += `L${f(pts[(n - 1) * 2])} ${f(pts[(n - 1) * 2 + 1])}`;
  return d;
}

export function translatePoints(pts: number[], dx: number, dy: number): number[] {
  const out = new Array<number>(pts.length);
  for (let i = 0; i < pts.length; i += 2) {
    out[i] = round2(pts[i] + dx);
    out[i + 1] = round2(pts[i + 1] + dy);
  }
  return out;
}

/* ----------------------------- connectors ------------------------- */

const center = (r: Rect): Vec => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Where the ray from the centre of r towards `toward` leaves r, and the outward side normal. */
export function edgePoint(r: Rect, toward: Vec): { p: Vec; n: Vec } {
  const c = center(r);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return { p: c, n: { x: 0, y: -1 } };
  const hw = r.w / 2 || 0.0001;
  const hh = r.h / 2 || 0.0001;
  // Scale so the ray hits the box boundary.
  const tx = dx ? hw / Math.abs(dx) : Infinity;
  const ty = dy ? hh / Math.abs(dy) : Infinity;
  if (tx < ty) return { p: { x: c.x + dx * tx, y: c.y + dy * tx }, n: { x: Math.sign(dx), y: 0 } };
  return { p: { x: c.x + dx * ty, y: c.y + dy * ty }, n: { x: 0, y: Math.sign(dy) } };
}

export interface ConnectorGeometry {
  /** SVG path of the curve, ending at the base of the arrowhead. */
  d: string;
  /** Arrowhead polygon points. */
  arrow: string;
  /** Midpoint of the curve, for the label. */
  mid: Vec;
}

const bez = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
};

/** A curved arrow from the edge of `a` to the edge of `b`. */
export function connectorGeometry(a: Rect, b: Rect, arrowSize = 10): ConnectorGeometry {
  const s = edgePoint(a, center(b));
  const e = edgePoint(b, center(a));
  const len = Math.hypot(e.p.x - s.p.x, e.p.y - s.p.y);
  const k = Math.min(len * 0.4, 140);
  const c1 = { x: s.p.x + s.n.x * k, y: s.p.y + s.n.y * k };
  const c2 = { x: e.p.x + e.n.x * k, y: e.p.y + e.n.y * k };
  // Arrow direction: from the second control point into the end point.
  let ux = e.p.x - c2.x;
  let uy = e.p.y - c2.y;
  const ul = Math.hypot(ux, uy);
  if (ul < 0.001) {
    ux = e.p.x - s.p.x;
    uy = e.p.y - s.p.y;
  }
  const l = Math.hypot(ux, uy) || 1;
  ux /= l;
  uy /= l;
  const base = { x: e.p.x - ux * arrowSize, y: e.p.y - uy * arrowSize };
  const wing = arrowSize * 0.5;
  const arrow = `${e.p.x},${e.p.y} ${base.x - uy * wing},${base.y + ux * wing} ${base.x + uy * wing},${base.y - ux * wing}`;
  const f = (v: number) => Math.round(v * 10) / 10;
  const d = `M${f(s.p.x)} ${f(s.p.y)}C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(base.x)} ${f(base.y)}`;
  const mid = { x: bez(s.p.x, c1.x, c2.x, e.p.x, 0.5), y: bez(s.p.y, c1.y, c2.y, e.p.y, 0.5) };
  return { d, arrow, mid };
}
