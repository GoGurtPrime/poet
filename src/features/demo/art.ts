import { svgMedia, type DemoMedia } from './kit';

/**
 * Illustrations for the demo project, drawn as SVG strings in the app's
 * paper-and-ink manner. Lines are given a slight, seeded wobble so they read
 * as hand-drawn and come out the same on every build.
 */

/* ----------------------------- inks ------------------------------- */

const PAPER = '#fdfaf4';
const PAPER_2 = '#f6f0e4';
const SEA = '#e7e6dc';
const INK = '#2a2019';
const BROWN = '#5a483b';
const RED = '#b0554b';
const SAGE = '#6e8262';
const SLATE = '#5d7389';
const OCHRE = '#b98b3f';
const PLUM = '#7d5a78';
const NIGHT = '#2f3e46';
const PALE = '#f2e8cf';
const SERIF = 'Georgia, serif';

/* ----------------------------- pen -------------------------------- */

type Pt = [number, number];

/** A small seeded random source (mulberry32), so drawings are stable. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n1 = (v: number) => String(Math.round(v * 10) / 10);

class Pen {
  private r: () => number;
  constructor(seed: number) {
    this.r = seeded(seed);
  }
  /** Random number in [a, b). */
  rnd(a: number, b: number) {
    return a + (b - a) * this.r();
  }
  /** Nudge a point by up to `j` in each direction. */
  jit([x, y]: Pt, j: number): Pt {
    return [x + this.rnd(-j, j), y + this.rnd(-j, j)];
  }
  /** A smooth path through points (quadratic curves via midpoints), each nudged by `j`. */
  path(points: Pt[], j = 1.5, closed = false): string {
    const pts = points.map((p) => this.jit(p, j));
    if (pts.length < 2) return '';
    if (pts.length === 2) return `M${n1(pts[0][0])} ${n1(pts[0][1])}L${n1(pts[1][0])} ${n1(pts[1][1])}`;
    if (closed) {
      const m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const start = m(pts[pts.length - 1], pts[0]);
      let d = `M${n1(start[0])} ${n1(start[1])}`;
      for (let k = 0; k < pts.length; k++) {
        const c = pts[k];
        const e = m(c, pts[(k + 1) % pts.length]);
        d += `Q${n1(c[0])} ${n1(c[1])} ${n1(e[0])} ${n1(e[1])}`;
      }
      return d + 'Z';
    }
    let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
    for (let k = 1; k < pts.length - 1; k++) {
      const c = pts[k];
      const e: Pt = [(c[0] + pts[k + 1][0]) / 2, (c[1] + pts[k + 1][1]) / 2];
      d += `Q${n1(c[0])} ${n1(c[1])} ${n1(e[0])} ${n1(e[1])}`;
    }
    const last = pts[pts.length - 1];
    return d + `L${n1(last[0])} ${n1(last[1])}`;
  }
  /** Straight segments through points, each nudged by `j`: for frames and corners. */
  poly(points: Pt[], j = 1, closed = false): string {
    const pts = points.map((pt) => this.jit(pt, j));
    return pts.map(([x, y], k) => `${k ? 'L' : 'M'}${n1(x)} ${n1(y)}`).join('') + (closed ? 'Z' : '');
  }
  /** A straight-ish line with a slight belly, as a pen draws it. */
  line(a: Pt, b: Pt, j = 1): string {
    const mid: Pt = [(a[0] + b[0]) / 2 + this.rnd(-j, j), (a[1] + b[1]) / 2 + this.rnd(-j, j)];
    return this.path([a, mid, b], j * 0.5);
  }
  /** A slightly irregular circle. */
  circle(cx: number, cy: number, r: number, j = 1.2, steps = 14): string {
    const pts: Pt[] = [];
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return this.path(pts, j, true);
  }
  /** An irregular ellipse. */
  ellipse(cx: number, cy: number, rx: number, ry: number, j = 1.2, steps = 18): string {
    const pts: Pt[] = [];
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return this.path(pts, j, true);
  }
}

/** Escape text for SVG content. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const stroke = (d: string, color = INK, width = 1.4, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`;
const fill = (d: string, color: string, extra = '') => `<path d="${d}" fill="${color}" stroke="none"${extra ? ' ' + extra : ''}/>`;

function label(x: number, y: number, text: string, o: { size?: number; color?: string; italic?: boolean; anchor?: 'start' | 'middle' | 'end'; spacing?: number; weight?: string; rotate?: number } = {}) {
  const t = o.rotate ? ` transform="rotate(${o.rotate} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-family="${SERIF}" font-size="${o.size ?? 16}" fill="${o.color ?? INK}" text-anchor="${o.anchor ?? 'start'}"${o.italic ? ' font-style="italic"' : ''}${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${t}>${esc(text)}</text>`;
}

const svgOpen = (w: number, h: number, bg: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="0" y="0" width="${w}" height="${h}" fill="${bg}"/>`;

/* ----------------------------- map -------------------------------- */

/** Present coastline, west to east. Land lies below it. */
const COAST: Pt[] = [
  [-10, 300], [40, 292], [90, 286], [130, 270], [170, 246], [205, 214], [228, 182], [246, 160], [268, 158], [284, 178],
  [300, 210], [330, 236], [372, 258], [410, 282], [448, 300], [486, 318], [520, 334], [548, 344], [566, 338], [584, 352],
  [612, 364], [646, 378], [680, 402], [712, 430], [744, 462], [770, 494], [796, 520], [822, 548], [852, 576], [884, 612],
  [910, 650], [944, 690], [978, 724], [1010, 762], [1040, 800], [1068, 842], [1090, 880], [1104, 910],
];

/** The coast of old Harrowmere before the Sinking, now under water. */
const OLD_COAST: Pt[] = [
  [430, 292], [470, 240], [512, 196], [566, 160], [630, 128], [700, 108], [770, 104], [842, 118], [910, 146], [968, 186],
  [1018, 236], [1060, 296], [1098, 362], [1128, 436], [1150, 512], [1166, 590], [1178, 668], [1186, 740], [1190, 820], [1192, 900],
];

const RIVER: Pt[] = [
  [262, 910], [290, 860], [316, 822], [356, 790], [384, 744], [404, 700], [438, 664], [462, 620], [476, 578], [500, 540],
  [524, 500], [532, 460], [546, 420], [552, 386], [566, 352],
];

function hills(p: Pen, cx: number, cy: number, w: number, hgt: number): string {
  // A hill drawn as an arc with hachures on its eastern (shadow) side.
  const arc = p.path([[cx - w / 2, cy], [cx - w / 4, cy - hgt * 0.8], [cx, cy - hgt], [cx + w / 4, cy - hgt * 0.75], [cx + w / 2, cy]], 1.2);
  let out = stroke(arc, BROWN, 1.6);
  for (let k = 0; k < 6; k++) {
    const t = 0.15 + k * 0.12;
    const x = cx + w * t * 0.5;
    const top = cy - hgt * (1 - t * 0.95);
    out += stroke(p.line([x, top + 3], [x + 4, top + 3 + hgt * 0.22], 0.6), BROWN, 1);
  }
  return out;
}

function fenTuft(p: Pen, x: number, y: number, s = 1): string {
  const base = p.line([x - 7 * s, y], [x + 7 * s, y], 0.4);
  const a = p.line([x - 3 * s, y], [x - 5 * s, y - 9 * s], 0.5);
  const b = p.line([x, y], [x, y - 12 * s], 0.5);
  const c = p.line([x + 3 * s, y], [x + 5 * s, y - 9 * s], 0.5);
  return stroke(base + a + b + c, SAGE, 1.2);
}

function wave(p: Pen, x: number, y: number, s = 1, color = SLATE): string {
  const d = p.path([[x - 9 * s, y], [x - 4.5 * s, y - 4 * s], [x, y], [x + 4.5 * s, y - 4 * s], [x + 9 * s, y]], 0.4);
  return stroke(d, color, 1.1, 'opacity="0.7"');
}

/** Point-in-polygon, for scattering marks inside a region. */
function inside(poly: Pt[], x: number, y: number): boolean {
  let c = false;
  for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
    const [xi, yi] = poly[k];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function compass(p: Pen, cx: number, cy: number, r: number): string {
  let out = stroke(p.circle(cx, cy, r * 0.82, 0.8, 20), BROWN, 1.2);
  out += stroke(p.circle(cx, cy, r * 0.74, 0.6, 20), BROWN, 0.8);
  // Eight points: long cardinal, short ordinal.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
    const len = k % 2 === 0 ? r : r * 0.55;
    const w = k % 2 === 0 ? r * 0.16 : r * 0.1;
    const tip: Pt = [cx + Math.cos(a) * len, cy + Math.sin(a) * len];
    const l: Pt = [cx + Math.cos(a - Math.PI / 2) * w, cy + Math.sin(a - Math.PI / 2) * w];
    const rr: Pt = [cx + Math.cos(a + Math.PI / 2) * w, cy + Math.sin(a + Math.PI / 2) * w];
    const half = `M${n1(cx)} ${n1(cy)}L${n1(l[0])} ${n1(l[1])}L${n1(tip[0])} ${n1(tip[1])}Z`;
    const other = `M${n1(cx)} ${n1(cy)}L${n1(rr[0])} ${n1(rr[1])}L${n1(tip[0])} ${n1(tip[1])}Z`;
    out += fill(half, k === 0 ? RED : BROWN, 'opacity="0.85"');
    out += `<path d="${other}" fill="${PAPER}" stroke="${BROWN}" stroke-width="0.9" stroke-linejoin="round"/>`;
  }
  out += fill(p.circle(cx, cy, 4, 0.3, 10), INK);
  out += label(cx, cy - r - 8, 'N', { size: 20, anchor: 'middle', color: INK });
  return out;
}

function mapSvg(): string {
  const W = 1200;
  const H = 900;
  const p = new Pen(41);
  const land: Pt[] = [...COAST, [1104, 910], [-10, 910]];
  const landD = p.poly(land, 0, true);
  const coastD = p.path(COAST, 1.2);

  let s = svgOpen(W, H, SEA);

  // Sea texture: wave marks, avoiding the land.
  for (let k = 0; k < 120; k++) {
    const x = p.rnd(30, W - 30);
    const y = p.rnd(30, H - 30);
    if (inside(land, x, y + 14)) continue;
    if (x > 880 && x < 1180 && y < 130) continue; // cartouche
    if (x < 220 && y < 230) continue; // compass
    s += wave(p, x, y, p.rnd(0.7, 1.2));
  }

  // The drowned half: ghost outline, hatched, with the old streets of the city.
  const ghost: Pt[] = [...OLD_COAST, [1104, 910], ...[...COAST].reverse().filter(([x]) => x >= 430)];
  s += fill(p.poly(ghost, 0, true), SLATE, 'opacity="0.08"');
  s += stroke(p.path(OLD_COAST, 1.4), SLATE, 1.6, 'stroke-dasharray="9 7" opacity="0.85"');
  for (let k = 0; k < 70; k++) {
    const x = p.rnd(470, 1170);
    const y = p.rnd(120, 880);
    if (!inside(ghost, x, y) || inside(land, x, y + 6)) continue;
    s += stroke(p.line([x, y], [x + 10, y - 10], 0.5), SLATE, 0.9, 'opacity="0.35"');
  }
  // Ghost streets and walls of the drowned city around the Throat.
  const city: string[] = [];
  for (const [a, b] of [
    [[820, 240], [980, 250]], [[830, 300], [970, 330]], [[850, 360], [960, 380]], [[860, 200], [880, 400]], [[930, 210], [940, 410]],
    [[800, 280], [870, 220]], [[960, 270], [1010, 340]],
  ] as [Pt, Pt][]) {
    city.push(p.line(a, b, 1.5));
  }
  s += stroke(city.join(''), SLATE, 1, 'stroke-dasharray="4 5" opacity="0.6"');
  s += stroke(p.ellipse(900, 300, 120, 105, 3, 16), SLATE, 1.2, 'stroke-dasharray="3 6" opacity="0.6"');
  s += label(1012, 186, 'the drowned half', { size: 17, italic: true, color: SLATE, anchor: 'middle' });
  s += label(1012, 206, 'before the Sinking', { size: 13, italic: true, color: SLATE, anchor: 'middle' });

  // Land.
  s += fill(landD, PAPER_2);
  // Shore shading: a second coast line set a little inland, then the coast itself.
  s += stroke(p.path(COAST.map(([x, y]) => [x - 4, y + 7] as Pt), 1), BROWN, 0.8, 'opacity="0.35"');
  s += stroke(coastD, INK, 2.2);

  // Hills in the south-west, and Varrhold's hill.
  for (const [x, y, w, hh] of [
    [80, 640, 90, 40], [150, 700, 110, 50], [70, 780, 100, 46], [190, 820, 120, 52], [250, 640, 80, 34], [120, 560, 70, 28], [300, 740, 70, 30],
  ]) {
    s += hills(p, x, y, w, hh);
  }
  s += hills(p, 380, 440, 150, 70);

  // Fen: tufts and short water lines in the east, between the river and the coast.
  const fen: Pt[] = [[600, 470], [700, 470], [790, 560], [900, 660], [1000, 780], [1060, 880], [560, 880], [520, 700], [560, 560]];
  for (let k = 0; k < 160; k++) {
    const x = p.rnd(520, 1060);
    const y = p.rnd(460, 890);
    if (!inside(fen, x, y) || !inside(land, x, y - 6)) continue;
    if (p.rnd(0, 1) < 0.62) s += fenTuft(p, x, y, p.rnd(0.7, 1.1));
    else s += stroke(p.line([x - 10, y], [x + 10, y], 0.6), SLATE, 0.9, 'opacity="0.55"');
  }
  // Scattered pools in the fen.
  for (const [x, y, rx, ry] of [[640, 640, 22, 9], [720, 720, 30, 11], [820, 690, 18, 7], [680, 810, 26, 10], [900, 790, 22, 8]]) {
    s += `<path d="${p.ellipse(x, y, rx, ry, 1.5, 12)}" fill="${SEA}" stroke="${SLATE}" stroke-width="1" opacity="0.9"/>`;
  }

  // The Blackwater.
  s += stroke(p.path(RIVER, 1.2), SLATE, 7, 'opacity="0.25"');
  s += stroke(p.path(RIVER, 1.2), SLATE, 2.4);
  s += label(372, 834, 'the Blackwater', { size: 16, italic: true, color: SLATE, rotate: -52 });

  // Roads: from the south to the ferry, the ferry to Saltreach, Saltreach to Varrhold.
  const roads = [
    p.path([[540, 905], [520, 820], [500, 720], [486, 620], [478, 580]], 1.5),
    p.path([[462, 572], [430, 540], [404, 490], [392, 452]], 1.5),
    p.path([[500, 544], [520, 470], [540, 400], [552, 368]], 1.2),
    p.path([[392, 430], [380, 360], [330, 280], [282, 196]], 1.5),
  ];
  s += stroke(roads.join(''), BROWN, 1.3, 'stroke-dasharray="6 4"');

  // The Sunken Causeway: dotted, from the edge of the fen out to the Throat.
  const causeway = p.path([[742, 600], [770, 556], [800, 520], [836, 486], [866, 440], [884, 392], [896, 340]], 1.2);
  s += stroke(causeway, BROWN, 3.2, 'stroke-dasharray="0.5 9" opacity="0.95"');
  s += label(902, 452, 'the Sunken Causeway', { size: 15, italic: true, color: BROWN, rotate: -62, anchor: 'middle' });
  // Lantern marks along it.
  for (const [x, y] of [[770, 556], [836, 486], [884, 392]] as Pt[]) {
    s += fill(p.circle(x + 10, y + 4, 3.4, 0.4, 8), OCHRE);
  }

  // Oth-Maruun's Throat: concentric rings that do not move with the tide.
  for (let k = 0; k < 5; k++) {
    s += stroke(p.circle(900, 300, 10 + k * 9, 1.2, 16), PLUM, k === 0 ? 2 : 1.1, `opacity="${(0.95 - k * 0.15).toFixed(2)}"`);
  }
  s += fill(p.circle(900, 300, 7, 0.6, 10), INK);
  s += label(958, 306, 'Oth-Maruun’s Throat', { size: 17, color: PLUM });

  // The Drowned Chapel: a small chapel glyph standing in the shallows by the causeway.
  s += `<g transform="translate(838 520)">`;
  s += `<path d="${p.path([[-12, 6], [-12, -10], [0, -22], [12, -10], [12, 6]], 0.6)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>`;
  s += stroke(p.line([0, -22], [0, -32], 0.3) + p.line([-4, -28], [4, -28], 0.3), INK, 1.4);
  s += stroke(p.line([-18, 4], [18, 4], 0.6) + p.line([-14, 9], [12, 9], 0.6), SLATE, 1, 'opacity="0.8"');
  s += `</g>`;
  s += label(864, 532, 'the Drowned Chapel', { size: 15, color: PLUM });

  // Calder Spire on its headland.
  s += `<g transform="translate(262 186)">`;
  s += `<path d="${p.poly([[-7, 14], [-4, -24], [4, -24], [7, 14]], 0.4, true)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>`;
  s += stroke(p.line([-5, -6], [5, -6], 0.3) + p.line([-6, 4], [6, 4], 0.3), INK, 1);
  s += fill(p.circle(0, -30, 6, 0.4, 10), SLATE);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    s += stroke(p.line([Math.cos(a) * 10, -30 + Math.sin(a) * 10], [Math.cos(a) * 18, -30 + Math.sin(a) * 18], 0.3), SLATE, 1, 'opacity="0.8"');
  }
  s += `</g>`;
  s += label(204, 130, 'Calder Spire', { size: 19, color: INK });

  // Varrhold on its hill: a squat hall and tower.
  s += `<g transform="translate(382 382)">`;
  s += `<path d="${p.path([[-20, 10], [-20, -8], [-8, -8], [-8, -26], [0, -32], [8, -26], [8, -8], [20, -8], [20, 10]], 0.5)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>`;
  s += stroke(p.line([0, -32], [0, -44], 0.2), INK, 1.2);
  s += fill(`M0 -44L13 -40L0 -36Z`, RED);
  s += `</g>`;
  s += label(330, 346, 'Varrhold', { size: 21, color: INK, anchor: 'end' });

  // Saltreach: houses on stilts at the river mouth.
  for (const [x, y] of [[548, 360], [566, 370], [584, 362], [556, 384], [578, 388], [600, 378], [540, 380]] as Pt[]) {
    s += `<path d="${p.path([[x - 6, y], [x - 6, y - 8], [x, y - 13], [x + 6, y - 8], [x + 6, y]], 0.4)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`;
    s += stroke(p.line([x - 4, y], [x - 4, y + 5], 0.2) + p.line([x + 4, y], [x + 4, y + 5], 0.2), INK, 0.9);
  }
  s += label(626, 342, 'Saltreach', { size: 26, color: INK, spacing: 1 });
  // The Gilded Eel, picked out on the quay.
  s += fill(p.circle(566, 370, 3.6, 0.3, 8), OCHRE);
  s += stroke(p.path([[570, 374], [600, 410], [640, 418]], 0.8), BROWN, 0.9);
  s += label(644, 423, 'the Gilded Eel', { size: 14, italic: true, color: BROWN });

  // Blackwater Ferry: a rope across the river and a small raft.
  s += stroke(p.line([456, 566], [500, 586], 0.5), BROWN, 1, 'stroke-dasharray="2 3"');
  s += `<path d="${p.path([[470, 570], [486, 576], [484, 582], [468, 576]], 0.3, true)}" fill="${OCHRE}" stroke="${INK}" stroke-width="1"/>`;
  s += label(510, 604, 'Blackwater Ferry', { size: 16, color: INK });

  // Marrow's Hollow: an island of alder roots in the fen.
  s += `<path d="${p.ellipse(700, 620, 30, 16, 2.5, 14)}" fill="${PAPER}" stroke="${SAGE}" stroke-width="1.6"/>`;
  for (const [x, y] of [[690, 612], [702, 608], [712, 616]] as Pt[]) {
    s += stroke(p.line([x, y + 6], [x, y - 10], 0.4), BROWN, 1.3);
    s += `<path d="${p.circle(x, y - 14, 6, 1, 9)}" fill="${SAGE}" opacity="0.75" stroke="none"/>`;
  }
  s += fill(p.circle(726, 622, 3, 0.2, 8), OCHRE);
  s += label(700, 662, 'Marrow’s Hollow', { size: 17, color: INK, anchor: 'middle' });
  s += label(780, 760, 'the fen', { size: 18, italic: true, color: SAGE, spacing: 2 });

  // The province name across the land.
  s += label(150, 470, 'H A R R O W M E R E', { size: 30, color: BROWN, spacing: 4, rotate: -8 });

  // Compass rose.
  s += compass(p, 110, 132, 70);

  // Title cartouche.
  s += `<path d="${p.poly([[900, 36], [1170, 34], [1172, 118], [902, 120]], 0.8, true)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>`;
  s += stroke(p.poly([[908, 43], [1163, 42], [1164, 111], [909, 112]], 0.6, true), BROWN, 0.8);
  s += label(1036, 72, 'Harrowmere', { size: 26, color: INK, anchor: 'middle', spacing: 1 });
  s += label(1036, 96, 'and the drowned march, as it lies now', { size: 13, italic: true, color: BROWN, anchor: 'middle' });

  // Scale.
  s += stroke(p.line([920, 860], [1040, 860], 0.4), INK, 1.4);
  for (let k = 0; k <= 4; k++) s += stroke(p.line([920 + k * 30, 854], [920 + k * 30, 866], 0.3), INK, 1.1);
  s += label(980, 884, 'one day’s walk', { size: 13, italic: true, color: INK, anchor: 'middle' });

  // Frame.
  s += stroke(p.poly([[12, 12], [W - 12, 12], [W - 12, H - 12], [12, H - 12]], 0.6, true), INK, 2.4);
  s += stroke(p.poly([[20, 20], [W - 20, 20], [W - 20, H - 20], [20, H - 20]], 0.6, true), BROWN, 0.8);
  return s + '</svg>';
}

/* ----------------------------- cover ------------------------------ */

function coverSvg(): string {
  const W = 900;
  const H = 1300;
  const p = new Pen(9);
  const surface = 470;
  let s = svgOpen(W, H, NIGHT);

  // Fog bands above the water.
  for (let k = 0; k < 6; k++) {
    const y = 120 + k * 55;
    s += stroke(p.path([[-20, y], [200, y - 10], [450, y + 6], [700, y - 8], [920, y + 4]], 4), PALE, 18, 'opacity="0.035"');
  }

  // Lantern light: soft discs above the surface, then the lantern itself on its pole.
  const lx = 600;
  const ly = 300;
  for (let k = 7; k >= 1; k--) {
    s += fill(p.circle(lx, ly, 22 * k, 2, 22), PALE, `opacity="${(0.035 + (7 - k) * 0.012).toFixed(3)}"`);
  }
  s += stroke(p.path([[700, surface + 40], [690, 380], [676, 260], [660, 210]], 1.5), PALE, 3, 'opacity="0.8"');
  s += stroke(p.path([[660, 212], [630, 226], [612, 250]], 0.8), PALE, 2.2, 'opacity="0.8"');
  s += `<path d="${p.path([[588, 268], [612, 262], [620, 300], [612, 334], [588, 334], [580, 300]], 0.8, true)}" fill="${OCHRE}" stroke="${PALE}" stroke-width="2" opacity="0.95"/>`;
  s += fill(p.ellipse(600, 302, 8, 14, 1, 10), PALE, 'opacity="0.95"');
  s += stroke(p.line([586, 268], [614, 268], 0.4) + p.line([600, 252], [600, 266], 0.3), PALE, 2);
  // Its reflection, broken by the surface.
  for (let k = 0; k < 9; k++) {
    const y = surface + 16 + k * 16;
    const w = 46 - k * 4 + p.rnd(-6, 6);
    s += stroke(p.line([lx - w / 2 + p.rnd(-6, 6), y], [lx + w / 2 + p.rnd(-6, 6), y], 0.6), OCHRE, 3, `opacity="${(0.7 - k * 0.07).toFixed(2)}"`);
  }

  // The surface.
  s += stroke(p.path([[-10, surface], [150, surface - 4], [300, surface + 3], [450, surface - 2], [620, surface + 4], [910, surface - 2]], 2), PALE, 1.8, 'opacity="0.9"');
  for (let k = 0; k < 14; k++) {
    const y = surface + 30 + k * 26;
    const x = p.rnd(20, 820);
    s += stroke(p.line([x, y], [x + p.rnd(40, 120), y + p.rnd(-2, 2)], 1), PALE, 1, `opacity="${(0.3 - k * 0.015).toFixed(3)}"`);
  }

  // Ripples on the surface over the bell.
  for (let k = 0; k < 4; k++) {
    s += stroke(p.ellipse(450, surface + 2, 60 + k * 70, 8 + k * 5, 2, 22), PALE, 1.2, `opacity="${(0.55 - k * 0.12).toFixed(2)}"`);
  }

  // Nine rings around the bell, under the water.
  const bx = 450;
  const by = 900;
  for (let k = 9; k >= 1; k--) {
    const r = 130 + k * 29;
    s += stroke(p.ellipse(bx, by + 10, r, r * 0.92, 3, 26), PALE, k === 9 ? 2.4 : 1.2, `opacity="${(0.12 + (10 - k) * 0.06).toFixed(2)}"${k === 9 ? ' stroke-dasharray="3 9"' : ''}`);
  }

  // The bell.
  const bell = p.path([[bx - 30, by - 120], [bx - 52, by - 112], [bx - 70, by - 80], [bx - 78, by - 20], [bx - 90, by + 50], [bx - 118, by + 88], [bx - 124, by + 104], [bx + 124, by + 104], [bx + 118, by + 88], [bx + 90, by + 50], [bx + 78, by - 20], [bx + 70, by - 80], [bx + 52, by - 112], [bx + 30, by - 120]], 1.5, true);
  s += `<path d="${bell}" fill="${NIGHT}" stroke="${PALE}" stroke-width="2.6"/>`;
  // Crown loop.
  s += stroke(p.ellipse(bx, by - 134, 22, 18, 1, 12), PALE, 2.4);
  // Bands.
  s += stroke(p.path([[bx - 76, by - 40], [bx, by - 34], [bx + 76, by - 40]], 1), PALE, 1.4, 'opacity="0.8"');
  s += stroke(p.path([[bx - 94, by + 58], [bx, by + 66], [bx + 94, by + 58]], 1), PALE, 1.4, 'opacity="0.8"');
  // Hatching on the shadowed side.
  for (let k = 0; k < 16; k++) {
    const y = by - 96 + k * 12;
    const x0 = bx + 30 + k * 2.6;
    s += stroke(p.line([x0, y], [x0 + 28 + k * 1.5, y - 14], 0.6), PALE, 1, 'opacity="0.45"');
  }
  // No clapper: the mouth is empty and dark.
  s += fill(p.ellipse(bx, by + 104, 120, 14, 1, 16), '#1f2a30');
  // Bubbles rising.
  for (let k = 0; k < 14; k++) {
    const x = bx + p.rnd(-30, 30) + Math.sin(k) * 10;
    const y = by - 170 - k * 22;
    s += stroke(p.circle(x, y, p.rnd(2, 6), 0.4, 8), PALE, 1, `opacity="${(0.65 - k * 0.04).toFixed(2)}"`);
  }

  // Reeds on both sides, rising through the surface.
  const reed = (x: number, h: number, lean: number) => {
    const top = surface - h;
    let r = stroke(p.path([[x, H + 10], [x + lean * 0.3, surface + 200], [x + lean * 0.7, surface], [x + lean, top]], 2), PALE, 2.2, 'opacity="0.75"');
    if (h > 160) r += fill(p.ellipse(x + lean, top + 24, 6, 26, 1, 10), BROWN, `opacity="0.9" transform="rotate(${(lean / 6).toFixed(1)} ${x + lean} ${top + 24})"`);
    return r;
  };
  for (const [x, h, lean] of [[60, 230, -20], [90, 150, 10], [120, 260, 24], [40, 120, -6], [160, 110, 30], [780, 250, 18], [820, 180, -12], [850, 280, -26], [740, 130, 8], [880, 120, 4]]) {
    s += reed(x, h, lean);
  }
  // Blades of reed leaf.
  for (const [x, dir] of [[96, 1], [130, -1], [810, -1], [770, 1]] as Pt[]) {
    s += stroke(p.path([[x, surface + 40], [x + dir * 30, surface - 60], [x + dir * 70, surface - 120]], 2), PALE, 1.6, 'opacity="0.6"');
  }

  // Silt at the bottom.
  for (let k = 0; k < 40; k++) {
    const x = p.rnd(0, W);
    const y = p.rnd(1120, 1280);
    s += stroke(p.line([x, y], [x + p.rnd(10, 30), y], 0.5), PALE, 1, 'opacity="0.18"');
  }
  return s + '</svg>';
}

/* ----------------------------- bell plate ------------------------- */

function bellSvg(): string {
  const W = 900;
  const H = 1000;
  const p = new Pen(23);
  let s = svgOpen(W, H, PAPER);

  s += label(W / 2, 66, 'PLATE III', { size: 15, color: BROWN, anchor: 'middle', spacing: 4 });
  s += label(W / 2, 100, 'The Bell of Nine Tides, with its Clapper', { size: 28, color: INK, anchor: 'middle' });
  s += label(W / 2, 128, 'as reconstructed from the Spire soundings; not to the same scale', { size: 15, italic: true, color: BROWN, anchor: 'middle' });
  s += stroke(p.line([150, 148], [750, 148], 0.6), BROWN, 1);

  const bx = 360;
  const by = 560;
  const outline = p.path([[bx - 34, by - 250], [bx - 70, by - 236], [bx - 96, by - 190], [bx - 106, by - 110], [bx - 112, by - 20], [bx - 128, by + 80], [bx - 168, by + 150], [bx - 186, by + 186], [bx + 186, by + 186], [bx + 168, by + 150], [bx + 128, by + 80], [bx + 112, by - 20], [bx + 106, by - 110], [bx + 96, by - 190], [bx + 70, by - 236], [bx + 34, by - 250]], 1.2, true);
  s += `<path d="${outline}" fill="${PAPER_2}" stroke="${INK}" stroke-width="2.4"/>`;
  // Crown.
  s += `<path d="${p.ellipse(bx, by - 274, 34, 28, 1, 14)}" fill="none" stroke="${INK}" stroke-width="2.4"/>`;
  s += stroke(p.ellipse(bx, by - 274, 20, 15, 0.6, 12), INK, 1.2);
  // Mouth.
  s += `<path d="${p.ellipse(bx, by + 186, 186, 22, 1, 20)}" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>`;
  // Shadow hatching on the right.
  for (let k = 0; k < 34; k++) {
    const y = by - 220 + k * 12;
    const half = k < 20 ? 96 + k * 0.6 : 112 + (k - 20) * 5;
    const x1 = bx + half - 4;
    const x0 = x1 - 34 - (k % 3) * 6;
    s += stroke(p.line([x0, y + 6], [x1, y - 6], 0.5), BROWN, 1, 'opacity="0.55"');
  }
  // Nine bands. Eight inscribed, the ninth (the lip) blank.
  const bands: [number, number][] = [[-200, 92], [-160, 102], [-120, 106], [-80, 108], [-40, 110], [0, 113], [40, 118], [80, 128], [140, 160]];
  bands.forEach(([dy, hw], k) => {
    const y = by + dy;
    const d = p.path([[bx - hw, y], [bx, y + 6], [bx + hw, y]], 0.8);
    s += stroke(d, k === 8 ? RED : INK, k === 8 ? 1.8 : 1.1, k === 8 ? 'stroke-dasharray="6 5"' : '');
    if (k < 8) {
      // Tidewrit marks along the band.
      for (let m = 0; m < 9; m++) {
        const x = bx - hw * 0.8 + (m * hw * 1.6) / 8;
        s += stroke(p.path([[x - 3, y + 12], [x, y + 6], [x + 3, y + 12], [x, y + 17]], 0.4), BROWN, 0.9);
      }
    }
  });
  // Amber inlay: three studs on the waist.
  for (const x of [-50, 0, 50]) s += `<path d="${p.circle(bx + x, by - 2, 7, 0.6, 10)}" fill="${OCHRE}" stroke="${INK}" stroke-width="1"/>`;

  // Callouts.
  const callout = (from: Pt, to: Pt, lines: string[], anchor: 'start' | 'end' = 'start', color = INK) => {
    let c = stroke(p.path([from, [(from[0] + to[0]) / 2, from[1] + (to[1] - from[1]) * 0.2], to], 0.6), BROWN, 1);
    c += fill(p.circle(from[0], from[1], 3, 0.2, 8), BROWN);
    lines.forEach((t, k) => {
      c += label(to[0] + (anchor === 'start' ? 6 : -6), to[1] + 5 + k * 19, t, { size: k === 0 ? 16 : 14, color: k === 0 ? color : BROWN, italic: k > 0, anchor });
    });
    return c;
  };
  s += callout([bx - 26, by - 286], [250, 226], ['a. Crown', 'cast in one with the body'], 'end');
  s += callout([bx - 90, by - 200], [232, 316], ['b. Shoulder', 'first band of eight'], 'end');
  s += callout([bx - 52, by - 2], [200, 500], ['c. Waist', 'amber set in bronze'], 'end');
  s += callout([bx - 112, by + 84], [184, 650], ['d. Eighth band', 'the last canto sung'], 'end');
  s += callout([bx - 150, by + 142], [222, 830], ['e. Ninth band', 'left blank by the founders'], 'end', RED);
  s += callout([bx + 150, by + 196], [520, 830], ['f. Lip and sound-bow'], 'start');

  // The clapper, drawn apart.
  const cx = 720;
  const top = 280;
  s += `<path d="${p.ellipse(cx, top, 16, 12, 0.6, 10)}" fill="none" stroke="${INK}" stroke-width="2"/>`;
  s += `<path d="${p.path([[cx - 7, top + 10], [cx - 9, top + 250], [cx - 26, top + 300], [cx - 30, top + 350], [cx, top + 382], [cx + 30, top + 350], [cx + 26, top + 300], [cx + 9, top + 250], [cx + 7, top + 10]], 0.8, true)}" fill="${PAPER_2}" stroke="${INK}" stroke-width="2"/>`;
  for (let k = 0; k < 12; k++) {
    const y = top + 270 + k * 8;
    s += stroke(p.line([cx + 4, y + 4], [cx + 22 - Math.abs(k - 5) * 1.5, y - 4], 0.3), BROWN, 0.9, 'opacity="0.6"');
  }
  s += stroke(p.path([[cx - 18, top + 150], [cx - 40, top + 150], [cx - 60, top + 140]], 0.5), BROWN, 1);
  s += label(cx - 64, top + 136, 'g. Clapper', { size: 16, color: INK, anchor: 'end' });
  s += label(cx - 64, top + 156, 'taken out at the Sinking', { size: 14, italic: true, color: BROWN, anchor: 'end' });
  s += label(cx, top + 420, 'shown detached', { size: 14, italic: true, color: BROWN, anchor: 'middle' });

  // Scale.
  s += stroke(p.line([590, 900], [790, 900], 0.4), INK, 1.4);
  for (let k = 0; k <= 4; k++) s += stroke(p.line([590 + k * 50, 894], [590 + k * 50, 906], 0.3), INK, 1);
  s += label(690, 928, 'two fathoms', { size: 14, italic: true, color: INK, anchor: 'middle' });

  s += stroke(p.poly([[24, 24], [W - 24, 24], [W - 24, H - 24], [24, H - 24]], 0.6, true), INK, 1.6);
  return s + '</svg>';
}

/* ----------------------------- sigils ----------------------------- */

function sigilsSvg(): string {
  const W = 1200;
  const H = 420;
  const p = new Pen(77);
  let s = svgOpen(W, H, PAPER);
  const cy = 180;

  const disc = (cx: number, color: string) =>
    `<path d="${p.circle(cx, cy, 112, 1.2, 22)}" fill="${PAPER_2}" stroke="${color}" stroke-width="3"/>` + stroke(p.circle(cx, cy, 100, 0.8, 22), color, 1, 'opacity="0.6"');

  // Ember Concord: a flame in a ring.
  let x = 150;
  s += disc(x, SLATE);
  s += stroke(p.circle(x, cy, 62, 1, 18), SLATE, 4);
  s += `<path d="${p.path([[x, cy - 54], [x + 18, cy - 24], [x + 28, cy + 4], [x + 22, cy + 30], [x, cy + 42], [x - 22, cy + 30], [x - 28, cy + 4], [x - 14, cy - 18], [x - 6, cy - 6]], 0.8, true)}" fill="${RED}" stroke="${INK}" stroke-width="1.6"/>`;
  s += `<path d="${p.path([[x, cy - 10], [x + 10, cy + 10], [x + 8, cy + 28], [x, cy + 32], [x - 8, cy + 28], [x - 9, cy + 12]], 0.6, true)}" fill="${OCHRE}" stroke="none"/>`;
  s += label(x, 340, 'The Ember Concord', { size: 21, anchor: 'middle' });
  s += label(x, 366, 'flame within the ring', { size: 15, italic: true, color: BROWN, anchor: 'middle' });

  // House Varr: a bearded axe over a wave.
  x = 450;
  s += disc(x, RED);
  s += stroke(p.line([x + 18, cy - 66], [x - 10, cy + 56], 0.8), INK, 6);
  s += `<path d="${p.path([[x + 14, cy - 50], [x - 20, cy - 62], [x - 50, cy - 40], [x - 58, cy - 4], [x - 40, cy + 18], [x - 30, cy - 6], [x - 12, cy - 18], [x + 6, cy - 16]], 0.8, true)}" fill="${RED}" stroke="${INK}" stroke-width="1.8"/>`;
  s += stroke(p.path([[x - 76, cy + 60], [x - 50, cy + 44], [x - 24, cy + 60], [x, cy + 44], [x + 24, cy + 60], [x + 50, cy + 44], [x + 76, cy + 60]], 0.8), SLATE, 4);
  s += label(x, 340, 'House Varr', { size: 21, anchor: 'middle' });
  s += label(x, 366, 'the bearded axe over the wave', { size: 15, italic: true, color: BROWN, anchor: 'middle' });

  // Fenwardens: a lantern among reeds.
  x = 750;
  s += disc(x, SAGE);
  for (const [dx, hh, lean] of [[-58, 110, -10], [-40, 130, -4], [42, 126, 6], [60, 100, 12], [-74, 80, -14], [76, 76, 16]]) {
    s += stroke(p.path([[x + dx, cy + 70], [x + dx + lean * 0.5, cy + 70 - hh * 0.5], [x + dx + lean, cy + 70 - hh]], 0.8), SAGE, 3);
  }
  s += stroke(p.path([[x, cy - 70], [x, cy - 50]], 0.3), INK, 2);
  s += `<path d="${p.path([[x - 18, cy - 46], [x + 18, cy - 46], [x + 24, cy + 10], [x + 14, cy + 34], [x - 14, cy + 34], [x - 24, cy + 10]], 0.6, true)}" fill="${OCHRE}" stroke="${INK}" stroke-width="2"/>`;
  s += fill(p.ellipse(x, cy, 8, 16, 0.6, 10), PAPER);
  s += stroke(p.line([x - 22, cy - 18], [x + 22, cy - 18], 0.4) + p.line([x - 22, cy + 22], [x + 22, cy + 22], 0.4), INK, 1.2);
  s += label(x, 340, 'The Fenwardens', { size: 21, anchor: 'middle' });
  s += label(x, 366, 'a lantern among reeds', { size: 15, italic: true, color: BROWN, anchor: 'middle' });

  // Hollow Choir: nine concentric arcs.
  x = 1050;
  s += disc(x, PLUM);
  for (let k = 0; k < 9; k++) {
    const r = 10 + k * 9;
    const d = p.path([[x - r, cy + 30], [x - r * 0.72, cy + 30 - r * 0.72], [x, cy + 30 - r], [x + r * 0.72, cy + 30 - r * 0.72], [x + r, cy + 30]], 0.5);
    s += stroke(d, PLUM, k === 8 ? 3 : 1.8, k === 8 ? 'stroke-dasharray="4 5"' : '');
  }
  s += fill(p.circle(x, cy + 30, 5, 0.3, 8), INK);
  s += label(x, 340, 'The Hollow Choir', { size: 21, anchor: 'middle' });
  s += label(x, 366, 'nine arcs, the last unfinished', { size: 15, italic: true, color: BROWN, anchor: 'middle' });

  return s + '</svg>';
}

/* ----------------------------- export ----------------------------- */

export function demoMedia(): DemoMedia[] {
  return [
    svgMedia('cover', 'cover.svg', coverSvg(), 900, 1300),
    svgMedia('map', 'harrowmere-map.svg', mapSvg(), 1200, 900),
    svgMedia('bell', 'bell-plate.svg', bellSvg(), 900, 1000),
    svgMedia('sigils', 'faction-sigils.svg', sigilsSvg(), 1200, 420),
  ];
}

/** The raw SVG sources, for tests. */
export function demoSvgSources(): Record<string, string> {
  return { cover: coverSvg(), map: mapSvg(), bell: bellSvg(), sigils: sigilsSvg() };
}
