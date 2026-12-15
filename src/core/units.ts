import type { CSSProperties } from 'react';
import type { PageLayout, PageSizeId } from './types';
import { DEFAULT_FONT_ID, fontCss } from './fonts';

/**
 * Units.
 *
 * App chrome (toolbars, panels, dialogs) is sized in rem, so the whole
 * interface scales with one root font size (see prefs.uiScale).
 *
 * Page content is sized in physical units. A page is so many millimetres wide
 * and its type is so many points tall, exactly as it will print. On screen a
 * sheet element (class `paper`) defines two custom properties:
 *
 *     --mm : the length of one millimetre, in px, at the current zoom
 *     --pt : the length of one point, in px, at the current zoom
 *
 * Everything inside a sheet multiplies by those:  calc(var(--pt) * 12).
 * Zooming changes only the two variables, so proportions never drift, and
 * print/export set them to real `1mm` / `1pt`.
 */

export const PX_PER_MM = 96 / 25.4;
export const PX_PER_PT = 96 / 72;

export const mm = (n: number) => `calc(var(--mm) * ${n})`;
export const pt = (n: number) => `calc(var(--pt) * ${n})`;

export const PAGE_SIZES: Record<Exclude<PageSizeId, 'custom'>, { label: string; widthMm: number; heightMm: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  a5: { label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  letter: { label: 'US Letter (8.5 × 11 in)', widthMm: 215.9, heightMm: 279.4 },
  trade: { label: 'Trade paperback (6 × 9 in)', widthMm: 152.4, heightMm: 228.6 },
  digest: { label: 'Digest (5.5 × 8.5 in)', widthMm: 139.7, heightMm: 215.9 },
  pocket: { label: 'Pocket (4.25 × 6.87 in)', widthMm: 108, heightMm: 174.5 },
};

export const DEFAULT_LAYOUT: PageLayout = {
  size: 'a5',
  widthMm: 148,
  heightMm: 210,
  marginMm: { top: 20, right: 18, bottom: 22, left: 18 },
  fontFamily: DEFAULT_FONT_ID,
  fontSizePt: 11.5,
  lineHeight: 1.5,
  paragraphSpacingPt: 0,
  firstLineIndentEm: 1.4,
  justify: true,
  hyphenate: true,
};

export const PLAIN_LAYOUT: PageLayout = {
  ...DEFAULT_LAYOUT,
  size: 'a4',
  widthMm: 210,
  heightMm: 297,
  marginMm: { top: 25, right: 25, bottom: 25, left: 25 },
  fontSizePt: 12,
  paragraphSpacingPt: 8,
  firstLineIndentEm: 0,
  justify: false,
  hyphenate: false,
};

/** Project layout with a page's overrides applied. */
export function resolveLayout(base: PageLayout, override?: Partial<PageLayout>): PageLayout {
  if (!override) return base;
  return { ...base, ...override, marginMm: { ...base.marginMm, ...(override.marginMm ?? {}) } };
}

/**
 * Inline style for a sheet element at a given zoom (1 = actual size).
 * Sets --mm / --pt plus the layout-derived variables the `paper` class reads.
 */
export function paperStyle(layout: PageLayout, zoom = 1): CSSProperties {
  return {
    '--mm': `${PX_PER_MM * zoom}px`,
    '--pt': `${PX_PER_PT * zoom}px`,
    '--page-w': mm(layout.widthMm),
    '--page-h': mm(layout.heightMm),
    '--page-mt': mm(layout.marginMm.top),
    '--page-mr': mm(layout.marginMm.right),
    '--page-mb': mm(layout.marginMm.bottom),
    '--page-ml': mm(layout.marginMm.left),
    '--page-font': fontCss(layout.fontFamily),
    '--page-size': pt(layout.fontSizePt),
    '--page-leading': String(layout.lineHeight),
    '--page-para-space': pt(layout.paragraphSpacingPt),
    '--page-indent': `${layout.firstLineIndentEm}em`,
    '--page-align': layout.justify ? 'justify' : 'start',
    '--page-hyphens': layout.hyphenate ? 'auto' : 'manual',
  } as CSSProperties;
}

/** Zoom at which a page of `widthMm` exactly fills `availablePx`. */
export function fitWidthZoom(widthMm: number, availablePx: number): number {
  return Math.max(0.25, availablePx / (widthMm * PX_PER_MM));
}
