import { walk } from '@/core/richdoc';
import type { Board, Cover, Entity, Id, Page } from '@/core/types';

export interface MediaUse {
  pages: number;
  boards: number;
  cover: number;
  entities: number;
  total: number;
}

/** How often each media asset is used, by place. Assets with no entry are unused. */
export function mediaUsage(pages: Record<Id, Page>, boards: Record<Id, Board>, entities: Record<Id, Entity>, cover: Cover): Record<Id, MediaUse> {
  const out: Record<Id, MediaUse> = {};
  const bump = (id: Id | null | undefined, key: keyof Omit<MediaUse, 'total'>) => {
    if (!id) return;
    const u = (out[id] ??= { pages: 0, boards: 0, cover: 0, entities: 0, total: 0 });
    u[key]++;
    u.total++;
  };
  for (const p of Object.values(pages)) {
    walk(p.content, (n) => {
      if (n.type === 'image' || n.type === 'audio') bump(n.attrs?.mediaId, 'pages');
    });
  }
  for (const b of Object.values(boards)) for (const i of b.items) bump(i.mediaId, 'boards');
  bump(cover.imageMediaId, 'cover');
  for (const e of Object.values(entities)) bump(e.imageMediaId, 'entities');
  return out;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function describeUse(u: MediaUse | undefined): string {
  if (!u || !u.total) return 'Not used';
  const parts: string[] = [];
  if (u.pages) parts.push(`${u.pages} in pages`);
  if (u.boards) parts.push(`${u.boards} on boards`);
  if (u.entities) parts.push(`${u.entities} as ${u.entities === 1 ? 'a portrait' : 'portraits'}`);
  if (u.cover) parts.push('cover');
  return parts.join(', ');
}
