import { describe, expect, it } from 'vitest';
import type { Entity, RichNode } from '@/core/types';
import { countWords, docText } from '@/core/richdoc';
import { demoMedia, demoSvgSources } from './art';
import { buildBoards } from './boards';
import { en, nd, pg } from './kit';
import { buildTexts } from './texts';
import { BEATS, ENTITIES } from './world';

const entities: Record<string, Entity> = Object.fromEntries(ENTITIES.map((e) => [e.id, e]));

function walk(n: RichNode, fn: (n: RichNode) => void) {
  fn(n);
  n.content?.forEach((c) => walk(c, fn));
}

/**
 * A minimal XML well-formedness check: every tag is closed in order, attribute
 * values are quoted, there is exactly one root and it is <svg>, and text holds
 * no stray markup characters.
 */
function checkXml(src: string): string | null {
  const stack: string[] = [];
  let roots = 0;
  let rootName = '';
  let pos = 0;
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*"[^"<]*")*)\s*(\/?)>/y;
  while (pos < src.length) {
    const lt = src.indexOf('<', pos);
    const text = src.slice(pos, lt === -1 ? src.length : lt);
    if (text.includes('>')) return `stray ">" near ${pos}`;
    if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(text)) return `bare "&" near ${pos}`;
    if (text.trim() && stack.length === 0) return `text outside the root near ${pos}`;
    if (lt === -1) break;
    tag.lastIndex = lt;
    const m = tag.exec(src);
    if (!m) return `malformed tag near ${lt}: ${src.slice(lt, lt + 60)}`;
    const [, close, name, attrs, selfClose] = m;
    const names = [...attrs.matchAll(/([\w:.-]+)\s*=/g)].map((a) => a[1]);
    if (new Set(names).size !== names.length) return `duplicate attribute in <${name}>`;
    if (close) {
      if (stack.pop() !== name) return `unexpected </${name}>`;
    } else {
      if (stack.length === 0) {
        roots++;
        rootName = name;
      }
      if (!selfClose) stack.push(name);
    }
    pos = tag.lastIndex;
  }
  if (stack.length) return `unclosed <${stack[stack.length - 1]}>`;
  if (roots !== 1) return `${roots} root elements`;
  if (rootName !== 'svg') return `root is <${rootName}>`;
  return null;
}

describe('demo texts', () => {
  const { pages, media, coverMediaId } = buildTexts();
  const mediaIds = new Set(demoMedia().map((m) => m.asset.id));

  it('has the pages the story embeds, with unique ids', () => {
    const ids = pages.map((p) => p.id);
    for (const key of ['sinking', 'tidewrit_canto', 'reeve_letter']) expect(ids).toContain(pg(key));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('nests pages under a top-level page', () => {
    expect(pages[0].depth).toBe(0);
  });

  it('returns the media and a cover that exists', () => {
    expect(media.map((m) => m.asset.id).sort()).toEqual([...mediaIds].sort());
    expect(mediaIds.has(coverMediaId)).toBe(true);
  });

  it('only refers to entities and aliases that exist', () => {
    let refs = 0;
    for (const p of pages) {
      walk(p.content, (n) => {
        if (n.type !== 'entityRef') return;
        refs++;
        const e = entities[n.attrs?.entityId];
        expect(e, `${p.id}: ${n.attrs?.entityId}`).toBeDefined();
        if (n.attrs?.aliasId) expect(e.aliases.map((a) => a.id), `${p.id}: ${n.attrs.aliasId}`).toContain(n.attrs.aliasId);
      });
    }
    expect(refs).toBeGreaterThanOrEqual(60);
  });

  it('uses only images that exist, and all four of them', () => {
    const used = new Set<string>();
    for (const p of pages) {
      walk(p.content, (n) => {
        if (n.type !== 'image') return;
        expect(mediaIds.has(n.attrs?.mediaId), `${p.id}: ${n.attrs?.mediaId}`).toBe(true);
        used.add(n.attrs?.mediaId);
      });
    }
    for (const key of ['map', 'bell', 'sigils']) expect(used.has(`md_${key}`)).toBe(true);
  });

  it('has at least ten footnotes, with unique ids', () => {
    const ids: string[] = [];
    for (const p of pages) walk(p.content, (n) => n.type === 'footnote' && ids.push(n.attrs?.id));
    expect(ids.length).toBeGreaterThanOrEqual(10);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('is a readable length', () => {
    const words = pages.reduce((sum, p) => sum + countWords(docText(p.content, entities)), 0);
    expect(words).toBeGreaterThanOrEqual(4000);
    expect(words).toBeLessThanOrEqual(8000);
  });

  it('never leaves an empty text node', () => {
    for (const p of pages) walk(p.content, (n) => n.type === 'text' && expect(n.text, p.id).toBeTruthy());
  });
});

describe('demo art', () => {
  it('is well-formed SVG with no outside references', () => {
    for (const [key, svg] of Object.entries(demoSvgSources())) {
      expect(checkXml(svg), key).toBeNull();
      expect(svg, key).not.toMatch(/href|url\(/i);
    }
  });

  it('checks malformed XML', () => {
    expect(checkXml('<svg><g></svg>')).not.toBeNull();
    expect(checkXml('<svg a="1"/><svg/>')).not.toBeNull();
    expect(checkXml('<svg>a & b</svg>')).not.toBeNull();
    expect(checkXml('<svg><g x="1"/></svg>')).toBeNull();
  });
});

describe('demo boards', () => {
  const boards = buildBoards();
  const { pages } = buildTexts();
  const pageIds = new Set(pages.map((p) => p.id));
  const entityIds = new Set(ENTITIES.map((e) => e.id));
  const nodeIds = new Set(Object.values(BEATS).map(nd));
  const mediaIds = new Set(demoMedia().map((m) => m.asset.id));

  it('has the three boards with fixed ids', () => {
    expect(boards.map((b) => b.id)).toEqual(['bd_plot', 'bd_factions', 'bd_loose']);
  });

  it('links only to things that exist', () => {
    for (const b of boards) {
      for (const item of b.items) {
        if (item.type === 'ref') {
          const r = item.ref!;
          expect(r, item.id).toBeDefined();
          if (r.kind === 'entity') expect(entityIds.has(r.id), `${item.id}: ${r.id}`).toBe(true);
          else if (r.kind === 'page') expect(pageIds.has(r.id), `${item.id}: ${r.id}`).toBe(true);
          else if (r.kind === 'node') expect(nodeIds.has(r.id), `${item.id}: ${r.id}`).toBe(true);
        }
        if (item.type === 'image') expect(mediaIds.has(item.mediaId!), item.id).toBe(true);
      }
    }
  });

  it('has unique item ids and z values, and connectors between its own items', () => {
    for (const b of boards) {
      const ids = b.items.map((i) => i.id);
      expect(new Set(ids).size, b.id).toBe(ids.length);
      expect(new Set(b.items.map((i) => i.z)).size, b.id).toBe(ids.length);
      const own = new Set(ids);
      for (const c of b.connectors) {
        expect(own.has(c.from), `${b.id} ${c.id}`).toBe(true);
        expect(own.has(c.to), `${b.id} ${c.id}`).toBe(true);
      }
      const strokeIds = b.strokes.map((s) => s.id);
      expect(new Set([...strokeIds, ...b.connectors.map((c) => c.id), ...ids]).size).toBe(strokeIds.length + b.connectors.length + ids.length);
      for (const s of b.strokes) expect(s.points.length % 2, s.id).toBe(0);
    }
  });

  it('shows the plot wall with at least eight story beats and every ending', () => {
    const plot = boards[0];
    const beats = plot.items.filter((i) => i.ref?.kind === 'node').map((i) => i.ref!.id);
    expect(beats.length).toBeGreaterThanOrEqual(8);
    for (const key of [BEATS.endSilence, BEATS.endReeve, BEATS.endTide, BEATS.endWarden]) expect(beats).toContain(nd(key));
  });

  it('puts the main characters and all four groups on the faction web', () => {
    const web = boards[1];
    const ents = new Set(web.items.filter((i) => i.ref?.kind === 'entity').map((i) => i.ref!.id));
    for (const key of ['concord', 'housevarr', 'fenwardens', 'choir', 'halvard', 'sigrun', 'ashdell', 'ilse', 'ysolde', 'neth']) expect(ents.has(en(key)), key).toBe(true);
  });

  it('keeps each board within a browsable area', () => {
    for (const b of boards) {
      const x1 = Math.max(...b.items.map((i) => i.x + i.w));
      const y1 = Math.max(...b.items.map((i) => i.y + i.h));
      expect(Math.min(...b.items.map((i) => i.x))).toBeGreaterThanOrEqual(0);
      expect(x1, b.id).toBeLessThanOrEqual(2400);
      expect(y1, b.id).toBeLessThanOrEqual(1500);
      expect(b.view.zoom).toBeGreaterThanOrEqual(0.45);
    }
  });
});
