import type { Board, BoardConnector, BoardItem, BoardStroke, ProjectRef } from '@/core/types';
import { fitView, pointsBounds, unionRects } from '@/features/boards/geometry';
import { INKS, SIZES } from '@/features/boards/palette';
import { DEMO_TIME, en, md, nd, pg } from './kit';
import { BEATS } from './world';

/**
 * The three thought boards of the demo project: a plot wall, a web of who
 * wants the bell, and a messier board of loose ideas.
 */

/* ----------------------------- colours ---------------------------- */

// Note colours, as offered by the board palette (see boards/palette.ts).
const RED = '#b0554b';
const BLUE = '#5d7389';
const GREEN = '#6e8262';
const OCHRE = '#b98b3f';
const PLUM = '#7d5a78';
const TEAL = '#4f8a8b';

const [INK, INK_RED, INK_BLUE, INK_GREEN, INK_OCHRE] = INKS;

/* ----------------------------- builders --------------------------- */

/**
 * Collects the items, strokes and connectors of one board. Item heights for
 * text are estimated from the text so it fits: notes set 16px serif at 1.4
 * line height with 12px padding; text items 18px at 1.35.
 */
class BoardDraft {
  items: BoardItem[] = [];
  strokes: BoardStroke[] = [];
  connectors: BoardConnector[] = [];
  private z = 0;
  constructor(private prefix: string) {}

  private add(item: Omit<BoardItem, 'id' | 'z'>, id: string): string {
    const full = `${this.prefix}_${id}`;
    this.items.push({ ...item, id: full, z: ++this.z });
    return full;
  }

  note(id: string, x: number, y: number, w: number, text: string, color: string | null, minH = 0): string {
    const h = Math.max(minH, textHeight(text, w - 24, 7.6, 22.4) + 30);
    return this.add({ type: 'note', x, y, w, h, text, ...(color ? { color } : {}) }, id);
  }

  text(id: string, x: number, y: number, w: number, text: string, color?: string): string {
    const h = textHeight(text, w - 8, 8.8, 24.3) + 10;
    return this.add({ type: 'text', x, y, w, h, text, ...(color ? { color } : {}) }, id);
  }

  ref(id: string, x: number, y: number, ref: ProjectRef, w: number = SIZES.ref.w): string {
    return this.add({ type: 'ref', x, y, w, h: SIZES.ref.h, ref }, id);
  }

  image(id: string, x: number, y: number, w: number, h: number, mediaKey: string, alt: string): string {
    return this.add({ type: 'image', x, y, w, h, mediaId: md(mediaKey), text: alt }, id);
  }

  link(from: string, to: string, label?: string, color?: string) {
    const id = `${this.prefix}_link${this.connectors.length + 1}`;
    this.connectors.push({ id, from, to, ...(label ? { label } : {}), ...(color ? { color } : {}) });
  }

  stroke(points: number[], color: string, width: number) {
    this.strokes.push({ id: `${this.prefix}_pen${this.strokes.length + 1}`, points: points.map((v) => Math.round(v * 10) / 10), color, width });
  }

  build(id: string, name: string): Board {
    const bounds = unionRects([...this.items, ...this.strokes.map((s) => pointsBounds(s.points))]) ?? { x: 0, y: 0, w: 1, h: 1 };
    const v = fitView(bounds, 1300, 800, 40, 0.8);
    const view = { x: Math.round(v.x), y: Math.round(v.y), zoom: Math.round(v.zoom * 100) / 100 };
    return { id, name, items: this.items, strokes: this.strokes, connectors: this.connectors, view, createdAt: DEMO_TIME, updatedAt: DEMO_TIME };
  }
}

/** Height needed for `text` wrapped at `width` px, given an average glyph width and a line height. */
function textHeight(text: string, width: number, glyph: number, lineH: number): number {
  const perLine = Math.max(8, Math.floor(width / glyph));
  let lines = 0;
  for (const para of text.split('\n')) {
    // Greedy word wrap, so long words push to the next line as they do on screen.
    let len = 0;
    let n = 1;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const add = len ? word.length + 1 : word.length;
      if (len + add > perLine && len) {
        n++;
        len = word.length;
      } else len += add;
    }
    lines += n;
  }
  return Math.ceil(lines * lineH);
}

const node = (key: string): ProjectRef => ({ kind: 'node', id: nd(key) });
const ent = (key: string): ProjectRef => ({ kind: 'entity', id: en(key) });
const pageRef = (key: string): ProjectRef => ({ kind: 'page', id: pg(key) });

/* ----------------------------- pen shapes ------------------------- */

/** A hand-drawn loop around a rectangle: an ellipse that overshoots where it closes. */
function loop(cx: number, cy: number, rx: number, ry: number): number[] {
  const pts: number[] = [];
  const steps = 30;
  for (let k = 0; k <= steps + 4; k++) {
    const a = -Math.PI * 0.75 + (k / steps) * Math.PI * 2;
    const wob = 1 + 0.04 * Math.sin(k * 1.7) + (k / steps) * 0.06;
    pts.push(cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob);
  }
  return pts;
}

/** A slightly curved line from a to b with a two-stroke arrowhead drawn back from b. */
function arrow(ax: number, ay: number, bx: number, by: number, bend = 20): number[][] {
  const mx = (ax + bx) / 2 - (by - ay) * (bend / 200);
  const my = (ay + by) / 2 + (bx - ax) * (bend / 200);
  const shaft: number[] = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const u = 1 - t;
    shaft.push(u * u * ax + 2 * u * t * mx + t * t * bx, u * u * ay + 2 * u * t * my + t * t * by);
  }
  const dx = bx - mx;
  const dy = by - my;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const head = [bx - ux * 18 - uy * 10, by - uy * 18 + ux * 10, bx, by, bx - ux * 18 + uy * 10, by - uy * 18 - ux * 10];
  return [shaft, head];
}

/** A wavy line, for underlines and water. */
function wavy(x0: number, x1: number, y: number, amp: number, period: number): number[] {
  const pts: number[] = [];
  for (let x = x0; x <= x1; x += period / 6) pts.push(x, y + Math.sin(((x - x0) / period) * Math.PI * 2) * amp + (x - x0) * 0.01);
  return pts;
}

/** A rough spiral of `turns` turns. */
function spiral(cx: number, cy: number, r: number, turns: number): number[] {
  const pts: number[] = [];
  const steps = Math.round(turns * 22);
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const a = t * turns * Math.PI * 2;
    const rr = 6 + r * t * (1 + 0.05 * Math.sin(k));
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92);
  }
  return pts;
}

/* ----------------------------- plot wall -------------------------- */

function plotWall(): Board {
  const d = new BoardDraft('pw');

  // Act headers.
  d.text('h1', 10, 0, 560, 'ACT ONE · The town');
  d.text('h2', 730, 0, 640, 'ACT TWO · The factions');
  d.text('h3', 1450, 0, 560, 'ACT THREE · The water');

  /* Act one */
  const arrival = d.ref('arrival', 20, 80, node(BEATS.arrival));
  d.note('a1', 300, 66, 270, 'Dusk at Blackwater Ferry. The bell tolls under the fen. Bran will not stop talking.', OCHRE);
  const eel = d.ref('eel', 20, 270, node(BEATS.gildedEel));
  d.note('a2', 300, 250, 270, 'All four factions seen once, at separate tables. Weapons hung on the eel-hooks.', OCHRE);
  const ferry = d.ref('ferry', 40, 450, node(BEATS.ferrymanTale), 210);
  d.note('a3', 300, 432, 270, 'Side scene. Bran’s telling against the Concord’s book. Let the player notice they disagree.', TEAL);
  const summons = d.ref('summons', 20, 650, node(BEATS.summons));
  d.note('a4', 300, 630, 270, 'Every lane passes through here. The Reeve sets the task; Sigrun brings the letter.', RED);
  d.ref('letter', 20, 760, pageRef('reeve_letter'));
  d.note('a5', 40, 880, 330, 'Embeds the letter page in the script, so it reads the same in play and in the book export.', null);

  /* Act two */
  const oath = d.ref('oath', 760, 80, node(BEATS.oath));
  const worry1 = d.note('w1', 1120, 40, 210, 'Is the oath too early?', null);
  const swear = d.note('b1', 730, 190, 320, 'Swear: varr_oath. Sigrun becomes the escort. Closes the Choir’s lane for good.', RED);
  const free = d.note('b2', 1080, 190, 300, 'Stay free: the Spire, the Hollow or the Chapel.', BLUE);
  const spire = d.ref('spire', 730, 400, node(BEATS.calderSpire));
  const hollow = d.ref('hollow', 975, 400, node(BEATS.marrowsHollow));
  const chapel = d.ref('chapel', 1220, 400, node(BEATS.drownedChapel));
  const ilse = d.ref('ilse', 740, 500, node(BEATS.ilseSecret), 210);
  d.note('b3', 730, 590, 230, 'Ilse: hand her over (+1 concord_trust) or let her go (spared_ilse).', PLUM);
  d.note('b4', 975, 500, 230, 'fen_trust 2 or more: Ysolde offers the lantern.', GREEN);
  d.note('b5', 1220, 500, 230, 'Stay for the whole hymn: heard_the_choir. Leaving early is remembered.', PLUM);
  const lanterns = d.ref('lanterns', 975, 790, node(BEATS.nightOfLanterns));
  d.note('b6', 730, 890, 470, 'Night of Lanterns: everyone in one place, unarmed. The player sees what the other lanes would have offered.', OCHRE);
  d.note('w2', 1230, 900, 230, 'Does anyone miss Sigrun if you never swear? She needs a Warden-lane scene.', null);

  /* Act three */
  const causeway = d.ref('causeway', 1460, 80, node(BEATS.causeway));
  d.note('c1', 1720, 66, 290, 'All lanes meet. Lantern marks on the water. Sigrun can turn here if fen_trust is high.', GREEN);
  const aldric = d.ref('aldric', 1460, 250, node(BEATS.kingAldric));
  d.note('c2', 1720, 236, 290, 'The Drowned King gives up the clapper: has_clapper. He has held it for three hundred years.', BLUE);
  const throat = d.ref('throat', 1620, 440, node(BEATS.theThroat));

  // One cluster per ending, in its colour.
  const cluster = (key: string, x: number, y: number, beat: string, color: string, a: string, bText: string) => {
    const end = d.ref(`end_${key}`, x, y, node(beat), 260);
    d.note(`${key}1`, x, y + 84, 150, a, color);
    d.note(`${key}2`, x + 162, y + 84, 160, bText, color);
    return end;
  };
  const silence = cluster('silence', 1360, 640, BEATS.endSilence, BLUE, 'The fen goes dark. The dead rest.', 'Needs concord_trust 2 and the clapper.');
  const reeve = cluster('reeve', 1700, 640, BEATS.endReeve, RED, 'Safe, ordered, not free.', 'Sworn, or not trusted in the fen. Dessa’s list comes out.');
  const tide = cluster('tide', 1360, 1020, BEATS.endTide, PLUM, 'The sea comes home, and the dead with it.', 'Heard the whole hymn. Took the clapper.');
  const warden = cluster('warden', 1700, 1020, BEATS.endWarden, GREEN, 'Take the lantern. Never leave.', 'Needs fen_trust 2 and no oath.');

  // Flow.
  d.link(arrival, eel);
  d.link(arrival, ferry, 'optional');
  d.link(eel, summons);
  d.link(summons, oath);
  d.link(oath, swear, 'swear', RED);
  d.link(oath, free, 'stay free', BLUE);
  d.link(free, spire);
  d.link(free, hollow);
  d.link(free, chapel);
  d.link(spire, ilse, 'side');
  d.link(hollow, lanterns);
  d.link(chapel, lanterns);
  d.link(lanterns, causeway);
  d.link(causeway, aldric);
  d.link(aldric, throat);
  d.link(throat, silence, '', BLUE);
  d.link(throat, reeve, '', RED);
  d.link(throat, tide, '', PLUM);
  d.link(throat, warden, '', GREEN);

  // Pen: a loop around the final decision, an arrow at the oath, an underline under act three.
  d.stroke(loop(1735, 472, 175, 68), INK_RED, 4);
  const [shaft, head] = arrow(1115, 70, 1000, 108, -30);
  d.stroke(shaft, INK, 2);
  d.stroke(head, INK, 2);
  d.stroke(wavy(1452, 1820, 44, 3, 60), INK_OCHRE, 4);
  return d.build('bd_plot', 'Plot wall');
}

/* ----------------------------- factions web ----------------------- */

function factionsWeb(): Board {
  const d = new BoardDraft('fw');

  d.image('map', 20, 20, 300, 225, 'map', 'Map of Harrowmere');
  d.image('sigils', 720, 0, 600, 210, 'sigils', 'The four sigils');
  d.text('title', 360, 60, 330, 'Who wants the bell, and why');

  const wayfarer = d.ref('wayfarer', 905, 300, ent('wayfarer'));
  const bell = d.ref('bell', 905, 620, ent('bell'));
  const aldric = d.ref('aldric', 905, 860, ent('aldric'));
  const clapper = d.ref('clapper', 905, 960, ent('clapper'));

  // Ember Concord, top left.
  const concord = d.ref('concord', 400, 320, ent('concord'));
  d.note('concord_n', 400, 400, 230, 'Unmake it. The fen goes dark and the dead rest. Offer: knowledge.', BLUE);
  const ashdell = d.ref('ashdell', 40, 330, ent('ashdell'));
  const ilse = d.ref('ilse', 40, 560, ent('ilse'));

  // House Varr, top right.
  const varr = d.ref('varr', 1420, 320, ent('housevarr'));
  d.note('varr_n', 1420, 400, 230, 'Lock it in the vault. Safe, ordered, not free. Offer: protection.', RED);
  const halvard = d.ref('halvard', 1780, 230, ent('halvard'));
  const sigrun = d.ref('sigrun', 1780, 440, ent('sigrun'));
  const dessa = d.ref('dessa', 1780, 640, ent('dessa'));

  // Fenwardens, bottom left.
  const wardens = d.ref('wardens', 400, 860, ent('fenwardens'));
  d.note('wardens_n', 400, 940, 230, 'Watch it. Keep the lights lit. They want a keeper, not a victory.', GREEN);
  const ysolde = d.ref('ysolde', 40, 1000, ent('ysolde'));

  // Hollow Choir, bottom right.
  const choir = d.ref('choir', 1420, 860, ent('choir'));
  d.note('choir_n', 1420, 940, 230, 'Ring the ninth. Bring the sea, and the drowned, home. Offer: an answer.', PLUM);
  const neth = d.ref('neth', 1780, 1000, ent('neth'));

  // The ones who want nobody to win.
  const bran = d.ref('bran', 560, 1110, ent('bran'));
  const tovin = d.ref('tovin', 1250, 1110, ent('tovin'));
  d.note('neutral', 840, 1070, 350, 'Bran and Tovin want nobody to win. They want the ferry and the Eel to stay open.', OCHRE);

  // What each wants of the bell.
  d.link(concord, bell, 'would unmake', INK_BLUE);
  d.link(varr, bell, 'would lock away', INK_RED);
  d.link(wardens, bell, 'would watch', INK_GREEN);
  d.link(choir, bell, 'would ring', PLUM);
  d.link(aldric, clapper, 'holds');
  d.link(clapper, bell, 'tongue of');
  d.link(wayfarer, bell, 'is asked to fetch', INK_OCHRE);

  // People.
  d.link(ashdell, concord, 'leads');
  d.link(ilse, ashdell, 'apprentice to');
  d.link(ilse, choir, 'secretly serves', PLUM);
  d.link(halvard, varr, 'head of');
  d.link(sigrun, halvard, 'daughter of');
  d.link(dessa, halvard, 'keeps the ledgers for');
  d.link(ysolde, wardens, 'would die for');
  d.link(neth, choir, 'the voice of');
  d.link(halvard, concord, 'distrusts');
  d.link(sigrun, wardens, 'could be turned');
  d.link(bran, wayfarer, 'ferries');
  d.link(tovin, wayfarer, 'sells to');

  // Pen: underline the bell, ring the secret.
  d.stroke(wavy(905, 1135, 692, 2.5, 46), INK_RED, 4);
  d.stroke(loop(155, 592, 150, 56), INK_OCHRE, 2);
  return d.build('bd_factions', 'Who wants the bell');
}

/* ----------------------------- loose ideas ------------------------ */

function looseIdeas(): Board {
  const d = new BoardDraft('li');

  d.text('t1', 30, 10, 420, 'Loose ideas, half-ideas, cuts');
  d.note('n1', 40, 90, 220, 'The bell has rung eight times. What if every NPC is counting, without knowing it? Bran taps eight on the rail.', OCHRE);
  d.note('n2', 300, 120, 200, 'Ninth band on the bell left blank. Who left it blank, and were they afraid?', BLUE);
  d.note('n3', 560, 70, 240, 'Ilse corrects the Magister’s commas. He corrects hers. They are the only ones who laugh in the Spire.', PLUM);
  d.text('t2', 1450, 390, 240, 'nine tides, nine turns', INK_BLUE);
  d.image('bell', 860, 150, 270, 300, 'bell', 'Plate of the bell');
  d.note('n4', 1180, 120, 200, 'Fenfire leans towards the sea, whatever the wind.', GREEN);
  d.note('n5', 1190, 300, 240, 'CUT: a fifth faction of salt merchants who want the tides for trade. Too many cooks.', null);

  d.note('n6', 30, 360, 250, 'What does the fen smell like after the Tolling? Salt, peat smoke, and something sweeter nobody mentions.', TEAL);
  d.text('t3', 320, 330, 330, 'Does the Drowned King know he is dead? (yes. he has had time.)');
  d.note('n7', 330, 460, 210, 'A child on the Night of Lanterns sets a light for someone who is not dead yet.', OCHRE);
  d.note('n8', 600, 420, 230, 'Sigrun’s axe was her mother’s. Who was her mother? Fen-born?', RED);

  d.ref('p_sinking', 40, 620, pageRef('sinking'));
  d.ref('p_canto', 40, 700, pageRef('tidewrit_canto'));
  d.ref('p_rule', 40, 780, pageRef('keepers_rule'));
  d.ref('p_ledger', 40, 860, pageRef('ledger'));
  d.text('t4', 300, 650, 320, 'books to write: a cookbook of eel? a Varr genealogy with a page cut out', INK_RED);

  d.note('n9', 680, 560, 230, 'Neth never lies. Make one scene where the truth is the cruellest thing she could say.', PLUM);
  d.note('n10', 960, 520, 200, 'Lantern marks: count one too many and go home. Use it once, late, and say nothing.', GREEN);
  d.note('n11', 1200, 520, 230, 'Varrhold’s empty vault was cut before the Reeve was born. Who ordered it?', RED);
  d.note('n12', 680, 780, 260, 'Second sample ending line: “The fen was dark, and quiet, and nobody thanked us.”', BLUE);
  d.note('n13', 990, 760, 180, 'Bran’s songs as audio notes?', null);
  d.note('n14', 1210, 760, 230, 'Should the map change after the ending? Drowned half redrawn for The Tide Returns.', OCHRE);
  d.text('t5', 320, 900, 360, 'too dark? — no. but somebody should be kind on screen every act.');

  // Pen: a rough spiral for the nine tides, a wavy water line under it all, an arrow to the bell.
  d.stroke(spiral(1570, 240, 110, 4.5), INK_BLUE, 2);
  d.stroke(wavy(40, 1700, 1010, 8, 90), INK_BLUE, 4);
  d.stroke(wavy(60, 1660, 1036, 6, 70), INK_BLUE, 2);
  const [shaft, head] = arrow(960, 470, 1150, 640, 30);
  d.stroke(shaft, INK_RED, 2);
  d.stroke(head, INK_RED, 2);
  d.stroke(loop(485, 360, 195, 52), INK, 2);
  return d.build('bd_loose', 'Loose ideas');
}

export function buildBoards(): Board[] {
  return [plotWall(), factionsWeb(), looseIdeas()];
}
