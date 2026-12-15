/**
 * Fonts available to pages. All are bundled (see src/fonts.ts) so they work
 * offline and render the same on every machine. Documents store the `id`.
 */
export interface FontDef {
  id: string;
  label: string;
  /** CSS font-family value. */
  css: string;
  kind: 'serif' | 'sans' | 'mono';
}

export const FONTS: FontDef[] = [
  { id: 'eb-garamond', label: 'EB Garamond', css: "'EB Garamond Variable', Garamond, Georgia, serif", kind: 'serif' },
  { id: 'source-serif', label: 'Source Serif', css: "'Source Serif 4 Variable', Georgia, serif", kind: 'serif' },
  { id: 'literata', label: 'Literata', css: "'Literata Variable', Georgia, serif", kind: 'serif' },
  { id: 'lora', label: 'Lora', css: "'Lora Variable', Georgia, serif", kind: 'serif' },
  { id: 'crimson-pro', label: 'Crimson Pro', css: "'Crimson Pro Variable', Georgia, serif", kind: 'serif' },
  { id: 'inter', label: 'Inter', css: "'Inter Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'courier-prime', label: 'Courier Prime', css: "'Courier Prime', 'Courier New', monospace", kind: 'mono' },
];

export const DEFAULT_FONT_ID = 'eb-garamond';

export function fontCss(id: string | null | undefined): string {
  return (FONTS.find((f) => f.id === id) ?? FONTS[0]).css;
}

/** Sizes offered in the size picker, in pt. Any number is valid in a document. */
export const FONT_SIZES_PT = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64];
