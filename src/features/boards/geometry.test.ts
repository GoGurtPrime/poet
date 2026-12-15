import { describe, expect, it } from 'vitest';
import { connectorGeometry, edgePoint, fitView, intersects, polylineHit, resizeRect, simplify, smoothPath, toBoard, toScreen, zoomAt } from './geometry';

describe('view transforms', () => {
  it('round-trips board and screen points', () => {
    const v = { x: 30, y: -12, zoom: 1.75 };
    const s = toScreen(v, 100, 40);
    const b = toBoard(v, s.x, s.y);
    expect(b.x).toBeCloseTo(100);
    expect(b.y).toBeCloseTo(40);
  });

  it('keeps the point under the pointer when zooming', () => {
    const v = { x: 10, y: 20, zoom: 1 };
    const before = toBoard(v, 200, 150);
    const next = zoomAt(v, 2, 200, 150);
    const after = toBoard(next, 200, 150);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.zoom).toBe(2);
  });

  it('clamps zoom', () => {
    expect(zoomAt({ x: 0, y: 0, zoom: 1 }, 100, 0, 0).zoom).toBe(4);
    expect(zoomAt({ x: 0, y: 0, zoom: 1 }, 0.0001, 0, 0).zoom).toBe(0.1);
  });

  it('fits a rectangle in the middle', () => {
    const v = fitView({ x: 0, y: 0, w: 100, h: 100 }, 400, 400, 0, 10);
    expect(v.zoom).toBe(4);
    const c = toScreen(v, 50, 50);
    expect(c.x).toBeCloseTo(200);
    expect(c.y).toBeCloseTo(200);
  });
});

describe('rectangles', () => {
  it('detects intersection', () => {
    expect(intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(intersects({ x: 0, y: 0, w: 10, h: 10 }, { x: 11, y: 0, w: 5, h: 5 })).toBe(false);
  });

  it('resizes from a corner keeping the opposite corner', () => {
    const r = resizeRect({ x: 10, y: 10, w: 100, h: 50 }, 'nw', -10, -10, 20, 20);
    expect(r).toEqual({ x: 0, y: 0, w: 110, h: 60 });
  });

  it('keeps the aspect ratio when asked', () => {
    const r = resizeRect({ x: 0, y: 0, w: 200, h: 100 }, 'se', 100, 0, 20, 20, 2);
    expect(r.w / r.h).toBeCloseTo(2);
    expect(r.w).toBeCloseTo(300);
  });

  it('respects minimum sizes', () => {
    const r = resizeRect({ x: 0, y: 0, w: 100, h: 100 }, 'se', -500, -500, 40, 30);
    expect(r.w).toBe(40);
    expect(r.h).toBe(30);
  });
});

describe('strokes', () => {
  it('simplifies a straight line to its ends', () => {
    const pts = [0, 0, 1, 0.01, 2, -0.01, 3, 0, 4, 0];
    expect(simplify(pts, 0.5)).toEqual([0, 0, 4, 0]);
  });

  it('keeps corners', () => {
    const pts = [0, 0, 5, 0, 10, 0, 10, 5, 10, 10];
    expect(simplify(pts, 0.5)).toEqual([0, 0, 10, 0, 10, 10]);
  });

  it('builds a path for one, two and many points', () => {
    expect(smoothPath([1, 2])).toMatch(/^M1 2/);
    expect(smoothPath([0, 0, 10, 10])).toBe('M0 0L10 10');
    expect(smoothPath([0, 0, 10, 0, 10, 10])).toContain('Q');
  });

  it('hits a polyline within the radius', () => {
    const pts = [0, 0, 100, 0];
    expect(polylineHit(pts, 50, 3, 4)).toBe(true);
    expect(polylineHit(pts, 50, 6, 4)).toBe(false);
  });
});

describe('connectors', () => {
  it('leaves a box on the side facing the target', () => {
    const { p, n } = edgePoint({ x: 0, y: 0, w: 100, h: 50 }, { x: 500, y: 25 });
    expect(p).toEqual({ x: 100, y: 25 });
    expect(n).toEqual({ x: 1, y: 0 });
  });

  it('produces a path, arrow and midpoint', () => {
    const g = connectorGeometry({ x: 0, y: 0, w: 100, h: 50 }, { x: 300, y: 0, w: 100, h: 50 });
    expect(g.d.startsWith('M100 25C')).toBe(true);
    expect(g.arrow.startsWith('300,25')).toBe(true);
    expect(g.mid.x).toBeGreaterThan(100);
    expect(g.mid.x).toBeLessThan(300);
  });
});
