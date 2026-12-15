import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ProjectType } from './types';

/** Per-browser preferences. Not part of any project. */
interface Prefs {
  /** Tips and tours are switched off for good. */
  tipsDismissed: boolean;
  /** Project types whose tour has been completed or skipped. */
  toursSeen: Partial<Record<ProjectType, boolean>>;
  /** Root font size in percent; scales all app chrome. */
  uiScale: number;
  authorName: string;
  setTipsDismissed(v: boolean): void;
  markTourSeen(type: ProjectType, seen?: boolean): void;
  setUiScale(v: number): void;
  setAuthorName(v: string): void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      tipsDismissed: false,
      toursSeen: {},
      uiScale: 100,
      authorName: '',
      setTipsDismissed: (v) => set({ tipsDismissed: v }),
      markTourSeen: (type, seen = true) => set((s) => ({ toursSeen: { ...s.toursSeen, [type]: seen } })),
      setUiScale: (v) => set({ uiScale: Math.min(140, Math.max(80, Math.round(v))) }),
      setAuthorName: (v) => set({ authorName: v }),
    }),
    { name: 'poet:prefs' },
  ),
);
