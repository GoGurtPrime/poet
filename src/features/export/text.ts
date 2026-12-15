import JSZip from 'jszip';
import { entityDisplay } from '@/core/richdoc';
import type { Entity, Id, MediaAsset, RichMark, RichNode } from '@/core/types';
import { trimBlocks } from './html';
import { chaptersOf, coverInfo, safeHref, slug, type Chapter, type ExportSource, type MediaBytes } from './model';

/**
 * Markdown and plain text. Both walk the same block structure; Markdown keeps
 * emphasis, links, lists and footnotes, plain text keeps words and order.
 */

export interface TextOptions {
  /** Markdown: one file, or a zip with one file per chapter and a media folder. */
  split: boolean;
  sections: 'breaks' | 'titles';
}

export const DEFAULT_TEXT_OPTIONS: TextOptions = { split: false, sections: 'breaks' };

interface Ctx {
  plain: boolean;
  entities: Record<Id, Entity>;
  media: Record<Id, MediaAsset>;
  /** Path of a media file for links, or null when files are not included. */
  mediaPath(id: Id): string | null;
  notes: { n: number; text: string }[];
  nextNote: number;
}

/* ----------------------------- inline ------------------------------ */

const MD_ESCAPE = /([\\`*_[\]<>~|])/g;
const escMd = (s: string) => s.replace(MD_ESCAPE, '\\$1');

type Seg = { text: string; marks: string; href?: string; raw?: boolean };

function markKey(marks: RichMark[] | undefined): { key: string; href?: string } {
  const set: string[] = [];
  let href: string | undefined;
  for (const m of marks ?? []) {
    if (m.type === 'link') {
      const h = safeHref(m.attrs?.href);
      if (h) href = h;
    } else if (['bold', 'italic', 'strike', 'underline', 'superscript', 'subscript', 'highlight'].includes(m.type)) set.push(m.type);
  }
  return { key: set.sort().join(' '), href };
}

const WRAP: Record<string, [string, string]> = {
  bold: ['**', '**'],
  italic: ['*', '*'],
  strike: ['~~', '~~'],
  underline: ['<u>', '</u>'],
  superscript: ['<sup>', '</sup>'],
  subscript: ['<sub>', '</sub>'],
  highlight: ['<mark>', '</mark>'],
};
// Inner to outer.
const WRAP_ORDER = ['subscript', 'superscript', 'highlight', 'underline', 'strike', 'italic', 'bold'];

function wrapSeg(s: Seg): string {
  if (s.raw) return s.text;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.text)!;
  let core = m[2];
  if (!core) return s.text;
  const marks = s.marks ? s.marks.split(' ') : [];
  for (const k of WRAP_ORDER) if (marks.includes(k)) core = WRAP[k][0] + core + WRAP[k][1];
  if (s.href) core = `[${core}](${s.href.replace(/[()\s]/g, (c) => encodeURIComponent(c))})`;
  return m[1] + core + m[3];
}

function inline(nodes: RichNode[] | undefined, ctx: Ctx): string {
  if (ctx.plain) {
    let out = '';
    for (const n of nodes ?? []) {
      if (n.type === 'text') out += n.text ?? '';
      else if (n.type === 'hardBreak') out += '\n';
      else if (n.type === 'entityRef') out += entityDisplay(ctx.entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback);
      else if (n.type === 'footnote') {
        const k = ctx.nextNote++;
        ctx.notes.push({ n: k, text: String(n.attrs?.text ?? '') });
        out += `[${k}]`;
      } else if (n.content) out += inline(n.content, ctx);
    }
    return out;
  }
  const segs: Seg[] = [];
  const push = (text: string, marks: RichMark[] | undefined) => {
    const { key, href } = markKey(marks);
    const last = segs[segs.length - 1];
    if (last && !last.raw && last.marks === key && last.href === href) last.text += text;
    else segs.push({ text, marks: key, href });
  };
  for (const n of nodes ?? []) {
    if (n.type === 'text') push(escMd(n.text ?? ''), n.marks);
    else if (n.type === 'entityRef') push(escMd(entityDisplay(ctx.entities[n.attrs?.entityId], n.attrs?.aliasId, n.attrs?.fallback)), n.marks);
    else if (n.type === 'hardBreak') segs.push({ text: '\\\n', marks: '', raw: true });
    else if (n.type === 'footnote') {
      const k = ctx.nextNote++;
      ctx.notes.push({ n: k, text: String(n.attrs?.text ?? '') });
      segs.push({ text: `[^${k}]`, marks: '', raw: true });
    } else if (n.content) segs.push({ text: inline(n.content, ctx), marks: '', raw: true });
  }
  return segs.map(wrapSeg).join('');
}

/* ----------------------------- blocks ------------------------------ */

const indentLines = (text: string, first: string, rest: string) =>
  text
    .split('\n')
    .map((l, i) => (i === 0 ? first : l ? rest : '') + l)
    .join('\n');

/** Blocks joined by blank lines. */
function blocks(nodes: RichNode[] | undefined, ctx: Ctx, headingBase: number): string {
  return (nodes ?? [])
    .map((n) => block(n, ctx, headingBase))
    .filter((s) => s !== null)
    .join('\n\n');
}

function block(n: RichNode, ctx: Ctx, headingBase: number): string | null {
  const a = n.attrs ?? {};
  switch (n.type) {
    case 'paragraph': {
      const t = inline(n.content, ctx);
      if (!t.trim()) return null;
      // Keep a paragraph that starts like a list or heading from becoming one.
      return ctx.plain ? t : t.replace(/^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s)/, (_m, sp, mk) => `${sp}\\${mk}`);
    }
    case 'heading': {
      const t = inline(n.content, ctx);
      if (ctx.plain) return t;
      const level = Math.max(1, Math.min(6, (Number(a.level) || 1) + headingBase));
      return `${'#'.repeat(level)} ${t.replace(/\n/g, ' ')}`;
    }
    case 'blockquote': {
      const inner = blocks(n.content, ctx, headingBase);
      return inner
        .split('\n')
        .map((l) => (ctx.plain ? '    ' : '> ') + l)
        .map((l) => l.trimEnd())
        .join('\n');
    }
    case 'bulletList':
    case 'orderedList': {
      let k = Number(a.start) || 1;
      return (n.content ?? [])
        .map((li) => {
          const marker = n.type === 'bulletList' ? '- ' : `${k++}. `;
          const body = (li.content ?? []).map((c) => block(c, ctx, headingBase)).filter((s) => s !== null).join('\n\n');
          return indentLines(body || '', marker, ' '.repeat(marker.length));
        })
        .join('\n');
    }
    case 'horizontalRule':
      return '* * *';
    case 'pageBreak':
      return ctx.plain ? '\f' : '<div style="page-break-after: always"></div>';
    case 'image': {
      const caption = typeof a.caption === 'string' ? a.caption.trim() : '';
      const alt = typeof a.alt === 'string' && a.alt.trim() ? a.alt.trim() : caption;
      const path = a.mediaId ? ctx.mediaPath(a.mediaId) : null;
      if (ctx.plain || !path) return caption || alt ? (ctx.plain ? `[Image: ${caption || alt}]` : `*[Image: ${escMd(caption || alt)}]*`) : null;
      return `![${escMd(alt)}](${path})` + (caption ? `\n\n*${escMd(caption)}*` : '');
    }
    case 'audio': {
      const title = (typeof a.title === 'string' && a.title.trim()) || ctx.media[a.mediaId]?.name || 'Audio';
      const path = a.mediaId ? ctx.mediaPath(a.mediaId) : null;
      if (ctx.plain) return `[Audio: ${title}]`;
      return path ? `[Audio: ${escMd(title)}](${path})` : `*[Audio: ${escMd(title)}]*`;
    }
    case 'columns':
    case 'column':
      return blocks(n.content, ctx, headingBase) || null;
    default:
      return n.content ? blocks(n.content, ctx, headingBase) || null : null;
  }
}

/* ----------------------------- chapters ---------------------------- */

const GENERIC_TITLE = /^(chapter|page|text|note|untitled)(\s+\d+)?$/i;
const chapterName = (ch: Chapter) => {
  const t = ch.page.title.trim();
  return !t || GENERIC_TITLE.test(t) ? t || `Chapter ${ch.number}` : t;
};

function chapterText(ch: Chapter, ctx: Ctx, opts: TextOptions): string {
  const title = chapterName(ch);
  const parts: string[] = [ctx.plain ? `${title.toUpperCase()}\n${'='.repeat(Math.min(60, title.length))}` : `# ${escMd(title)}`];
  [ch.page, ...ch.sections].forEach((page, i) => {
    if (i > 0) {
      if (opts.sections === 'titles' && page.title.trim()) {
        parts.push(ctx.plain ? page.title.trim() : `${page.depth === 2 ? '###' : '##'} ${escMd(page.title.trim())}`);
      } else parts.push(ctx.plain ? '* * *' : '* * *');
    }
    // Headings inside a page sit under the chapter (#) and section (##) levels.
    const body = blocks(trimBlocks(page.content.content), ctx, opts.sections === 'titles' ? 2 : 1);
    if (body) parts.push(body);
  });
  if (ctx.notes.length) {
    parts.push(
      ctx.plain
        ? 'Notes\n\n' + ctx.notes.map((n) => `[${n.n}] ${n.text}`).join('\n')
        : ctx.notes.map((n) => `[^${n.n}]: ${escMd(n.text).replace(/\n/g, ' ')}`).join('\n'),
    );
    ctx.notes = [];
  }
  return parts.join('\n\n');
}

function makeCtx(src: ExportSource, plain: boolean, mediaPath: (id: Id) => string | null): Ctx {
  return { plain, entities: src.entities, media: src.manifest.media, mediaPath, notes: [], nextNote: 1 };
}

function yamlString(s: string) {
  return JSON.stringify(s);
}

/** The whole project as one Markdown file. Images are mentioned, not linked. */
export function buildMarkdown(src: ExportSource, opts: TextOptions): string {
  const info = coverInfo(src.manifest);
  const ctx = makeCtx(src, false, () => null);
  const front = ['---', `title: ${yamlString(info.title)}`];
  if (info.subtitle) front.push(`subtitle: ${yamlString(info.subtitle)}`);
  if (info.author) front.push(`author: ${yamlString(info.author)}`);
  front.push('---');
  // Footnote numbers run through the whole file so labels stay unique.
  const chapters = chaptersOf(src).map((ch) => chapterText(ch, ctx, opts));
  return [front.join('\n'), ...chapters].join('\n\n\n') + '\n';
}

/** One Markdown file per chapter, plus media/ with the images and audio they use. */
export async function buildMarkdownZip(src: ExportSource, opts: TextOptions, media: MediaBytes): Promise<Blob> {
  const zip = new JSZip();
  const used = new Map<Id, string>();
  const mediaPath = (id: Id) => {
    const f = media[id];
    if (!f) return null;
    let p = used.get(id);
    if (!p) {
      const base = slug(f.asset.name.replace(/\.[^.]+$/, ''), 'file');
      p = `media/${base}-${id.slice(-6)}.${f.asset.ext}`;
      used.set(id, p);
      zip.file(p, f.bytes);
    }
    return p;
  };
  const info = coverInfo(src.manifest);
  const index: string[] = [`# ${escMd(info.title)}`];
  if (info.subtitle) index.push(`*${escMd(info.subtitle)}*`);
  if (info.author) index.push(escMd(info.author));
  const list: string[] = [];
  for (const ch of chaptersOf(src)) {
    const ctx = makeCtx(src, false, mediaPath);
    const name = `${String(ch.number).padStart(2, '0')}-${slug(chapterName(ch), 'chapter')}.md`;
    zip.file(name, chapterText(ch, ctx, opts) + '\n');
    list.push(`${ch.number}. [${escMd(chapterName(ch))}](${name})`);
  }
  index.push(list.join('\n'));
  zip.file('README.md', index.join('\n\n') + '\n');
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

/** Plain text, UTF-8. */
export function buildPlainText(src: ExportSource, opts: TextOptions): string {
  const info = coverInfo(src.manifest);
  const head = [info.title.toUpperCase()];
  if (info.subtitle) head.push(info.subtitle);
  if (info.author) head.push(`by ${info.author}`);
  const ctx = makeCtx(src, true, () => null);
  const chapters = chaptersOf(src).map((ch) => {
    ctx.nextNote = 1;
    return chapterText(ch, ctx, opts);
  });
  return [head.join('\n'), ...chapters].join('\n\n\n\n') + '\n';
}
