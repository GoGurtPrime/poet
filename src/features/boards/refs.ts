import { PROJECT_TYPES } from '@/core/projectTypes';
import type { ProjectState } from '@/core/store';
import type { ProjectRef } from '@/core/types';
import type { IconName } from '@/ui';

/** What a board's link card points at, read from the current project state. */

const ENTITY_ICONS: Record<string, IconName> = { character: 'character', location: 'location', event: 'event', item: 'item', group: 'group', term: 'term' };

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function refIcon(s: ProjectState, ref: ProjectRef): IconName {
  switch (ref.kind) {
    case 'page':
      return 'pages';
    case 'entity':
      return ENTITY_ICONS[s.entities[ref.id]?.kind ?? ''] ?? 'entities';
    case 'board':
      return 'boards';
    case 'node':
      return 'dialog';
  }
}

export function refKindLabel(s: ProjectState, ref: ProjectRef): string {
  switch (ref.kind) {
    case 'page':
      return s.manifest ? PROJECT_TYPES[s.manifest.type].pageNoun.one : 'Page';
    case 'entity':
      return cap(s.entities[ref.id]?.kind ?? 'Entity');
    case 'board':
      return 'Board';
    case 'node': {
      const k = s.story?.nodes.find((n) => n.id === ref.id)?.kind;
      return k ? `Story ${k}` : 'Story node';
    }
  }
}

/** Current title, or null when the target no longer exists. */
export function refTitle(s: ProjectState, ref: ProjectRef): string | null {
  switch (ref.kind) {
    case 'page': {
      const p = s.pages[ref.id];
      return p ? p.title || 'Untitled' : null;
    }
    case 'entity': {
      const e = s.entities[ref.id];
      return e ? e.name || 'Unnamed' : null;
    }
    case 'board': {
      const b = s.boards[ref.id];
      return b ? b.name || 'Board' : null;
    }
    case 'node': {
      const n = s.story?.nodes.find((x) => x.id === ref.id);
      return n ? n.title || 'Untitled' : null;
    }
  }
}

export interface RefCandidate {
  ref: ProjectRef;
  title: string;
  kindLabel: string;
  icon: IconName;
}

/** Everything a link card can point at, in a stable order. */
export function refCandidates(s: ProjectState, excludeBoardId?: string): RefCandidate[] {
  const out: RefCandidate[] = [];
  const add = (ref: ProjectRef) => out.push({ ref, title: refTitle(s, ref) ?? '', kindLabel: refKindLabel(s, ref), icon: refIcon(s, ref) });
  for (const id of s.manifest?.pageOrder ?? []) if (s.pages[id]) add({ kind: 'page', id });
  for (const e of Object.values(s.entities).sort((a, b) => a.name.localeCompare(b.name))) add({ kind: 'entity', id: e.id });
  for (const b of Object.values(s.boards).sort((a, b) => a.name.localeCompare(b.name))) if (b.id !== excludeBoardId) add({ kind: 'board', id: b.id });
  for (const n of [...(s.story?.nodes ?? [])].sort((a, b) => a.row - b.row)) add({ kind: 'node', id: n.id });
  return out;
}
