import { PALETTE } from '@/core/project';

/** Note colours: the project palette, shown as soft tints. Null = plain paper. */
export const NOTE_COLORS: (string | null)[] = [PALETTE[3], PALETTE[0], PALETTE[2], PALETTE[1], PALETTE[4], PALETTE[5], null];
export const DEFAULT_NOTE_COLOR = PALETTE[3];

/** Background of a note in a given colour. */
export const noteBg = (c: string | null | undefined) => (c ? `color-mix(in srgb, ${c} 17%, #fdfaf4)` : '#fdfaf4');
export const noteEdge = (c: string | null | undefined) => (c ? `color-mix(in srgb, ${c} 38%, #dccdb5)` : '#dccdb5');

/** Inks for pen strokes, text items and connectors. */
export const INKS = ['#2a2019', '#b0554b', '#5d7389', '#6e8262', '#b98b3f'];
export const INK_NAMES = ['Ink', 'Red', 'Blue', 'Green', 'Ochre'];
export const PEN_WIDTHS = [2, 4, 9];
export const PEN_WIDTH_NAMES = ['Fine', 'Medium', 'Broad'];

export const colorName = (c: string | null) => {
  const names: Record<string, string> = {
    [PALETTE[0]]: 'Red',
    [PALETTE[1]]: 'Blue',
    [PALETTE[2]]: 'Green',
    [PALETTE[3]]: 'Ochre',
    [PALETTE[4]]: 'Plum',
    [PALETTE[5]]: 'Teal',
  };
  return c ? (names[c] ?? INK_NAMES[INKS.indexOf(c)] ?? c) : 'Plain';
};

/** Default sizes of new items, in board units. */
export const SIZES = {
  note: { w: 200, h: 140 },
  text: { w: 240, h: 40 },
  audio: { w: 280, h: 96 },
  ref: { w: 230, h: 64 },
  imageMax: 320,
};
export const MIN_SIZE = { w: 60, h: 32 };
