import { create } from 'zustand';
import { PROJECT_TYPES } from '@/core/projectTypes';
import type { ProjectType } from '@/core/types';
import type { IconName } from '@/ui';
import { DEFAULT_BOOK_OPTIONS, type BookOptions } from './book';
import { DEFAULT_DOCX_OPTIONS, type DocxOptions } from './docx';
import { DEFAULT_EPUB_OPTIONS, type EpubOptions } from './epub';
import { DEFAULT_TEXT_OPTIONS, type TextOptions } from './text';

export type FormatId = 'book' | 'cover' | 'epub' | 'docx' | 'markdown' | 'text' | 'game-json' | 'dialogue-csv' | 'script' | 'archive';

export interface FormatDef {
  id: FormatId;
  label: string;
  /** One plain line under the label. */
  hint: string;
  group: 'Book' | 'Documents' | 'Story' | 'Project';
  icon: IconName;
}

export const FORMATS: Record<FormatId, FormatDef> = {
  book: { id: 'book', label: 'Book for print / PDF', hint: 'Typeset pages with covers, contents and chapters', group: 'Book', icon: 'print' },
  cover: { id: 'cover', label: 'Cover', hint: 'Title, author, image, colours and blurb', group: 'Book', icon: 'image' },
  epub: { id: 'epub', label: 'EPUB e-book', hint: 'For e-readers and book apps', group: 'Book', icon: 'book' },
  docx: { id: 'docx', label: 'Word document', hint: '.docx with headings, styles and footnotes', group: 'Documents', icon: 'pages' },
  markdown: { id: 'markdown', label: 'Markdown', hint: 'One file, or one file per chapter', group: 'Documents', icon: 'edit' },
  text: { id: 'text', label: 'Plain text', hint: 'Words only, UTF-8', group: 'Documents', icon: 'note' },
  'game-json': { id: 'game-json', label: 'Game script (JSON)', hint: 'Nodes, lines, choices and variables for an engine', group: 'Story', icon: 'branch' },
  'dialogue-csv': { id: 'dialogue-csv', label: 'Dialogue lines (CSV)', hint: 'Every line with its id, for translation and voice', group: 'Story', icon: 'dialog' },
  script: { id: 'script', label: 'Script (HTML / print)', hint: 'Readable script, one section per scene', group: 'Story', icon: 'story' },
  archive: { id: 'archive', label: 'Project archive (.zip)', hint: 'Back up or move the whole project', group: 'Project', icon: 'save' },
};

/** The formats that make sense for a project. */
export function availableFormats(type: ProjectType, hasStory: boolean): FormatDef[] {
  const tools = PROJECT_TYPES[type].tools;
  const out: FormatId[] = [];
  const story: FormatId[] = hasStory ? ['game-json', 'dialogue-csv', 'script'] : [];
  if (type === 'branching') out.push(...story);
  if (tools.includes('pages')) {
    if (type === 'novel' || type === 'pages') out.push('book', 'cover', 'epub');
    out.push('docx', 'markdown', 'text');
    if (type === 'branching' || type === 'scratch') out.push('book', 'epub');
  }
  if (type !== 'branching') out.push(...story);
  out.push('archive');
  return out.map((id) => FORMATS[id]);
}

export const defaultFormat = (type: ProjectType, hasStory: boolean): FormatId => availableFormats(type, hasStory)[0].id;

const lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en';

interface ExportState {
  format: FormatId | null;
  book: BookOptions;
  epub: EpubOptions;
  docx: DocxOptions;
  text: TextOptions;
}

/** The chosen format and its options, shared by the panel and the view. */
export const useExport = create<ExportState>(() => ({
  format: null,
  book: { ...DEFAULT_BOOK_OPTIONS, language: lang },
  epub: { ...DEFAULT_EPUB_OPTIONS, language: lang },
  docx: { ...DEFAULT_DOCX_OPTIONS },
  text: { ...DEFAULT_TEXT_OPTIONS },
}));

export const selectFormat = (format: FormatId) => useExport.setState({ format });

export function setOptions<K extends 'book' | 'epub' | 'docx' | 'text'>(key: K, patch: Partial<ExportState[K]>) {
  useExport.setState((s) => ({ [key]: { ...s[key], ...patch } }) as Partial<ExportState>);
}
