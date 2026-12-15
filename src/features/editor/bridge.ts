import { useSyncExternalStore } from 'react';
import type { EntityKind, Id } from '@/core/types';

/**
 * The link between the editor's extensions (plain ProseMirror code) and the
 * React interface around the sheet. One bridge is made per open page.
 */

export class Store<T extends object> {
  private listeners = new Set<() => void>();
  constructor(private state: T) {}
  get = (): T => this.state;
  set = (patch: Partial<T>) => {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  };
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
}

export const useStore = <T extends object>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get, store.get);

/** One row of an entity list: an existing entity under one of its forms, or an offer to create one. */
export type EntityItem =
  | { type: 'entity'; key: string; entityId: Id; aliasId: Id | null; label: string; detail: string; kind: EntityKind; color: string | null }
  | { type: 'create'; key: string; name: string; kind: EntityKind; label: string };

export interface SuggestState {
  open: boolean;
  query: string;
  items: EntityItem[];
  index: number;
  /** Where the typed text is on screen. */
  rect: (() => DOMRect | null) | null;
}

export class EditorBridge {
  /** False when the project type has no entities tool: `@` then types an ordinary character. */
  entitiesEnabled = true;

  suggest = new Store<SuggestState>({ open: false, query: '', items: [], index: 0, rect: null });
  /** Set while a suggestion is active: inserts the chosen item. */
  pickSuggestion: ((item: EntityItem) => void) | null = null;

  /** A footnote marker was clicked or tapped. */
  onFootnoteClick: (id: string) => void = () => {};
  /** An entity reference was clicked or tapped. */
  onEntityClick: (pos: number, el: HTMLElement) => void = () => {};
  /** The link shortcut was pressed. */
  onLink: () => void = () => {};
}
