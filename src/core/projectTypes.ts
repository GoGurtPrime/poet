import type { ProjectType, ToolId } from './types';

export interface ProjectTypeDef {
  type: ProjectType;
  label: string;
  /** One or two plain sentences shown when choosing a project type. */
  description: string;
  /** Tools shown in the rail, in order. */
  tools: ToolId[];
  /** What a page is called in this kind of project. */
  pageNoun: { one: string; many: string };
}

export const PROJECT_TYPES: Record<ProjectType, ProjectTypeDef> = {
  novel: {
    type: 'novel',
    label: 'Novel',
    description:
      'A linear story in chapters and scenes. Adds characters, places and other named things you can rename everywhere at once, footnotes, thought boards, and book export with covers.',
    tools: ['pages', 'entities', 'boards', 'search', 'export'],
    pageNoun: { one: 'Chapter', many: 'Chapters' },
  },
  branching: {
    type: 'branching',
    label: 'Branching story',
    description:
      'A story with decisions and several endings, as in a video game. You set the number of endings and write scenes, dialogue and choices along the paths that lead to them.',
    tools: ['story', 'entities', 'pages', 'boards', 'search', 'export'],
    pageNoun: { one: 'Text', many: 'Texts' },
  },
  pages: {
    type: 'pages',
    label: 'Pages',
    description: 'A plain ordered set of pages with the full typography and layout tools, and nothing else.',
    tools: ['pages', 'search', 'export'],
    pageNoun: { one: 'Page', many: 'Pages' },
  },
  scratch: {
    type: 'scratch',
    label: 'Scratch pad',
    description: 'Boards for loose notes, sketches, images and recordings, with a few pages for longer writing.',
    tools: ['boards', 'pages', 'search', 'export'],
    pageNoun: { one: 'Note', many: 'Notes' },
  },
};

export const TOOL_LABELS: Record<ToolId, string> = {
  pages: 'Pages',
  story: 'Story',
  entities: 'Entities',
  boards: 'Boards',
  search: 'Search',
  export: 'Export',
};
