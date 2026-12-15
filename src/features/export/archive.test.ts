import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { ProjectStorage } from '@/core/storage';
import { packStorage, readArchive } from './archive';
import { makeSource, PNG_1PX } from './fixtures';

class MemoryStorage implements ProjectStorage {
  readonly location = 'browser' as const;
  files = new Map<string, Blob>();
  async readText(p: string) {
    return this.files.get(p)?.text() ?? null;
  }
  async writeText(p: string, t: string) {
    this.files.set(p, new Blob([t]));
  }
  async readBlob(p: string) {
    return this.files.get(p) ?? null;
  }
  async writeBlob(p: string, b: Blob) {
    this.files.set(p, b);
  }
  async remove(p: string) {
    this.files.delete(p);
  }
  async list(dir: string) {
    return [...this.files.keys()].filter((k) => k.startsWith(dir + '/')).map((k) => k.slice(dir.length + 1));
  }
}

describe('archive', () => {
  it('packs every file under one folder and reads it back', async () => {
    const src = makeSource();
    const st = new MemoryStorage();
    await st.writeText('poet.json', JSON.stringify(src.manifest));
    await st.writeText('entities.json', JSON.stringify(Object.values(src.entities)));
    await st.writeText('story.json', JSON.stringify(src.story));
    for (const p of Object.values(src.pages)) await st.writeText(`pages/${p.id}.json`, JSON.stringify(p));
    await st.writeText('boards/bd_1.json', '{"id":"bd_1"}');
    await st.writeBlob('media/md_img.png', new Blob([PNG_1PX as BlobPart]));

    const blob = await packStorage(st, src.manifest, 'My Book');
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort()).toEqual(
      ['My Book/boards/bd_1.json', 'My Book/entities.json', 'My Book/media/md_img.png', 'My Book/pages/pg_1.json', 'My Book/pages/pg_2.json', 'My Book/pages/pg_3.json', 'My Book/pages/pg_x.json', 'My Book/poet.json', 'My Book/story.json'].sort(),
    );

    const { manifest, files } = await readArchive(blob);
    expect(manifest.id).toBe('pr_test');
    expect([...files.keys()].sort()).toEqual(['boards/bd_1.json', 'entities.json', 'media/md_img.png', 'pages/pg_1.json', 'pages/pg_2.json', 'pages/pg_3.json', 'pages/pg_x.json', 'story.json']);
    expect(files.get('media/md_img.png')).toEqual(PNG_1PX);
  });

  it('accepts a project at the root and rejects other zips', async () => {
    const zip = new JSZip();
    zip.file('poet.json', JSON.stringify(makeSource().manifest));
    zip.file('pages/a.json', '{}');
    zip.file('../evil.json', '{}');
    zip.file('notes.txt', 'x');
    const ok = await readArchive(await zip.generateAsync({ type: 'uint8array' }));
    expect([...ok.files.keys()]).toEqual(['pages/a.json']);

    const other = new JSZip();
    other.file('readme.txt', 'hi');
    await expect(readArchive(await other.generateAsync({ type: 'uint8array' }))).rejects.toThrow(/no poet\.json/);
    await expect(readArchive(new Uint8Array([1, 2, 3]))).rejects.toThrow(/not a zip/);
  });
});
