import { FORMAT_NAME, FORMAT_VERSION, type Id, type ProjectManifest } from '@/core/types';
import { DEFAULT_COVER, PATHS, isProject, saveProject, type ProjectData } from '@/core/project';
import { BrowserStorage } from '@/core/storage';
import { openFromStorage } from '@/core/store';
import { PLAIN_LAYOUT } from '@/core/units';
import { buildBoards } from './boards';
import { DEMO_TIME, resetFootnotes, type DemoMedia } from './kit';
import { buildStory } from './story';
import { buildTexts } from './texts';
import { ENTITIES, PROJECT_AUTHOR, PROJECT_NAME } from './world';

/** The demo always has this id, so opening it twice opens the same project. */
export const DEMO_PROJECT_ID: Id = 'pr_demo_nine_tides';

export function buildDemo(): { data: ProjectData; media: DemoMedia[] } {
  resetFootnotes();
  const { pages, media, coverMediaId } = buildTexts();
  const boards = buildBoards();
  const manifest: ProjectManifest = {
    format: FORMAT_NAME,
    formatVersion: FORMAT_VERSION,
    id: DEMO_PROJECT_ID,
    name: PROJECT_NAME,
    type: 'branching',
    author: PROJECT_AUTHOR,
    createdAt: DEMO_TIME,
    updatedAt: DEMO_TIME,
    layout: { ...PLAIN_LAYOUT, size: 'a5', widthMm: 148, heightMm: 210, marginMm: { top: 20, right: 18, bottom: 22, left: 18 }, fontSizePt: 11, paragraphSpacingPt: 6 },
    pageOrder: pages.map((p) => p.id),
    media: Object.fromEntries(media.map((m) => [m.asset.id, m.asset])),
    cover: {
      ...DEFAULT_COVER,
      title: PROJECT_NAME,
      subtitle: 'A branching story of Harrowmere',
      author: PROJECT_AUTHOR,
      imageMediaId: coverMediaId,
      background: '#2f3e46',
      foreground: '#f2e8cf',
      blurb:
        'A bell that sank three hundred years ago has begun to toll under the fen.\n\nFour powers want it: the Reeve who would lock it away, the scholars who would unmake it, the marsh folk who would keep watch over it, and the choir who would ring it one last time. A traveller with no name in Harrowmere is asked to fetch it.',
    },
  };
  return {
    data: {
      manifest,
      pages: Object.fromEntries(pages.map((p) => [p.id, p])),
      entities: Object.fromEntries(ENTITIES.map((e) => [e.id, e])),
      boards: Object.fromEntries(boards.map((b) => [b.id, b])),
      story: buildStory(),
    },
    media,
  };
}

/**
 * Open the demo project, creating it in browser storage the first time.
 * Changes made to it are kept; deleting it from the recent list and opening
 * it again gives a fresh copy.
 */
export async function openDemo(): Promise<void> {
  const storage = new BrowserStorage(DEMO_PROJECT_ID);
  if (!(await isProject(storage))) {
    const { data, media } = buildDemo();
    for (const m of media) await storage.writeBlob(PATHS.media(m.asset), m.blob);
    await saveProject(storage, data);
  }
  await openFromStorage(storage);
}
