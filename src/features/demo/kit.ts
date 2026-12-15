import type {
  ChoiceBlock,
  ChoiceOption,
  Condition,
  DialogLine,
  DirectionBlock,
  Effect,
  Entity,
  EntityKind,
  Id,
  MediaAsset,
  NarrationBlock,
  Page,
  PageBlock,
  PageLayout,
  RichDoc,
  RichMark,
  RichNode,
  StoryEdge,
  StoryNode,
} from '@/core/types';

/**
 * Small builders for writing the demo project by hand. Ids are fixed strings
 * so the pieces (entities, story, texts, boards) can refer to each other.
 */

export const DEMO_TIME = '2026-01-01T09:00:00.000Z';

/* ----------------------------- entities --------------------------- */

export function entity(
  key: string,
  kind: EntityKind,
  name: string,
  o: { aliases?: Record<string, [label: string, value: string]>; color?: string; summary?: string; fields?: [label: string, value: string][]; notes?: string; imageMediaId?: Id } = {},
): Entity {
  return {
    id: `en_${key}`,
    kind,
    name,
    aliases: Object.entries(o.aliases ?? {}).map(([k, [label, value]]) => ({ id: `al_${key}_${k}`, label, value })),
    color: o.color ?? null,
    summary: o.summary ?? '',
    fields: (o.fields ?? []).map(([label, value], i) => ({ id: `fd_${key}_${i}`, label, value })),
    notes: o.notes ?? '',
    imageMediaId: o.imageMediaId ?? null,
    createdAt: DEMO_TIME,
    updatedAt: DEMO_TIME,
  };
}

/** Entity id for a key used in world.ts, e.g. en('sigrun'). */
export const en = (key: string): Id => `en_${key}`;

/* ----------------------------- rich text -------------------------- */

export type Inline = string | RichNode;

const toInline = (parts: Inline[]): RichNode[] => parts.filter((x) => x !== '').map((x) => (typeof x === 'string' ? { type: 'text', text: x } : x));

function marked(mark: RichMark, parts: Inline[]): RichNode[] {
  return toInline(parts).map((n) => (n.type === 'text' ? { ...n, marks: [...(n.marks ?? []), mark] } : n));
}

/** Marks return arrays; spread them into p(): p('It was ', ...i('cold'), '.') */
export const b = (...parts: Inline[]) => marked({ type: 'bold' }, parts);
export const i = (...parts: Inline[]) => marked({ type: 'italic' }, parts);
export const u = (...parts: Inline[]) => marked({ type: 'underline' }, parts);
export const hl = (color: string, ...parts: Inline[]) => marked({ type: 'highlight', attrs: { color } }, parts);
export const style = (attrs: { fontFamily?: string; fontSizePt?: number; color?: string; letterSpacingEm?: number; smallCaps?: true }, ...parts: Inline[]) =>
  marked({ type: 'textStyle', attrs: { fontFamily: null, fontSizePt: null, color: null, letterSpacingEm: null, smallCaps: null, ...attrs } }, parts);
export const sc = (...parts: Inline[]) => style({ smallCaps: true, letterSpacingEm: 0.04 }, ...parts);

/** A reference to an entity: ref('sigrun') shows the name, ref('sigrun', 'first') an alias. */
export function ref(key: string, aliasKey?: string, fallback = ''): RichNode {
  return { type: 'entityRef', attrs: { entityId: en(key), aliasId: aliasKey ? `al_${key}_${aliasKey}` : null, fallback } };
}

let footnoteSeq = 0;
/** Called at the start of a build so footnote ids are the same every time. */
export const resetFootnotes = () => void (footnoteSeq = 0);
export function fn(text: string): RichNode {
  return { type: 'footnote', attrs: { id: `fn_demo_${++footnoteSeq}`, text } };
}

export const br = (): RichNode => ({ type: 'hardBreak' });

type ParaAttrs = { textAlign?: 'left' | 'center' | 'right' | 'justify'; lineHeight?: number; indent?: number; firstLine?: 'indent' | 'none'; spaceBeforePt?: number; spaceAfterPt?: number };

export function p(...parts: Inline[]): RichNode {
  const content = toInline(parts);
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}
/** Paragraph with attributes: pa({ textAlign: 'center' }, 'text'). */
export function pa(attrs: ParaAttrs, ...parts: Inline[]): RichNode {
  return { ...p(...parts), attrs: { textAlign: null, lineHeight: null, indent: null, firstLine: null, spaceBeforePt: null, spaceAfterPt: null, ...attrs } };
}
export function h(level: 1 | 2 | 3 | 4, text: string, textAlign: 'left' | 'center' | 'right' | null = null): RichNode {
  return { type: 'heading', attrs: { level, textAlign }, content: [{ type: 'text', text }] };
}
export const quote = (...blocks: RichNode[]): RichNode => ({ type: 'blockquote', content: blocks });
export const rule = (): RichNode => ({ type: 'horizontalRule' });
export const pageBreak = (): RichNode => ({ type: 'pageBreak' });
export const ul = (...items: (string | RichNode[])[]): RichNode => ({ type: 'bulletList', content: items.map(li) });
export const ol = (...items: (string | RichNode[])[]): RichNode => ({ type: 'orderedList', attrs: { start: 1 }, content: items.map(li) });
const li = (item: string | RichNode[]): RichNode => ({ type: 'listItem', content: typeof item === 'string' ? [p(item)] : item });
export const columns = (...cols: RichNode[][]): RichNode => ({ type: 'columns', attrs: { count: cols.length }, content: cols.map((content) => ({ type: 'column', content })) });
export const image = (mediaId: Id, o: { alt?: string; caption?: string; widthPct?: number; align?: 'left' | 'center' | 'right' | 'float-left' | 'float-right' } = {}): RichNode => ({
  type: 'image',
  attrs: { mediaId, alt: o.alt ?? '', caption: o.caption ?? '', widthPct: o.widthPct ?? 100, align: o.align ?? 'center' },
});
export const doc = (...blocks: RichNode[]): RichDoc => ({ type: 'doc', content: blocks });

export function page(key: string, title: string, depth: Page['depth'], content: RichDoc, o: { layout?: Partial<PageLayout>; excludeFromExport?: boolean } = {}): Page {
  return { id: `pg_${key}`, title, depth, content, createdAt: DEMO_TIME, updatedAt: DEMO_TIME, ...o };
}
export const pg = (key: string): Id => `pg_${key}`;

/* ----------------------------- media ------------------------------ */

export interface DemoMedia {
  asset: MediaAsset;
  blob: Blob;
}

export function svgMedia(key: string, name: string, svg: string, width: number, height: number): DemoMedia {
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  return { asset: { id: `md_${key}`, name, mime: 'image/svg+xml', ext: 'svg', size: blob.size, kind: 'image', width, height, createdAt: DEMO_TIME }, blob };
}
export const md = (key: string): Id => `md_${key}`;

/* ----------------------------- story ------------------------------ */

export const nd = (key: string): Id => `nd_${key}`;
export const ed = (key: string): Id => `ed_${key}`;
export const va = (key: string): Id => `var_${key}`;
export const end = (key: string): Id => `end_${key}`;

/** Block ids are `<node key>_<n>`, assigned by node() in order, so they are stable. */
type Draft<T> = Omit<T, 'id'>;
export type BlockDraft = Draft<DialogLine> | Draft<NarrationBlock> | Draft<DirectionBlock> | (Omit<ChoiceBlock, 'id' | 'options'> & { options: Draft<ChoiceOption>[] }) | Draft<PageBlock>;

/** A line of dialogue. `speaker` is an entity key from world.ts, or null with a label. */
export function line(speaker: string | null, text: string, o: { direction?: string; label?: string; condition?: Condition } = {}): BlockDraft {
  return { type: 'line', speakerId: speaker ? en(speaker) : null, text, ...(o.label ? { speakerLabel: o.label } : {}), ...(o.direction ? { direction: o.direction } : {}), ...(o.condition ? { condition: o.condition } : {}) };
}
export const narr = (text: string, condition?: Condition): BlockDraft => ({ type: 'narration', text, ...(condition ? { condition } : {}) });
export const direct = (text: string): BlockDraft => ({ type: 'direction', text });
export const embed = (pageKey: string): BlockDraft => ({ type: 'page', pageId: pg(pageKey) });
export const opt = (text: string, edgeKey: string | null, o: { condition?: Condition; effects?: Effect[] } = {}): Draft<ChoiceOption> => ({ text, edgeId: edgeKey ? ed(edgeKey) : null, ...o });
export const choice = (prompt: string, ...options: Draft<ChoiceOption>[]): BlockDraft => ({ type: 'choice', prompt, options });

export const flag = (key: string, value = true): Condition => ({ op: '==', variableId: va(key), value });
export const atLeast = (key: string, value: number): Condition => ({ op: '>=', variableId: va(key), value });
export const set = (key: string, value: boolean | number | string = true): Effect => ({ variableId: va(key), op: 'set', value });
export const add = (key: string, value = 1): Effect => ({ variableId: va(key), op: 'add', value });

export function node(
  key: string,
  kind: StoryNode['kind'],
  title: string,
  o: { lanes: string[]; row: number; side?: boolean; summary?: string; location?: string; entities?: string[]; ending?: string; script?: BlockDraft[] },
): StoryNode {
  let n = 0;
  const script = (o.script ?? []).map((blk) => {
    const id = `${key}_${++n}`;
    if (blk.type === 'choice') return { ...blk, id: `ch_${id}`, options: blk.options.map((op, k) => ({ ...op, id: `op_${id}_${k + 1}` })) };
    return { ...blk, id: `ln_${id}` };
  }) as StoryNode['script'];
  return {
    id: nd(key),
    kind,
    title,
    summary: o.summary ?? '',
    lanes: o.lanes.map(end),
    row: o.row,
    side: o.side ?? false,
    ...(o.ending ? { endingId: end(o.ending) } : {}),
    locationId: o.location ? en(o.location) : null,
    entityIds: (o.entities ?? []).map(en),
    script,
  };
}

export function edge(key: string, from: string, to: string, o: { label?: string; condition?: Condition; effects?: Effect[]; lockOut?: string[] } = {}): StoryEdge {
  return { id: ed(key), from: nd(from), to: nd(to), label: o.label ?? '', condition: o.condition ?? null, effects: o.effects ?? [], lockOut: (o.lockOut ?? []).map(end) };
}
