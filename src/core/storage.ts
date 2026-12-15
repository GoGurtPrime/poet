import { createStore, del, get, keys, set } from 'idb-keyval';
import type { Id, ProjectType } from './types';

/**
 * A project is a small tree of files. Two backends hold that tree: a real
 * folder on disk (File System Access API) or the browser's IndexedDB. The rest
 * of the app only sees this interface. Paths use forward slashes and are
 * relative to the project root.
 */
export interface ProjectStorage {
  readonly location: 'folder' | 'browser';
  readText(path: string): Promise<string | null>;
  writeText(path: string, text: string): Promise<void>;
  readBlob(path: string): Promise<Blob | null>;
  writeBlob(path: string, blob: Blob): Promise<void>;
  remove(path: string): Promise<void>;
  /** File names (not paths) directly inside `dir`. Empty when it doesn't exist. */
  list(dir: string): Promise<string[]>;
}

/* ---------------------------- folder ------------------------------ */

export const supportsFolders = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export class FolderStorage implements ProjectStorage {
  readonly location = 'folder' as const;
  constructor(readonly root: FileSystemDirectoryHandle) {}

  private async dir(parts: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
    let d = this.root;
    for (const p of parts) {
      try {
        d = await d.getDirectoryHandle(p, { create });
      } catch {
        return null;
      }
    }
    return d;
  }

  private async file(path: string, create: boolean): Promise<FileSystemFileHandle | null> {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop()!;
    const d = await this.dir(parts, create);
    if (!d) return null;
    try {
      return await d.getFileHandle(name, { create });
    } catch {
      return null;
    }
  }

  async readBlob(path: string) {
    const h = await this.file(path, false);
    return h ? await h.getFile() : null;
  }
  async readText(path: string) {
    const b = await this.readBlob(path);
    return b ? await b.text() : null;
  }
  async writeBlob(path: string, blob: Blob) {
    const h = await this.file(path, true);
    if (!h) throw new Error(`Cannot write ${path}`);
    const w = await h.createWritable();
    await w.write(blob);
    await w.close();
  }
  writeText(path: string, text: string) {
    return this.writeBlob(path, new Blob([text], { type: 'application/json' }));
  }
  async remove(path: string) {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop()!;
    const d = await this.dir(parts, false);
    try {
      await d?.removeEntry(name);
    } catch {
      /* already gone */
    }
  }
  async list(dir: string) {
    const d = await this.dir(dir.split('/').filter(Boolean), false);
    if (!d) return [];
    const out: string[] = [];
    for await (const [name, h] of d.entries()) if (h.kind === 'file') out.push(name);
    return out;
  }
}

/* ---------------------------- browser ----------------------------- */

const fileStore = typeof indexedDB !== 'undefined' ? createStore('poet-files', 'files') : undefined;

export class BrowserStorage implements ProjectStorage {
  readonly location = 'browser' as const;
  constructor(readonly projectId: Id) {}
  private key(path: string) {
    return `${this.projectId}/${path}`;
  }
  async readBlob(path: string) {
    const v = await get<Blob | string>(this.key(path), fileStore);
    if (v == null) return null;
    return typeof v === 'string' ? new Blob([v]) : v;
  }
  async readText(path: string) {
    const v = await get<Blob | string>(this.key(path), fileStore);
    if (v == null) return null;
    return typeof v === 'string' ? v : await v.text();
  }
  writeBlob(path: string, blob: Blob) {
    return set(this.key(path), blob, fileStore);
  }
  writeText(path: string, text: string) {
    return set(this.key(path), text, fileStore);
  }
  remove(path: string) {
    return del(this.key(path), fileStore);
  }
  async list(dir: string) {
    const prefix = this.key(dir.replace(/\/$/, '') + '/');
    const all = (await keys(fileStore)) as string[];
    return all.filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/')).map((k) => k.slice(prefix.length));
  }
  /** Delete every file of this project. */
  async destroy() {
    const prefix = `${this.projectId}/`;
    const all = (await keys(fileStore)) as string[];
    await Promise.all(all.filter((k) => k.startsWith(prefix)).map((k) => del(k, fileStore)));
  }
}

/* ---------------------------- recents ----------------------------- */

export interface RecentProject {
  id: Id;
  name: string;
  type: ProjectType;
  location: 'folder' | 'browser';
  /** Present for folder projects; needs a permission prompt when reopened. */
  handle?: FileSystemDirectoryHandle;
  lastOpened: string;
}

const recentStore = typeof indexedDB !== 'undefined' ? createStore('poet-registry', 'recents') : undefined;

export async function listRecents(): Promise<RecentProject[]> {
  const ks = (await keys(recentStore)) as string[];
  const all = await Promise.all(ks.map((k) => get<RecentProject>(k, recentStore)));
  return (all.filter(Boolean) as RecentProject[]).sort((a, b) => b.lastOpened.localeCompare(a.lastOpened));
}

export function saveRecent(r: RecentProject) {
  return set(r.id, r, recentStore);
}

export function removeRecent(id: Id) {
  return del(id, recentStore);
}

/** Ask the browser to keep our storage when space runs low. Best effort. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
