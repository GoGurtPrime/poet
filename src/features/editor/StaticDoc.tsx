import { Fragment, createElement, type CSSProperties, type ReactNode } from 'react';
import { entityDisplay } from '@/core/richdoc';
import { useProject } from '@/core/store';
import type { Entity, Id, MediaAsset, RichDoc, RichMark, RichNode } from '@/core/types';
import { AudioPlayer, MediaImage } from '@/features/media';
import { cx } from '@/ui';
import { clamp, collectFootnotes } from './docUtils';
import { declsToStyle, paragraphDecls, textStyleDecls } from './styles';
import './editor.css';

/**
 * A read-only rendering of a document, without an editor instance. Uses the
 * same classes as the editor, so inside a `.paper` element it looks the same.
 * Entity references show current names; footnotes are numbered and listed at
 * the end.
 */
export function StaticDoc({ doc, className }: { doc: RichDoc; className?: string }) {
  const entities = useProject((s) => s.entities);
  const media = useProject((s) => s.manifest?.media);
  const notes = collectFootnotes(doc);
  const ctx: Ctx = { entities, media: media ?? {}, footnote: 0 };
  return (
    <div className={cx('poet-doc', className)}>
      {renderChildren(doc, ctx)}
      {notes.length > 0 && (
        <ol className="poet-footnotes">
          {notes.map((n, i) => (
            <li key={`${n.id}:${i}`}>
              <span className="fn-num">{i + 1}.</span>
              <span className="fn-text">{n.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

interface Ctx {
  entities: Record<Id, Entity>;
  media: Record<Id, MediaAsset>;
  /** Footnotes seen so far. */
  footnote: number;
}

const renderChildren = (node: RichNode, ctx: Ctx): ReactNode => node.content?.map((child, i) => <Fragment key={i}>{renderNode(child, ctx)}</Fragment>);

function safeHref(href: unknown): string | undefined {
  if (typeof href !== 'string') return undefined;
  return /^(https?:|mailto:|tel:|#|\/)/i.test(href.trim()) ? href : undefined;
}

function wrapMark(mark: RichMark, inner: ReactNode): ReactNode {
  switch (mark.type) {
    case 'bold':
      return <strong>{inner}</strong>;
    case 'italic':
      return <em>{inner}</em>;
    case 'underline':
      return <u>{inner}</u>;
    case 'strike':
      return <s>{inner}</s>;
    case 'superscript':
      return <sup>{inner}</sup>;
    case 'subscript':
      return <sub>{inner}</sub>;
    case 'link':
      return (
        <a href={safeHref(mark.attrs?.href)} target="_blank" rel="noopener noreferrer nofollow">
          {inner}
        </a>
      );
    case 'highlight':
      return <mark style={mark.attrs?.color ? { backgroundColor: mark.attrs.color } : undefined}>{inner}</mark>;
    case 'textStyle': {
      const style = declsToStyle(textStyleDecls(mark.attrs));
      return style ? <span style={style}>{inner}</span> : inner;
    }
    default:
      return inner;
  }
}

const withMarks = (node: RichNode, inner: ReactNode): ReactNode => (node.marks ?? []).reduceRight((acc, mark) => wrapMark(mark, acc), inner);

function renderNode(node: RichNode, ctx: Ctx): ReactNode {
  switch (node.type) {
    case 'text':
      return withMarks(node, node.text ?? '');

    case 'hardBreak':
      return <br />;

    case 'paragraph': {
      const a = node.attrs;
      return (
        <p style={declsToStyle(paragraphDecls(a))} data-first-line={a?.firstLine || undefined}>
          {node.content?.length ? renderChildren(node, ctx) : <br />}
        </p>
      );
    }

    case 'heading': {
      const level = clamp(Math.round(Number(node.attrs?.level) || 1), 1, 4);
      const style: CSSProperties | undefined = node.attrs?.textAlign ? { textAlign: node.attrs.textAlign } : undefined;
      return createElement(`h${level}`, { style }, renderChildren(node, ctx));
    }

    case 'blockquote':
      return <blockquote>{renderChildren(node, ctx)}</blockquote>;
    case 'bulletList':
      return <ul>{renderChildren(node, ctx)}</ul>;
    case 'orderedList': {
      const start = Number(node.attrs?.start);
      return <ol start={isFinite(start) && start !== 1 ? start : undefined}>{renderChildren(node, ctx)}</ol>;
    }
    case 'listItem':
      return <li>{renderChildren(node, ctx)}</li>;
    case 'horizontalRule':
      return <hr />;
    case 'pageBreak':
      return <div className="page-break" data-page-break="" />;

    case 'columns':
      return (
        <div className="columns" data-columns={node.attrs?.count === 3 ? '3' : '2'}>
          {renderChildren(node, ctx)}
        </div>
      );
    case 'column':
      return <div className="column">{renderChildren(node, ctx)}</div>;

    case 'image': {
      const a = node.attrs ?? {};
      const width = clamp(Math.round(Number(a.widthPct) || 100), 10, 100);
      return (
        <figure className="poet-img" data-img-align={a.align || 'center'} style={{ width: `${width}%` }}>
          <div className="img-frame">
            {a.mediaId && ctx.media[a.mediaId] ? <MediaImage mediaId={a.mediaId} alt={a.alt ?? ''} className="img-el" draggable={false} /> : <div className="media-missing">Image not found in this project</div>}
          </div>
          {a.caption && <figcaption>{a.caption}</figcaption>}
        </figure>
      );
    }

    case 'audio': {
      const a = node.attrs ?? {};
      return (
        <div className="poet-audio">
          {a.mediaId && ctx.media[a.mediaId] ? <AudioPlayer mediaId={a.mediaId} title={a.title || undefined} /> : <div className="media-missing">Audio not found in this project</div>}
        </div>
      );
    }

    case 'footnote': {
      ctx.footnote += 1;
      return (
        <sup className="fn-ref" title={node.attrs?.text || undefined}>
          {ctx.footnote}
        </sup>
      );
    }

    case 'entityRef': {
      const a = node.attrs ?? {};
      const entity = ctx.entities[a.entityId];
      const style = entity?.color ? ({ '--entity-color': entity.color } as CSSProperties) : undefined;
      return withMarks(
        node,
        <span className={cx('entity-ref', !entity && 'is-missing')} style={style}>
          {entityDisplay(entity, a.aliasId, a.fallback)}
        </span>,
      );
    }

    default:
      // Unknown node: show what it holds rather than nothing.
      return node.content ? renderChildren(node, ctx) : null;
  }
}
