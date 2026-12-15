/**
 * Poet project data model.
 *
 * This file is the single source of truth for what a project contains, both in
 * memory and on disk (see docs/FORMAT.md for the file layout). Rules:
 *
 *  - Every record has a stable `id`. Things refer to each other by id, never by
 *    name, so renaming is always a one-field change.
 *  - Every record may carry `extensions`: a bag keyed by a namespace string
 *    (e.g. "game.subtitles") holding data Poet does not understand. Poet must
 *    preserve it untouched on load/save. This is the hook for future
 *    integrations (subtitle timing, voice-over file names, engine ids, ...).
 *  - Lengths on a page are stored in physical units (mm, pt), never px.
 */

export const FORMAT_NAME = 'poet-project';
export const FORMAT_VERSION = 1;

export type Id = string;
export type Extensions = Record<string, unknown>;

/* ------------------------------------------------------------------ */
/* Project                                                            */
/* ------------------------------------------------------------------ */

export type ProjectType = 'novel' | 'branching' | 'pages' | 'scratch';

export interface ProjectManifest {
  format: typeof FORMAT_NAME;
  formatVersion: number;
  id: Id;
  name: string;
  type: ProjectType;
  author: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  /** Default page layout and typography; pages may override parts of it. */
  layout: PageLayout;
  /** Linear order of pages. Every page id appears exactly once. */
  pageOrder: Id[];
  /** Index of binary assets stored under media/. */
  media: Record<Id, MediaAsset>;
  cover: Cover;
  extensions?: Extensions;
}

export interface Cover {
  title: string; // falls back to project name when empty
  subtitle: string;
  author: string; // falls back to manifest.author when empty
  imageMediaId: Id | null;
  background: string; // CSS colour
  foreground: string; // CSS colour
  /** Back cover blurb, plain text with blank-line paragraphs. */
  blurb: string;
}

export interface MediaAsset {
  id: Id;
  name: string; // original file name
  mime: string;
  ext: string; // file extension without dot; file lives at media/<id>.<ext>
  size: number; // bytes
  kind: 'image' | 'audio' | 'other';
  width?: number; // px, images
  height?: number; // px, images
  durationSec?: number; // audio
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Page layout & typography                                           */
/* ------------------------------------------------------------------ */

export type PageSizeId = 'a4' | 'a5' | 'letter' | 'trade' | 'digest' | 'pocket' | 'custom';

export interface PageLayout {
  size: PageSizeId;
  widthMm: number;
  heightMm: number;
  marginMm: { top: number; right: number; bottom: number; left: number };
  /** Key into FONTS (core/fonts.ts). */
  fontFamily: string;
  fontSizePt: number;
  /** Unitless multiple of the font size. */
  lineHeight: number;
  /** Space after each paragraph, in pt. */
  paragraphSpacingPt: number;
  /** First-line indent of body paragraphs, in em. */
  firstLineIndentEm: number;
  justify: boolean;
  hyphenate: boolean;
}

/* ------------------------------------------------------------------ */
/* Rich text                                                          */
/* ------------------------------------------------------------------ */

/**
 * Rich text is stored as a ProseMirror/TipTap JSON document. The node and mark
 * vocabulary is fixed and documented in docs/FORMAT.md so that exporters and
 * outside tools can read it without the editor.
 */
export interface RichMark {
  type: string;
  attrs?: Record<string, any>;
}
export interface RichNode {
  type: string;
  attrs?: Record<string, any>;
  content?: RichNode[];
  marks?: RichMark[];
  text?: string;
}
export type RichDoc = RichNode & { type: 'doc' };

export interface Page {
  id: Id;
  title: string;
  /**
   * Outline depth. 0 = top level (a chapter in a novel), 1 = nested under the
   * nearest preceding depth-0 page (a scene), 2 = nested once more.
   */
  depth: 0 | 1 | 2;
  content: RichDoc;
  /** Overrides of the project layout for this page only. */
  layout?: Partial<PageLayout>;
  /** Left out of exports when true (drafts, notes to self). */
  excludeFromExport?: boolean;
  createdAt: string;
  updatedAt: string;
  extensions?: Extensions;
}

/* ------------------------------------------------------------------ */
/* Entities                                                           */
/* ------------------------------------------------------------------ */

/** Built-in kinds. Stored as a plain string so projects can add their own. */
export type EntityKind = 'character' | 'location' | 'event' | 'item' | 'group' | 'term' | (string & {});

export interface EntityAlias {
  id: Id;
  /** What this form is, e.g. "First name", "Nickname", "Title". */
  label: string;
  value: string;
}

export interface EntityField {
  id: Id;
  label: string;
  value: string;
}

export interface Entity {
  id: Id;
  kind: EntityKind;
  /** The primary, full name. */
  name: string;
  /** Other forms the text can refer to this entity by. */
  aliases: EntityAlias[];
  color: string | null;
  summary: string;
  fields: EntityField[];
  /** Free-form notes, plain text. */
  notes: string;
  imageMediaId: Id | null;
  createdAt: string;
  updatedAt: string;
  extensions?: Extensions;
}

/* ------------------------------------------------------------------ */
/* Thought boards                                                     */
/* ------------------------------------------------------------------ */

/** A link from a board item or a story node to something else in the project. */
export interface ProjectRef {
  kind: 'page' | 'entity' | 'board' | 'node';
  id: Id;
}

export interface BoardItem {
  id: Id;
  type: 'note' | 'text' | 'image' | 'audio' | 'ref';
  /** Board coordinates (unitless board units; 1 unit = 1 CSS px at zoom 1). */
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  text?: string;
  color?: string;
  mediaId?: Id;
  ref?: ProjectRef;
  extensions?: Extensions;
}

export interface BoardStroke {
  id: Id;
  /** Flattened [x0, y0, x1, y1, ...] in board coordinates. */
  points: number[];
  color: string;
  width: number;
}

export interface BoardConnector {
  id: Id;
  from: Id; // BoardItem id
  to: Id; // BoardItem id
  label?: string;
  color?: string;
}

export interface Board {
  id: Id;
  name: string;
  items: BoardItem[];
  strokes: BoardStroke[];
  connectors: BoardConnector[];
  view: { x: number; y: number; zoom: number };
  createdAt: string;
  updatedAt: string;
  extensions?: Extensions;
}

/* ------------------------------------------------------------------ */
/* Branching story                                                    */
/* ------------------------------------------------------------------ */

/**
 * A branching story is drawn as one vertical lane per ending. All lanes share
 * the start; a node sits on the set of lanes (endings) still reachable when
 * the story passes through it.
 *
 *  - A node on every lane is a shared moment (drawn as a bar across lanes).
 *  - A node on one lane belongs to that ending's path.
 *  - A `side` node is a small "capillary" branch hanging off a lane: optional
 *    content that rejoins the lane, or carries the player over to another.
 *  - An edge may `lockOut` endings: taking it makes them unreachable.
 */
export interface StoryGraph {
  endings: Ending[];
  nodes: StoryNode[];
  edges: StoryEdge[];
  variables: StoryVariable[];
  extensions?: Extensions;
}

export interface Ending {
  id: Id;
  name: string;
  color: string;
  summary: string;
  extensions?: Extensions;
}

export type StoryNodeKind = 'start' | 'scene' | 'decision' | 'event' | 'ending';

export interface StoryNode {
  id: Id;
  kind: StoryNodeKind;
  title: string;
  summary: string;
  /** Ending ids whose lanes this node sits on. Order follows graph.endings. */
  lanes: Id[];
  /** Vertical slot, 0 at the top. Fractions are allowed while dragging. */
  row: number;
  /** Capillary node: drawn small, beside its lane rather than on it. */
  side: boolean;
  /** For kind 'ending': which ending this node concludes. */
  endingId?: Id;
  /** Entity ids of kind 'location' / 'event' etc. tied to this node. */
  locationId?: Id | null;
  entityIds: Id[];
  /** The written content of the node, in order. */
  script: ScriptBlock[];
  extensions?: Extensions;
}

/**
 * Script blocks are deliberately structured (not rich text) so a game can
 * consume them directly. Line ids are stable and never reused: they are the
 * keys a game would use for subtitles, voice-over and localisation.
 */
export type ScriptBlock = DialogLine | NarrationBlock | DirectionBlock | ChoiceBlock | PageBlock;

export interface DialogLine {
  id: Id;
  type: 'line';
  /** Entity id of the speaker; null for an unnamed or off-screen voice. */
  speakerId: Id | null;
  /** Shown instead of the entity name when set ("???", "Guard #2"). */
  speakerLabel?: string;
  text: string;
  /** Delivery note: "(whispering)", "(off-screen)". */
  direction?: string;
  condition?: Condition | null;
  extensions?: Extensions;
}

export interface NarrationBlock {
  id: Id;
  type: 'narration';
  text: string;
  condition?: Condition | null;
  extensions?: Extensions;
}

/** Stage direction / action / note to the implementer. Not shown to players. */
export interface DirectionBlock {
  id: Id;
  type: 'direction';
  text: string;
  extensions?: Extensions;
}

export interface ChoiceBlock {
  id: Id;
  type: 'choice';
  prompt: string;
  options: ChoiceOption[];
  extensions?: Extensions;
}

export interface ChoiceOption {
  id: Id;
  text: string;
  /** The edge followed when this option is picked, if it leaves the node. */
  edgeId: Id | null;
  condition?: Condition | null;
  effects?: Effect[];
  extensions?: Extensions;
}

/** Embeds a page of the project (a longer body of prose) in the script. */
export interface PageBlock {
  id: Id;
  type: 'page';
  pageId: Id;
  extensions?: Extensions;
}

export interface StoryEdge {
  id: Id;
  from: Id; // StoryNode id
  to: Id; // StoryNode id
  label: string;
  /** Requirement for this edge to be taken. null = always available. */
  condition: Condition | null;
  effects: Effect[];
  /** Ending ids that become unreachable once this edge is taken. */
  lockOut: Id[];
  extensions?: Extensions;
}

export interface StoryVariable {
  id: Id;
  name: string;
  type: 'flag' | 'number' | 'text';
  initial: boolean | number | string;
  description: string;
}

export type Condition =
  | { op: 'all' | 'any'; of: Condition[] }
  | { op: 'not'; of: Condition }
  | { op: '==' | '!=' | '>' | '>=' | '<' | '<='; variableId: Id; value: boolean | number | string };

export interface Effect {
  variableId: Id;
  op: 'set' | 'add';
  value: boolean | number | string;
}

/* ------------------------------------------------------------------ */
/* Workspace                                                          */
/* ------------------------------------------------------------------ */

export type ToolId = 'pages' | 'story' | 'entities' | 'boards' | 'search' | 'export';

export type TabKind = 'page' | 'entity' | 'board' | 'story' | 'node' | 'export' | 'settings';

export interface Tab {
  /** `${kind}:${refId ?? ''}` */
  id: string;
  kind: TabKind;
  refId?: Id;
}
