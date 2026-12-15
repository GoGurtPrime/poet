import { newId, nowIso } from './ids';
import { emptyDoc } from './richdoc';
import type { ProjectStorage } from './storage';
import {
  FORMAT_NAME,
  FORMAT_VERSION,
  type Board,
  type Cover,
  type Entity,
  type EntityKind,
  type Id,
  type MediaAsset,
  type Page,
  type ProjectManifest,
  type ProjectType,
  type StoryGraph,
  type StoryNode,
} from './types';
import { DEFAULT_LAYOUT, PLAIN_LAYOUT } from './units';

/** Where each part of a project lives on disk. See docs/FORMAT.md. */
export const PATHS = {
  manifest: 'poet.json',
  entities: 'entities.json',
  story: 'story.json',
  page: (id: Id) => `pages/${id}.json`,
  board: (id: Id) => `boards/${id}.json`,
  media: (a: Pick<MediaAsset, 'id' | 'ext'>) => `media/${a.id}.${a.ext}`,
};

export interface ProjectData {
  manifest: ProjectManifest;
  pages: Record<Id, Page>;
  entities: Record<Id, Entity>;
  boards: Record<Id, Board>;
  story: StoryGraph | null;
}

export const DEFAULT_COVER: Cover = { title: '', subtitle: '', author: '', imageMediaId: null, background: '#7b3f38', foreground: '#f6ecd9', blurb: '' };

/** Colours given to endings (lanes), entities and board notes, in order. */
export const PALETTE = ['#b0554b', '#5d7389', '#6e8262', '#b98b3f', '#7d5a78', '#4f8a8b', '#a8683a', '#6b6fa8'];

/* ----------------------------- factories -------------------------- */

export function makePage(title: string, depth: Page['depth'] = 0): Page {
  const t = nowIso();
  return { id: newId('pg'), title, depth, content: emptyDoc(), createdAt: t, updatedAt: t };
}

export function makeEntity(kind: EntityKind, name: string): Entity {
  const t = nowIso();
  return { id: newId('en'), kind, name, aliases: [], color: null, summary: '', fields: [], notes: '', imageMediaId: null, createdAt: t, updatedAt: t };
}

export function makeBoard(name: string): Board {
  const t = nowIso();
  return { id: newId('bd'), name, items: [], strokes: [], connectors: [], view: { x: 0, y: 0, zoom: 1 }, createdAt: t, updatedAt: t };
}

export function makeStoryNode(partial: Partial<StoryNode> & Pick<StoryNode, 'kind' | 'title' | 'lanes' | 'row'>): StoryNode {
  return { id: newId('nd'), summary: '', side: false, entityIds: [], script: [], locationId: null, ...partial };
}

export function makeStory(endingCount: number): StoryGraph {
  const n = Math.max(1, Math.min(12, Math.round(endingCount)));
  const endings = Array.from({ length: n }, (_, i) => ({
    id: newId('end'),
    name: `Ending ${String.fromCharCode(65 + i)}`,
    color: PALETTE[i % PALETTE.length],
    summary: '',
  }));
  const all = endings.map((e) => e.id);
  const start = makeStoryNode({ kind: 'start', title: 'Opening', lanes: all, row: 0 });
  const nodes: StoryNode[] = [start];
  for (const e of endings) nodes.push(makeStoryNode({ kind: 'ending', title: e.name, lanes: [e.id], row: 6, endingId: e.id }));
  return { endings, nodes, edges: [], variables: [] };
}

export interface NewProjectOptions {
  name: string;
  type: ProjectType;
  author?: string;
  /** Branching projects: how many endings to lay out. */
  endings?: number;
}

export function makeProject(opts: NewProjectOptions): ProjectData {
  const t = nowIso();
  const pages: Record<Id, Page> = {};
  const boards: Record<Id, Board> = {};
  let story: StoryGraph | null = null;
  const pageOrder: Id[] = [];
  const addPage = (title: string) => {
    const p = makePage(title);
    pages[p.id] = p;
    pageOrder.push(p.id);
  };
  const addBoard = (name: string) => {
    const b = makeBoard(name);
    boards[b.id] = b;
  };

  switch (opts.type) {
    case 'novel':
      addPage('Chapter 1');
      addBoard('Thought board');
      break;
    case 'branching':
      story = makeStory(opts.endings ?? 3);
      addBoard('Thought board');
      break;
    case 'pages':
      addPage('Page 1');
      break;
    case 'scratch':
      addBoard('Scratch');
      addPage('Notes');
      break;
  }

  const manifest: ProjectManifest = {
    format: FORMAT_NAME,
    formatVersion: FORMAT_VERSION,
    id: newId('pr'),
    name: opts.name.trim() || 'Untitled',
    type: opts.type,
    author: opts.author?.trim() ?? '',
    createdAt: t,
    updatedAt: t,
    layout: opts.type === 'novel' ? { ...DEFAULT_LAYOUT } : { ...PLAIN_LAYOUT },
    pageOrder,
    media: {},
    cover: { ...DEFAULT_COVER },
  };
  return { manifest, pages, entities: {}, boards, story };
}

/* ----------------------------- load / save ------------------------ */

const json = (v: unknown) => JSON.stringify(v, null, 2);

async function readJson<T>(storage: ProjectStorage, path: string): Promise<T | null> {
  const text = await storage.readText(path);
  if (text == null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${path} is not valid JSON.`);
  }
}

export async function isProject(storage: ProjectStorage): Promise<boolean> {
  return (await storage.readText(PATHS.manifest)) != null;
}

export async function loadProject(storage: ProjectStorage): Promise<ProjectData> {
  const manifest = await readJson<ProjectManifest>(storage, PATHS.manifest);
  if (!manifest || manifest.format !== FORMAT_NAME) throw new Error('This folder does not contain a Poet project (no poet.json).');
  if (manifest.formatVersion > FORMAT_VERSION) throw new Error('This project was made with a newer version of Poet.');

  // Fill in anything an older or hand-edited manifest lacks.
  manifest.layout = { ...DEFAULT_LAYOUT, ...manifest.layout, marginMm: { ...DEFAULT_LAYOUT.marginMm, ...manifest.layout?.marginMm } };
  manifest.media ??= {};
  manifest.pageOrder ??= [];
  manifest.author ??= '';
  manifest.cover = { ...DEFAULT_COVER, ...(manifest.cover as Partial<Cover> | undefined) };

  const pages: Record<Id, Page> = {};
  const pageFiles = (await storage.list('pages')).filter((f) => f.endsWith('.json'));
  await Promise.all(
    pageFiles.map(async (f) => {
      const p = await readJson<Page>(storage, `pages/${f}`);
      if (p?.id) pages[p.id] = { ...p, depth: p.depth ?? 0, content: p.content ?? emptyDoc() };
    }),
  );
  // The manifest order is authoritative; reconcile it with the files found.
  const order = manifest.pageOrder.filter((id) => pages[id]);
  for (const id of Object.keys(pages)) if (!order.includes(id)) order.push(id);
  manifest.pageOrder = order;

  const entityList = (await readJson<Entity[]>(storage, PATHS.entities)) ?? [];
  const entities: Record<Id, Entity> = {};
  for (const e of entityList) if (e?.id) entities[e.id] = { ...e, aliases: e.aliases ?? [], fields: e.fields ?? [], notes: e.notes ?? '', summary: e.summary ?? '' };

  const boards: Record<Id, Board> = {};
  const boardFiles = (await storage.list('boards')).filter((f) => f.endsWith('.json'));
  await Promise.all(
    boardFiles.map(async (f) => {
      const b = await readJson<Board>(storage, `boards/${f}`);
      if (b?.id) boards[b.id] = { ...b, items: b.items ?? [], strokes: b.strokes ?? [], connectors: b.connectors ?? [], view: b.view ?? { x: 0, y: 0, zoom: 1 } };
    }),
  );

  const story = await readJson<StoryGraph>(storage, PATHS.story);
  return { manifest, pages, entities, boards, story };
}

/** Write an entire project. Used on creation and import; edits save incrementally. */
export async function saveProject(storage: ProjectStorage, data: ProjectData): Promise<void> {
  await storage.writeText(PATHS.manifest, json(data.manifest));
  await storage.writeText(PATHS.entities, json(Object.values(data.entities)));
  if (data.story) await storage.writeText(PATHS.story, json(data.story));
  for (const p of Object.values(data.pages)) await storage.writeText(PATHS.page(p.id), json(p));
  for (const b of Object.values(data.boards)) await storage.writeText(PATHS.board(b.id), json(b));
}

export const serialize = json;

/** A folder-safe version of a project name. */
export function safeFolderName(name: string): string {
  return name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/\.+$/, '').slice(0, 80) || 'Untitled';
}
