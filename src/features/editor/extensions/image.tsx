import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useProject } from '@/core/store';
import { MediaImage } from '@/features/media';
import { clamp } from '../docUtils';

export type ImageAlign = 'left' | 'center' | 'right' | 'float-left' | 'float-right';
export const IMAGE_ALIGNS: ImageAlign[] = ['left', 'center', 'right', 'float-left', 'float-right'];

export interface ImageAttrs {
  mediaId: string | null;
  alt: string;
  caption: string;
  widthPct: number;
  align: ImageAlign;
}

const pct = (v: unknown) => clamp(Math.round(Number(v) || 100), 10, 100);
const align = (v: unknown): ImageAlign => (IMAGE_ALIGNS.includes(v as ImageAlign) ? (v as ImageAlign) : 'center');

/** An image stored in the project's media folder, with a caption, a width and a placement. */
export const PoetImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      mediaId: { default: null, parseHTML: (el) => el.getAttribute('data-media-id'), renderHTML: (a) => ({ 'data-media-id': a.mediaId }) },
      alt: { default: '', parseHTML: (el) => el.getAttribute('data-alt') ?? '', renderHTML: (a) => (a.alt ? { 'data-alt': a.alt } : {}) },
      caption: { default: '', parseHTML: (el) => el.getAttribute('data-caption') ?? '', renderHTML: (a) => (a.caption ? { 'data-caption': a.caption } : {}) },
      widthPct: { default: 100, parseHTML: (el) => pct(el.getAttribute('data-width-pct')), renderHTML: (a) => ({ 'data-width-pct': String(a.widthPct) }) },
      align: { default: 'center', parseHTML: (el) => align(el.getAttribute('data-img-align')), renderHTML: (a) => ({ 'data-img-align': a.align }) },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-media-id][data-poet-image]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const caption = node.attrs.caption ? [['figcaption', {}, node.attrs.caption]] : [];
    return ['figure', mergeAttributes(HTMLAttributes, { 'data-poet-image': '', class: 'poet-img' }), ...caption];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView, {
      className: 'poet-img',
      // Placement and width sit on the outermost element so floats work.
      attrs: ({ node }) => ({ 'data-img-align': align(node.attrs.align), style: `width: ${pct(node.attrs.widthPct)}%` }),
    });
  },
});

function ImageView({ node, updateAttributes, selected, editor }: ReactNodeViewProps) {
  const attrs = node.attrs as ImageAttrs;
  const known = useProject((s) => (attrs.mediaId ? !!s.manifest?.media[attrs.mediaId] : false));
  const [captionFocus, setCaptionFocus] = useState(false);
  const figure = useRef<HTMLElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);

  // Grow the caption box with its text where `field-sizing` is not supported.
  useEffect(() => {
    const el = captionRef.current;
    if (!el || CSS.supports('field-sizing', 'content')) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  });

  const startResize = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const outer = figure.current?.closest<HTMLElement>('.poet-img');
    const container = outer?.parentElement;
    if (!outer || !container) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const full = container.clientWidth || 1;
    const startWidth = outer.getBoundingClientRect().width;
    const startX = e.clientX;
    // Centred images grow on both sides; right-placed ones grow leftwards.
    const factor = attrs.align === 'center' ? 2 : attrs.align === 'right' || attrs.align === 'float-right' ? -1 : 1;
    let next = pct(attrs.widthPct);
    const move = (ev: PointerEvent) => {
      next = pct(((startWidth + (ev.clientX - startX) * factor) / full) * 100);
      outer.style.width = `${next}%`;
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      if (next !== attrs.widthPct) updateAttributes({ widthPct: next });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };

  const showCaption = !!attrs.caption || captionFocus || (selected && editor.isEditable);
  const leftHandle = attrs.align === 'right' || attrs.align === 'float-right';

  return (
    <NodeViewWrapper as="figure" ref={figure} className={`img-inner${selected ? ' is-selected' : ''}`}>
      <div className="img-frame" data-drag-handle="">
        {known ? (
          <MediaImage mediaId={attrs.mediaId} alt={attrs.alt} className="img-el" draggable={false} />
        ) : (
          <div className="media-missing" role="img" aria-label="Missing image">
            Image not found in this project
          </div>
        )}
        {editor.isEditable && (
          <span
            className={`img-handle${leftHandle ? ' is-left' : ''}`}
            role="slider"
            aria-label="Image width"
            aria-valuemin={10}
            aria-valuemax={100}
            aria-valuenow={pct(attrs.widthPct)}
            onPointerDown={startResize}
          />
        )}
      </div>
      {showCaption && (
        <textarea
          ref={captionRef}
          className="img-caption"
          rows={1}
          value={attrs.caption ?? ''}
          placeholder="Caption"
          aria-label="Caption"
          readOnly={!editor.isEditable}
          draggable={false}
          onChange={(e) => updateAttributes({ caption: e.target.value.replace(/\n/g, ' ') })}
          onFocus={() => setCaptionFocus(true)}
          onBlur={() => setCaptionFocus(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault();
              editor.commands.focus();
            }
          }}
        />
      )}
    </NodeViewWrapper>
  );
}
