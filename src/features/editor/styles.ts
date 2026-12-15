import type { CSSProperties } from 'react';
import { fontCss } from '@/core/fonts';

/**
 * The CSS that document attributes turn into. Used by the editor's schema
 * (as style strings) and by StaticDoc (as React style objects) so both draw a
 * document the same way. Lengths use --pt / em only.
 */

type Decls = [prop: string, value: string][];

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);

/** Block indent step, in em. */
export const INDENT_STEP_EM = 1.5;
export const MAX_INDENT = 8;

export function textStyleDecls(attrs: Record<string, any> | undefined): Decls {
  const out: Decls = [];
  if (!attrs) return out;
  if (attrs.fontFamily) out.push(['font-family', fontCss(attrs.fontFamily)]);
  const size = num(attrs.fontSizePt);
  if (size != null) out.push(['font-size', `calc(var(--pt) * ${size})`]);
  if (typeof attrs.color === 'string' && attrs.color) out.push(['color', attrs.color]);
  const ls = num(attrs.letterSpacingEm);
  if (ls != null) out.push(['letter-spacing', `${ls}em`]);
  if (attrs.smallCaps) out.push(['font-variant-caps', 'small-caps']);
  return out;
}

export function paragraphDecls(attrs: Record<string, any> | undefined): Decls {
  const out: Decls = [];
  if (!attrs) return out;
  if (attrs.textAlign) out.push(['text-align', attrs.textAlign]);
  const lh = num(attrs.lineHeight);
  if (lh != null) out.push(['line-height', String(lh)]);
  const indent = num(attrs.indent);
  if (indent) out.push(['margin-inline-start', `${indent * INDENT_STEP_EM}em`]);
  const before = num(attrs.spaceBeforePt);
  if (before != null) out.push(['margin-top', `calc(var(--pt) * ${before})`]);
  const after = num(attrs.spaceAfterPt);
  if (after != null) out.push(['margin-bottom', `calc(var(--pt) * ${after})`]);
  return out;
}

export const declsToString = (decls: Decls): string => decls.map(([p, v]) => `${p}: ${v}`).join('; ');

export function declsToStyle(decls: Decls): CSSProperties | undefined {
  if (!decls.length) return undefined;
  const style: Record<string, string> = {};
  for (const [p, v] of decls) style[p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  return style as CSSProperties;
}

/** Colours offered for text. Chosen to sit well on warm paper. */
export const TEXT_COLORS: { label: string; value: string }[] = [
  { label: 'Ink', value: '#2a2019' },
  { label: 'Soft black', value: '#4a4038' },
  { label: 'Grey', value: '#8c7968' },
  { label: 'Brown', value: '#7b5b3e' },
  { label: 'Red', value: '#b0554b' },
  { label: 'Dark red', value: '#8a2f26' },
  { label: 'Ochre', value: '#a3762c' },
  { label: 'Sage', value: '#5c7050' },
  { label: 'Forest', value: '#3f5a3a' },
  { label: 'Slate', value: '#5d7389' },
  { label: 'Navy', value: '#2f4156' },
  { label: 'Plum', value: '#7d5a78' },
];

/** Colours offered for highlighting. */
export const HIGHLIGHT_COLORS: { label: string; value: string }[] = [
  { label: 'Yellow', value: '#f6e7a8' },
  { label: 'Sand', value: '#f1dfc0' },
  { label: 'Rose', value: '#f2d5cd' },
  { label: 'Green', value: '#dbe7cd' },
  { label: 'Blue', value: '#d5e2ee' },
  { label: 'Lilac', value: '#e6d9e8' },
];

export const LINE_HEIGHTS = [1, 1.15, 1.3, 1.5, 1.75, 2];
export const LETTER_SPACINGS: { label: string; value: number | null }[] = [
  { label: 'Tight', value: -0.02 },
  { label: 'Normal', value: null },
  { label: 'Loose', value: 0.05 },
  { label: 'Wide', value: 0.12 },
  { label: 'Very wide', value: 0.25 },
];
