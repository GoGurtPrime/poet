import { useMemo } from 'react';
import { create } from 'zustand';
import { openTab, useProject } from '@/core/store';
import type { Id, StoryGraph } from '@/core/types';
import { analyse, type Analysis } from './analysis';

/**
 * What the story tools share while a project is open: the selection on the
 * map, the ending being traced, and where the map is scrolled to. None of it
 * is saved with the project.
 */

export type Selection = { type: 'node' | 'edge'; id: Id } | null;

interface StoryUi {
  selection: Selection;
  traceEndingId: Id | null;
  /** Bumped to ask the map to bring `focusNodeId` into the middle. */
  focusSeq: number;
  focusNodeId: Id | null;
  /** Node waiting for a tap on its target ("Connect" on touch). */
  connectFrom: Id | null;
  view: { x: number; y: number; zoom: number } | null;
  /** The project `view` belongs to. */
  viewProjectId: Id | null;
}

export const useStoryUi = create<StoryUi>(() => ({ selection: null, traceEndingId: null, focusSeq: 0, focusNodeId: null, connectFrom: null, view: null, viewProjectId: null }));

export const select = (selection: Selection) => useStoryUi.setState({ selection });
export const setTrace = (traceEndingId: Id | null) => useStoryUi.setState({ traceEndingId });
export const setConnectFrom = (connectFrom: Id | null) => useStoryUi.setState({ connectFrom });

/** Select a node and ask the map to centre on it. */
export function focusNode(id: Id) {
  useStoryUi.setState((s) => ({ selection: { type: 'node', id }, focusNodeId: id, focusSeq: s.focusSeq + 1 }));
}

/** Open the map with a node selected and in view. */
export function showOnMap(id: Id) {
  focusNode(id);
  openTab('story');
}

export const useStory = (): StoryGraph | null => useProject((s) => s.story);

export function useAnalysis(g: StoryGraph | null): Analysis | null {
  // Titles and scripts change far more often than structure, but the analysis is cheap.
  return useMemo(() => (g ? analyse(g) : null), [g]);
}
