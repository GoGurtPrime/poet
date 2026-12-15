import { createContext, useContext } from 'react';
import type { Id, ProjectRef } from '@/core/types';

/**
 * Stable callbacks items use to talk to their board view. The object never
 * changes identity, so memoised items do not re-render because of it.
 */
export interface BoardApi {
  /** Change an item's text while it is being edited. `needH` is the height the content wants. */
  setText(id: Id, text: string, needH?: number): void;
  stopEditing(): void;
  openRef(ref: ProjectRef): void;
}

export const BoardApiContext = createContext<BoardApi | null>(null);

export function useBoardApi(): BoardApi {
  const api = useContext(BoardApiContext);
  if (!api) throw new Error('useBoardApi outside a board');
  return api;
}

/** Elements inside an item that handle their own pointer input. */
export const INTERACTIVE = 'textarea, input, button, select, audio, video, a, [data-interactive]';
