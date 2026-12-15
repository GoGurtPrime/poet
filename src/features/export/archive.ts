import JSZip from 'jszip';
import { newId, nowIso } from '@/core/ids';
import { PATHS, safeFolderName } from '@/core/project';
import { currentStorage, flush, getProject, openFromStorage } from '@/core/store';
import { BrowserStorage, type ProjectStorage } from '@/core/storage';
import { FORMAT_NAME, type ProjectManifest } from '@/core/types';

/**
 * A project archive is a .zip of the project folder: poet.json, entities.json,
 * story.json, pages/, boards/ and media/, inside one folder named after the
 * project. It is the way to back up or move a project.
 */

/** Every file path in a project storage. */
async function listTree(st: ProjectStorage, manifest: ProjectManifest): Promise<string[]> {
  const paths = [PATHS.manifest, PATHS.entities, PATHS.story];
  for (const dir of ['pages', 'boards', 'media']) for (const f of await st.list(dir)) paths.push(`${dir}/${f}`);
  // Media listed in the manifest but not found by listing (shouldn't happen) are tried too.
  for (const a of Object.values(manifest.media)) if (!paths.includes(PATHS.media(a))) paths.push(PATHS.media(a));
  return paths;
}

/** Pack a storage into a zip, under `folder/`. Pure apart from reading `st`. */
export async function packStorage(st: ProjectStorage, manifest: ProjectManifest, folder: string, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder(folder)!;
  const paths = await listTree(st, manifest);
  let done = 0;
  for (const p of paths) {
    const blob = await st.readBlob(p);
    if (blob) root.file(p, new Uint8Array(await blob.arrayBuffer()), { date: new Date() });
    onProgress?.(++done, paths.length);
  }
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

/** The open project as a single .zip (every file of the project tree). */
export async function exportArchive(): Promise<Blob> {
  const st = currentStorage();
  const manifest = getProject().manifest;
  if (!st || !manifest) throw new Error('No project is open.');
  await flush();
  return packStorage(st, getProject().manifest ?? manifest, safeFolderName(manifest.name));
}

/** The files of a project archive, relative to the project folder inside it. */
export async function readArchive(file: Blob | ArrayBuffer | Uint8Array): Promise<{ manifest: ProjectManifest; files: Map<string, Uint8Array> }> {
  let zip: JSZip;
  try {
    const data = file instanceof Blob ? await file.arrayBuffer() : file;
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('This file is not a zip archive.');
  }
  // poet.json may sit at the root or inside one folder.
  const manifestPath = Object.keys(zip.files)
    .filter((p) => !zip.files[p].dir && /(^|\/)poet\.json$/.test(p) && !p.startsWith('__MACOSX/'))
    .sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (!manifestPath) throw new Error('This archive does not contain a Poet project (no poet.json).');
  const prefix = manifestPath.slice(0, -'poet.json'.length);
  let manifest: ProjectManifest;
  try {
    manifest = JSON.parse(await zip.files[manifestPath].async('string'));
  } catch {
    throw new Error('poet.json in this archive is not valid JSON.');
  }
  if (manifest?.format !== FORMAT_NAME) throw new Error('This archive does not contain a Poet project.');
  const files = new Map<string, Uint8Array>();
  for (const [p, entry] of Object.entries(zip.files)) {
    if (entry.dir || !p.startsWith(prefix)) continue;
    const rel = p.slice(prefix.length);
    if (!rel || rel === 'poet.json' || rel.includes('..')) continue;
    if (!/^(entities\.json|story\.json|pages\/[^/]+\.json|boards\/[^/]+\.json|media\/[^/]+)$/.test(rel)) continue;
    files.set(rel, await entry.async('uint8array'));
  }
  return { manifest, files };
}

/** Read a project archive, store it as a new browser project, and open it. */
export async function importArchive(file: Blob): Promise<void> {
  const { manifest, files } = await readArchive(file);
  // A new id, so an imported copy never collides with the project it came from.
  const id = newId('pr');
  const next: ProjectManifest = { ...manifest, id, updatedAt: nowIso() };
  const st = new BrowserStorage(id);
  const mimeByPath = new Map(Object.values(next.media ?? {}).map((a) => [PATHS.media(a), a.mime]));
  const decoder = new TextDecoder();
  try {
    for (const [path, bytes] of files) {
      if (path.endsWith('.json')) await st.writeText(path, decoder.decode(bytes));
      else await st.writeBlob(path, new Blob([bytes as BlobPart], { type: mimeByPath.get(path) ?? 'application/octet-stream' }));
    }
    await st.writeText(PATHS.manifest, JSON.stringify(next, null, 2));
  } catch (err) {
    await st.destroy().catch(() => {});
    throw err;
  }
  await openFromStorage(st);
}
