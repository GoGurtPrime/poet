import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { Draft } from 'immer';
import { newId, nowIso } from './ids';
import { PATHS, isProject, loadProject, makeBoard, makeEntity, makePage, makeProject, safeFolderName, saveProject, serialize, type NewProjectOptions, type ProjectData } from './project';
import { PROJECT_TYPES } from './projectTypes';
import { rewriteEntityRefs } from './richdoc';
import { BrowserStorage, FolderStorage, removeRecent, requestPersistence, saveRecent, type ProjectStorage, type RecentProject } from './storage';
import type { Board, Entity, EntityKind, Id, MediaAsset, Page, ProjectManifest, RichDoc, StoryGraph, Tab, TabKind, ToolId } from './types';

/**
 * The open project and the workspace around it.
 *
 * State is immutable (immer). Read it with the `useProject` hook and change it
 * only through the functions exported from this file; they record what changed
 * so it can be saved. Saving is automatic and incremental: each page, each
 * board, the entity list, the story and the manifest are separate files and
 * only the ones touched are rewritten.
 */

export type SaveState = 'saved' | 'pending' | 'saving' | 'error';

export interface ProjectState {
  status: 'none' | 'opening' | 'ready';
  location: 'folder' | 'browser' | null;
  manifest: ProjectManifest | null;
  pages: Record<Id, Page>;
  entities: Record<Id, Entity>;
  boards: Record<Id, Board>;
  story: StoryGraph | null;
  /**
   * Bumped for a page whenever its content is changed by something other than
   * its own editor (find & replace, entity deletion, import). Editors watch
   * this and reload the content when it changes.
   */
  pageRevs: Record<Id, number>;
  saveState: SaveState;
  saveError: string | null;

  tabs: Tab[];
  activeTabId: string | null;
  activeTool: ToolId;
  /** Whether the side panel (desktop) / drawer (mobile) is showing. */
  panelOpen: boolean;
}

const initial: ProjectState = {
  status: 'none',
  location: null,
  manifest: null,
  pages: {},
  entities: {},
  boards: {},
  story: null,
  pageRevs: {},
  saveState: 'saved',
  saveError: null,
  tabs: [],
  activeTabId: null,
  activeTool: 'pages',
  panelOpen: true,
};

export const useProject = create<ProjectState>()(immer(() => initial));

const mutate = (fn: (s: Draft<ProjectState>) => void) => useProject.setState(fn);
export const getProject = () => useProject.getState();

/* ------------------------------------------------------------------ */
/* Saving                                                             */
/* ------------------------------------------------------------------ */

let storage: ProjectStorage | null = null;
const dirty = { manifest: false, entities: false, story: false, pages: new Set<Id>(), boards: new Set<Id>(), removed: new Set<string>() };
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveChain: Promise<void> = Promise.resolve();

type DirtyTarget = { manifest?: boolean; entities?: boolean; story?: boolean; page?: Id; board?: Id; removed?: string };

function markDirty(t: DirtyTarget) {
  if (t.manifest) dirty.manifest = true;
  if (t.entities) dirty.entities = true;
  if (t.story) dirty.story = true;
  if (t.page) dirty.pages.add(t.page);
  if (t.board) dirty.boards.add(t.board);
  if (t.removed) dirty.removed.add(t.removed);
  if (getProject().saveState !== 'pending') mutate((s) => void (s.saveState = 'pending'));
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flush(), 700);
}

/** Write everything that has changed. Resolves when the write has finished. */
export function flush(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  saveChain = saveChain.then(async () => {
    const st = storage;
    const s = getProject();
    if (!st || !s.manifest) return;
    const work = { manifest: dirty.manifest, entities: dirty.entities, story: dirty.story, pages: [...dirty.pages], boards: [...dirty.boards], removed: [...dirty.removed] };
    if (!work.manifest && !work.entities && !work.story && !work.pages.length && !work.boards.length && !work.removed.length) {
      if (s.saveState === 'pending') mutate((d) => void (d.saveState = 'saved'));
      return;
    }
    dirty.manifest = dirty.entities = dirty.story = false;
    dirty.pages.clear();
    dirty.boards.clear();
    dirty.removed.clear();
    mutate((d) => void (d.saveState = 'saving'));
    try {
      for (const path of work.removed) await st.remove(path);
      for (const id of work.pages) if (s.pages[id]) await st.writeText(PATHS.page(id), serialize(s.pages[id]));
      for (const id of work.boards) if (s.boards[id]) await st.writeText(PATHS.board(id), serialize(s.boards[id]));
      if (work.entities) await st.writeText(PATHS.entities, serialize(Object.values(s.entities)));
      if (work.story && s.story) await st.writeText(PATHS.story, serialize(s.story));
      // The manifest is always rewritten so updatedAt reflects the last change.
      await st.writeText(PATHS.manifest, serialize({ ...s.manifest, updatedAt: nowIso() }));
      mutate((d) => {
        if (d.saveState === 'saving') d.saveState = 'saved';
        d.saveError = null;
      });
    } catch (err) {
      // Put the work back so the next attempt retries it.
      if (work.manifest) dirty.manifest = true;
      if (work.entities) dirty.entities = true;
      if (work.story) dirty.story = true;
      work.pages.forEach((id) => dirty.pages.add(id));
      work.boards.forEach((id) => dirty.boards.add(id));
      work.removed.forEach((p) => dirty.removed.add(p));
      mutate((d) => {
        d.saveState = 'error';
        d.saveError = err instanceof Error ? err.message : String(err);
      });
    }
  });
  return saveChain;
}

if (typeof window !== 'undefined') {
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
  window.addEventListener('pagehide', () => void flush());
}

/* ------------------------------------------------------------------ */
/* Opening, creating, closing                                         */
/* ------------------------------------------------------------------ */

const uiKey = (id: Id) => `poet:ui:${id}`;

function persistUi() {
  const s = getProject();
  if (!s.manifest) return;
  try {
    localStorage.setItem(uiKey(s.manifest.id), JSON.stringify({ tabs: s.tabs, activeTabId: s.activeTabId, activeTool: s.activeTool }));
  } catch {
    /* storage full or unavailable; not important */
  }
}

function tabExists(data: ProjectData, t: Tab): boolean {
  switch (t.kind) {
    case 'page':
      return !!data.pages[t.refId ?? ''];
    case 'entity':
      return !!data.entities[t.refId ?? ''];
    case 'board':
      return !!data.boards[t.refId ?? ''];
    case 'node':
      return !!data.story?.nodes.some((n) => n.id === t.refId);
    case 'story':
      return !!data.story;
    default:
      return true;
  }
}

async function enter(st: ProjectStorage, data: ProjectData, handle?: FileSystemDirectoryHandle) {
  storage = st;
  const def = PROJECT_TYPES[data.manifest.type];

  let tabs: Tab[] = [];
  let activeTabId: string | null = null;
  let activeTool: ToolId = def.tools[0];
  try {
    const saved = JSON.parse(localStorage.getItem(uiKey(data.manifest.id)) ?? 'null');
    if (saved) {
      tabs = (saved.tabs as Tab[]).filter((t) => tabExists(data, t));
      activeTabId = tabs.some((t) => t.id === saved.activeTabId) ? saved.activeTabId : (tabs[0]?.id ?? null);
      if (def.tools.includes(saved.activeTool)) activeTool = saved.activeTool;
    }
  } catch {
    /* ignore a corrupt entry */
  }
  if (!tabs.length) {
    const first: Tab | null =
      data.manifest.type === 'branching' && data.story
        ? { id: 'story:', kind: 'story' }
        : data.manifest.type === 'scratch' && Object.keys(data.boards).length
          ? { id: `board:${Object.keys(data.boards)[0]}`, kind: 'board', refId: Object.keys(data.boards)[0] }
          : data.manifest.pageOrder[0]
            ? { id: `page:${data.manifest.pageOrder[0]}`, kind: 'page', refId: data.manifest.pageOrder[0] }
            : null;
    if (first) {
      tabs = [first];
      activeTabId = first.id;
    }
  }

  useProject.setState({
    ...initial,
    status: 'ready',
    location: st.location,
    manifest: data.manifest,
    pages: data.pages,
    entities: data.entities,
    boards: data.boards,
    story: data.story,
    tabs,
    activeTabId,
    activeTool,
    panelOpen: typeof window === 'undefined' || window.innerWidth >= 768,
  });

  await saveRecent({ id: data.manifest.id, name: data.manifest.name, type: data.manifest.type, location: st.location, handle, lastOpened: nowIso() });
  if (st.location === 'browser') void requestPersistence();
}

/** Ask the user for a folder. Returns null if they cancel. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

export type CreateProjectOptions = NewProjectOptions &
  (
    | { location: 'browser' }
    | {
        location: 'folder';
        /** The folder the user picked. */
        parent: FileSystemDirectoryHandle;
        /** Make a sub-folder named after the project, or use `parent` itself. */
        createFolder: boolean;
      }
  );

/** Create a project, write it, and open it. Throws with a readable message on failure. */
export async function createProject(opts: CreateProjectOptions): Promise<void> {
  await closeProject();
  mutate((s) => void (s.status = 'opening'));
  try {
    const data = makeProject(opts);
    let st: ProjectStorage;
    let handle: FileSystemDirectoryHandle | undefined;
    if (opts.location === 'folder') {
      handle = opts.createFolder ? await opts.parent.getDirectoryHandle(safeFolderName(opts.name), { create: true }) : opts.parent;
      st = new FolderStorage(handle);
      if (await isProject(st)) throw new Error(`"${handle.name}" already contains a Poet project. Open it instead, or choose another folder.`);
    } else {
      st = new BrowserStorage(data.manifest.id);
    }
    await saveProject(st, data);
    await enter(st, data, handle);
  } catch (err) {
    mutate((s) => void (s.status = 'none'));
    throw err;
  }
}

/** Open a project from an existing storage (used by import). */
export async function openFromStorage(st: ProjectStorage, handle?: FileSystemDirectoryHandle): Promise<void> {
  await closeProject();
  mutate((s) => void (s.status = 'opening'));
  try {
    const data = await loadProject(st);
    await enter(st, data, handle);
  } catch (err) {
    mutate((s) => void (s.status = 'none'));
    throw err;
  }
}

/** Ask for a folder and open the project in it. Resolves false if cancelled. */
export async function openFolderProject(): Promise<boolean> {
  const handle = await pickFolder();
  if (!handle) return false;
  await openFromStorage(new FolderStorage(handle), handle);
  return true;
}

/** Reopen a project from the recent list. Must be called from a user gesture. */
export async function openRecent(recent: RecentProject): Promise<void> {
  if (recent.location === 'folder') {
    const handle = recent.handle;
    if (!handle) throw new Error('The folder for this project is no longer known. Use "Open folder" to find it again.');
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') throw new Error('Permission to use the folder was not given.');
    await openFromStorage(new FolderStorage(handle), handle);
  } else {
    await openFromStorage(new BrowserStorage(recent.id));
  }
}

export async function closeProject(): Promise<void> {
  if (!storage) return;
  persistUi();
  await flush();
  storage = null;
  for (const p of mediaUrls.values()) void p.then((u) => u && URL.revokeObjectURL(u));
  mediaUrls.clear();
  useProject.setState(initial);
}

/** Remove a browser-stored project and its recent entry. Folder projects are only forgotten. */
export async function forgetProject(recent: RecentProject): Promise<void> {
  if (recent.location === 'browser') await new BrowserStorage(recent.id).destroy();
  await removeRecent(recent.id);
  try {
    localStorage.removeItem(uiKey(recent.id));
  } catch {
    /* ignore */
  }
}

/** The storage of the open project, for exporters that need raw files. */
export const currentStorage = () => storage;

/* ------------------------------------------------------------------ */
/* Manifest                                                           */
/* ------------------------------------------------------------------ */

export function updateManifest(fn: (m: Draft<ProjectManifest>) => void) {
  mutate((s) => {
    if (s.manifest) fn(s.manifest);
  });
  markDirty({ manifest: true });
  const m = getProject().manifest;
  if (m && storage) void saveRecent({ id: m.id, name: m.name, type: m.type, location: storage.location, handle: storage instanceof FolderStorage ? storage.root : undefined, lastOpened: nowIso() });
}

/* ------------------------------------------------------------------ */
/* Pages                                                              */
/* ------------------------------------------------------------------ */

export function createPage(opts: { title?: string; afterId?: Id | null; depth?: Page['depth']; content?: RichDoc } = {}): Page {
  const s = getProject();
  const noun = s.manifest ? PROJECT_TYPES[s.manifest.type].pageNoun.one : 'Page';
  const page = makePage(opts.title ?? `${noun} ${(s.manifest?.pageOrder.length ?? 0) + 1}`, opts.depth ?? 0);
  if (opts.content) page.content = opts.content;
  mutate((d) => {
    if (!d.manifest) return;
    d.pages[page.id] = page;
    const i = opts.afterId ? d.manifest.pageOrder.indexOf(opts.afterId) : -1;
    if (i >= 0) d.manifest.pageOrder.splice(i + 1, 0, page.id);
    else d.manifest.pageOrder.push(page.id);
  });
  markDirty({ page: page.id, manifest: true });
  return page;
}

export function updatePage(id: Id, patch: Partial<Pick<Page, 'title' | 'depth' | 'layout' | 'excludeFromExport' | 'extensions'>>) {
  mutate((d) => {
    const p = d.pages[id];
    if (p) Object.assign(p, patch, { updatedAt: nowIso() });
  });
  markDirty({ page: id });
}

/** Called by a page's own editor as the user types. */
export function setPageContent(id: Id, content: RichDoc) {
  mutate((d) => {
    const p = d.pages[id];
    if (p) {
      p.content = content;
      p.updatedAt = nowIso();
    }
  });
  markDirty({ page: id });
}

/**
 * Rewrite page content from outside the editor. `fn` returns a new document,
 * or the same reference / null to leave a page alone. Open editors reload.
 * Returns the number of pages changed.
 */
export function rewritePages(fn: (doc: RichDoc, page: Page) => RichDoc | null, onlyIds?: Id[]): number {
  const s = getProject();
  const changed: [Id, RichDoc][] = [];
  for (const id of onlyIds ?? Object.keys(s.pages)) {
    const p = s.pages[id];
    if (!p) continue;
    const next = fn(p.content, p);
    if (next && next !== p.content) changed.push([id, next]);
  }
  if (!changed.length) return 0;
  mutate((d) => {
    for (const [id, doc] of changed) {
      d.pages[id].content = doc;
      d.pages[id].updatedAt = nowIso();
      d.pageRevs[id] = (d.pageRevs[id] ?? 0) + 1;
    }
  });
  changed.forEach(([id]) => markDirty({ page: id }));
  return changed.length;
}

export function deletePage(id: Id) {
  mutate((d) => {
    if (!d.manifest || !d.pages[id]) return;
    delete d.pages[id];
    d.manifest.pageOrder = d.manifest.pageOrder.filter((x) => x !== id);
    dropTab(d, `page:${id}`);
  });
  dirty.pages.delete(id);
  markDirty({ manifest: true, removed: PATHS.page(id) });
}

/** Move a page to `toIndex` in the order (index in the list after removal). */
export function movePage(id: Id, toIndex: number) {
  mutate((d) => {
    if (!d.manifest) return;
    const order = d.manifest.pageOrder.filter((x) => x !== id);
    order.splice(Math.max(0, Math.min(order.length, toIndex)), 0, id);
    d.manifest.pageOrder = order;
  });
  markDirty({ manifest: true });
}

export function duplicatePage(id: Id): Page | null {
  const src = getProject().pages[id];
  if (!src) return null;
  const page = createPage({ title: `${src.title} (copy)`, afterId: id, depth: src.depth, content: src.content });
  if (src.layout) updatePage(page.id, { layout: src.layout });
  return page;
}

/* ------------------------------------------------------------------ */
/* Entities                                                           */
/* ------------------------------------------------------------------ */

export function createEntity(kind: EntityKind, name: string): Entity {
  const entity = makeEntity(kind, name);
  mutate((d) => void (d.entities[entity.id] = entity));
  markDirty({ entities: true });
  return entity;
}

/** Renaming is just `updateEntity(id, e => { e.name = 'New' })`: every reference follows. */
export function updateEntity(id: Id, fn: (e: Draft<Entity>) => void) {
  mutate((d) => {
    const e = d.entities[id];
    if (e) {
      fn(e);
      e.updatedAt = nowIso();
    }
  });
  markDirty({ entities: true });
}

/**
 * Delete an entity. References in pages become plain text holding the name
 * they showed; dialogue lines keep the name as a speaker label.
 */
export function deleteEntity(id: Id) {
  const s = getProject();
  const entity = s.entities[id];
  if (!entity) return;
  rewritePages((doc) => {
    let out = doc;
    // Each alias form is replaced by its own text.
    for (const alias of entity.aliases) {
      out = rewriteAliasRefs(out, id, alias.id, alias.value || entity.name);
    }
    return rewriteEntityRefs(out, id, { text: entity.name });
  });
  if (s.story) {
    updateStory((g) => {
      for (const n of g.nodes) {
        if (n.locationId === id) n.locationId = null;
        n.entityIds = n.entityIds.filter((x) => x !== id);
        for (const b of n.script) {
          if (b.type === 'line' && b.speakerId === id) {
            b.speakerId = null;
            b.speakerLabel ||= entity.name;
          }
        }
      }
    });
  }
  // Board cards that linked to the entity go with it, along with their connectors.
  for (const board of Object.values(s.boards)) {
    const gone = new Set(board.items.filter((it) => it.ref?.kind === 'entity' && it.ref.id === id).map((it) => it.id));
    if (!gone.size) continue;
    updateBoard(board.id, (b) => {
      b.items = b.items.filter((it) => !gone.has(it.id));
      b.connectors = b.connectors.filter((c) => !gone.has(c.from) && !gone.has(c.to));
    });
  }
  mutate((d) => {
    delete d.entities[id];
    dropTab(d, `entity:${id}`);
  });
  markDirty({ entities: true });
}

function rewriteAliasRefs(doc: RichDoc, entityId: Id, aliasId: Id, text: string): RichDoc {
  const visit = (n: any): any => {
    if (n.type === 'entityRef' && n.attrs?.entityId === entityId && n.attrs?.aliasId === aliasId) {
      return { type: 'text', text, ...(n.marks ? { marks: n.marks } : {}) };
    }
    if (!n.content) return n;
    let changed = false;
    const content = n.content.map((c: any) => {
      const r = visit(c);
      if (r !== c) changed = true;
      return r;
    });
    return changed ? { ...n, content } : n;
  };
  return visit(doc);
}

/* ------------------------------------------------------------------ */
/* Boards                                                             */
/* ------------------------------------------------------------------ */

export function createBoard(name?: string): Board {
  const board = makeBoard(name ?? `Board ${Object.keys(getProject().boards).length + 1}`);
  mutate((d) => void (d.boards[board.id] = board));
  markDirty({ board: board.id });
  return board;
}

export function updateBoard(id: Id, fn: (b: Draft<Board>) => void) {
  mutate((d) => {
    const b = d.boards[id];
    if (b) {
      fn(b);
      b.updatedAt = nowIso();
    }
  });
  markDirty({ board: id });
}

export function deleteBoard(id: Id) {
  mutate((d) => {
    delete d.boards[id];
    dropTab(d, `board:${id}`);
  });
  dirty.boards.delete(id);
  markDirty({ removed: PATHS.board(id) });
}

/* ------------------------------------------------------------------ */
/* Story                                                              */
/* ------------------------------------------------------------------ */

export function updateStory(fn: (g: Draft<StoryGraph>) => void) {
  mutate((d) => {
    if (d.story) fn(d.story);
  });
  markDirty({ story: true });
}

/* ------------------------------------------------------------------ */
/* Media                                                              */
/* ------------------------------------------------------------------ */

const mediaUrls = new Map<Id, Promise<string | null>>();

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
};

/**
 * Store a file (image, audio recording, ...) in the project and return its
 * record. The bytes are written immediately; refer to it by `asset.id`.
 */
export async function addMedia(blob: Blob, name = 'file', extra: Partial<Pick<MediaAsset, 'width' | 'height' | 'durationSec'>> = {}): Promise<MediaAsset> {
  if (!storage) throw new Error('No project is open.');
  const mime = (blob.type || 'application/octet-stream').split(';')[0];
  const fromName = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase();
  const ext = EXT_BY_MIME[mime] ?? fromName ?? 'bin';
  const kind: MediaAsset['kind'] = mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : 'other';
  const asset: MediaAsset = { id: newId('md'), name, mime, ext, size: blob.size, kind, createdAt: nowIso(), ...extra };
  if (kind === 'image' && asset.width == null && mime !== 'image/svg+xml') {
    try {
      const bmp = await createImageBitmap(blob);
      asset.width = bmp.width;
      asset.height = bmp.height;
      bmp.close();
    } catch {
      /* dimensions are optional */
    }
  }
  await storage.writeBlob(PATHS.media(asset), blob);
  mutate((d) => {
    if (d.manifest) d.manifest.media[asset.id] = asset;
  });
  markDirty({ manifest: true });
  return asset;
}

export async function getMediaBlob(id: Id): Promise<Blob | null> {
  const asset = getProject().manifest?.media[id];
  if (!asset || !storage) return null;
  const blob = await storage.readBlob(PATHS.media(asset));
  if (!blob) return null;
  // Folder files can come back without a type; restore it from the record.
  return blob.type === asset.mime ? blob : new Blob([blob], { type: asset.mime });
}

/** An object URL for a media asset. Cached until the project closes. */
export function getMediaUrl(id: Id): Promise<string | null> {
  let p = mediaUrls.get(id);
  if (!p) {
    p = getMediaBlob(id).then((b) => (b ? URL.createObjectURL(b) : null));
    mediaUrls.set(id, p);
  }
  return p;
}

/** Hook form of getMediaUrl. Null while loading or when the asset is missing. */
export function useMediaUrl(id: Id | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (id) void getMediaUrl(id).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [id]);
  return url;
}

export function removeMedia(id: Id) {
  const asset = getProject().manifest?.media[id];
  if (!asset) return;
  mutate((d) => {
    if (d.manifest) delete d.manifest.media[id];
  });
  const cached = mediaUrls.get(id);
  if (cached) void cached.then((u) => u && URL.revokeObjectURL(u));
  mediaUrls.delete(id);
  markDirty({ manifest: true, removed: PATHS.media(asset) });
}

/* ------------------------------------------------------------------ */
/* Workspace: tabs, tools, panel                                      */
/* ------------------------------------------------------------------ */

function dropTab(d: Draft<ProjectState>, tabId: string) {
  const i = d.tabs.findIndex((t) => t.id === tabId);
  if (i < 0) return;
  d.tabs.splice(i, 1);
  if (d.activeTabId === tabId) d.activeTabId = d.tabs[Math.min(i, d.tabs.length - 1)]?.id ?? null;
}

const isNarrow = () => typeof window !== 'undefined' && window.innerWidth < 768;

/** Open (or focus) a tab. On a phone this also closes the drawer. */
export function openTab(kind: TabKind, refId?: Id) {
  const id = `${kind}:${refId ?? ''}`;
  mutate((d) => {
    if (!d.tabs.some((t) => t.id === id)) d.tabs.push({ id, kind, refId });
    d.activeTabId = id;
    if (isNarrow()) d.panelOpen = false;
  });
  persistUi();
}

export function closeTab(id: string) {
  mutate((d) => dropTab(d, id));
  persistUi();
}

export function activateTab(id: string) {
  mutate((d) => {
    if (d.tabs.some((t) => t.id === id)) d.activeTabId = id;
  });
  persistUi();
}

export function moveTab(id: string, toIndex: number) {
  mutate((d) => {
    const i = d.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const [t] = d.tabs.splice(i, 1);
    d.tabs.splice(Math.max(0, Math.min(d.tabs.length, toIndex)), 0, t);
  });
  persistUi();
}

/** Select a rail tool. Selecting the current one toggles the panel. */
export function selectTool(tool: ToolId) {
  mutate((d) => {
    if (d.activeTool === tool) d.panelOpen = !d.panelOpen;
    else {
      d.activeTool = tool;
      d.panelOpen = true;
    }
  });
  persistUi();
}

export function setPanelOpen(open: boolean) {
  mutate((d) => void (d.panelOpen = open));
}
