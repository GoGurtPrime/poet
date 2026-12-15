import type { ProjectType, ToolId } from '@/core/types';

export interface TourStep {
  /** Value of the data-tour attribute to point at. Omit for a card with no target. */
  target?: string;
  /** Select this tool first so its panel is visible. */
  tool?: ToolId;
  /** Make sure the side panel / drawer is open. */
  panel?: boolean;
  title: string;
  body: string;
}

const projectMenu: TourStep = {
  target: 'project-menu',
  title: 'The project menu',
  body: 'Project settings, export, save now and close are here. To see this tour again, choose "Show the tour".',
};

const saving: TourStep = {
  target: 'save-state',
  title: 'Saving',
  body: 'Changes are saved automatically a moment after you make them. The dot turns amber while a save is in progress and becomes a warning sign if it fails; press it to save now.',
};

export const TOURS: Record<ProjectType, TourStep[]> = {
  novel: [
    {
      title: 'Novel project',
      body: 'This project is organised as chapters and scenes, with named characters and places, boards for loose thinking, and export as a book. The next few steps show where each part is.',
    },
    {
      target: 'rail',
      title: 'Tools',
      body: 'Each tool in this column opens its own panel. Pressing the active tool again hides the panel.',
    },
    {
      target: 'panel',
      tool: 'pages',
      title: 'Chapters and scenes',
      body: 'The Pages panel lists the chapters. Indent a page to make it a scene inside the chapter above it. Drag pages to reorder them: moving a chapter moves its scenes, which is the quickest way to restructure.',
    },
    {
      target: 'main',
      title: 'Writing',
      body: 'Pages open as tabs here. Use the toolbar for headings, lists, quotes and footnotes. Page size, margins and typefaces can be set per page or for the whole project.',
    },
    {
      target: 'tool-entities',
      tool: 'entities',
      title: 'Characters and places',
      body: 'Add each character, place or object once. While writing, type @ and pick one to insert a reference. Renaming the entity later changes every mention. For text you wrote before adding an entity, use "Find unlinked mentions" on its page.',
    },
    {
      target: 'tool-boards',
      tool: 'boards',
      title: 'Boards',
      body: 'A board is an open canvas for notes, timelines and anything that is not yet text. Keep plot problems and research here, away from the manuscript.',
    },
    {
      target: 'tool-search',
      tool: 'search',
      title: 'Search and replace',
      body: 'Search covers every page, note and entity. Replace works across the whole project, so check the matches before applying it.',
    },
    {
      target: 'tool-export',
      tool: 'export',
      title: 'Export',
      body: 'Export the novel as a book with front and back covers, or as an archive of the whole project. A page can be left out of the export from its menu in the Pages panel.',
    },
    saving,
    projectMenu,
  ],

  branching: [
    {
      title: 'Branching story project',
      body: 'This project holds a story with decisions and several endings. The map shows how scenes lead to those endings; each scene has a script for its dialogue and choices.',
    },
    {
      target: 'rail',
      title: 'Tools',
      body: 'Story is the map. Entities, Pages and Boards support it, and Export produces a game script.',
    },
    {
      target: 'panel',
      tool: 'story',
      title: 'The story panel',
      body: 'This lists the scenes and endings. Fix the endings first: they are the fixed points everything else is written towards.',
    },
    {
      target: 'main',
      title: 'Reading the map',
      body: 'Read the map from top to bottom. A shared trunk runs first, then paths split towards the endings. A bar across several lanes marks a moment common to those endings. Side branches leave and rejoin, and a lock-out is a choice that closes off an ending.',
    },
    {
      target: 'main',
      title: 'Writing a scene',
      body: 'Open a scene to write its script: narration, lines of dialogue with a speaker, and choices that lead to other scenes. Keep each scene to one purpose so the map stays readable.',
    },
    {
      target: 'tool-entities',
      tool: 'entities',
      title: 'Characters and locations',
      body: 'Add characters and locations as entities, then pick them as speakers and scene locations. Renaming an entity updates every line that uses it.',
    },
    {
      target: 'tool-pages',
      tool: 'pages',
      title: 'Texts',
      body: 'Pages hold material outside the script: item descriptions, codex entries, letters or design notes.',
    },
    {
      target: 'tool-boards',
      tool: 'boards',
      title: 'Boards',
      body: 'Use boards for loose planning of branches before they go on the map.',
    },
    {
      target: 'tool-export',
      tool: 'export',
      title: 'Playing through and export',
      body: 'Play through the story to check that every path reaches an ending and no choice leads nowhere. Export a game script in which each line keeps a stable id, so edits do not break references in the game.',
    },
    saving,
    projectMenu,
  ],

  pages: [
    {
      title: 'Pages project',
      body: 'An ordered set of pages with full typography and layout, and nothing else. Use it for letters, essays, scripts or anything that is just text on pages.',
    },
    {
      target: 'panel',
      tool: 'pages',
      panel: true,
      title: 'Page list',
      body: 'Add pages, rename them and drag them into order here. Indenting a page nests it under the one above.',
    },
    {
      target: 'main',
      title: 'Writing and layout',
      body: 'Pages open as tabs. Fonts, sizes and spacing are in the toolbar. Page size and margins are set with the page layout button beside the title, or for the whole project in project settings.',
    },
    {
      target: 'tool-search',
      tool: 'search',
      title: 'Search',
      body: 'Find and replace text across every page.',
    },
    {
      target: 'tool-export',
      tool: 'export',
      title: 'Export',
      body: 'Export the pages as a document, or the whole project as an archive.',
    },
    saving,
    projectMenu,
  ],

  scratch: [
    {
      title: 'Scratch pad project',
      body: 'A place for loose material: boards for notes, sketches, images and recordings, and a few pages for writing at more length.',
    },
    {
      target: 'panel',
      tool: 'boards',
      panel: true,
      title: 'Boards',
      body: 'Make a board for each subject. A board is an open canvas where you can place notes, draw, add images and record or upload audio.',
    },
    {
      target: 'main',
      title: 'Working on a board',
      body: 'Drag things to arrange them and zoom to see the whole canvas. Keep one board per idea; it is easier to find things later than on a single large board.',
    },
    {
      target: 'tool-pages',
      tool: 'pages',
      title: 'Notes pages',
      body: 'When a thought needs sentences rather than a sticky note, write it on a notes page. Pages are in the order you set.',
    },
    {
      target: 'tool-search',
      tool: 'search',
      title: 'Search',
      body: 'Search looks through notes on boards and in pages.',
    },
    {
      target: 'tool-export',
      tool: 'export',
      title: 'Export',
      body: 'Export pages as a document or the whole project as an archive, which also keeps images and recordings.',
    },
    saving,
    projectMenu,
  ],
};
