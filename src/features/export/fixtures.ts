import type { Entity, Page, ProjectManifest, RichDoc, StoryGraph } from '@/core/types';
import { DEFAULT_LAYOUT } from '@/core/units';
import type { ExportSource, MediaBytes } from './model';

/** A small project used by the export tests. */

const t = '2026-01-01T00:00:00.000Z';

export const PNG_1PX = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89, 0, 0, 0, 10, 0x49, 0x44, 0x41, 0x54,
  0x78, 0x9c, 0x63, 0, 1, 0, 0, 5, 0, 1, 0x0d, 0x0a, 0x2d, 0xb4, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const page = (id: string, title: string, depth: Page['depth'], content: RichDoc, extra: Partial<Page> = {}): Page => ({ id, title, depth, content, createdAt: t, updatedAt: t, ...extra });

const p = (...content: any[]) => ({ type: 'paragraph', content });
const text = (s: string, marks?: any[]) => ({ type: 'text', text: s, ...(marks ? { marks } : {}) });

export function makeSource(): ExportSource {
  const entities: Record<string, Entity> = {
    en_ada: {
      id: 'en_ada',
      kind: 'character',
      name: 'Ada Lovelace',
      aliases: [{ id: 'al_1', label: 'First name', value: 'Ada' }],
      color: null,
      summary: '',
      fields: [],
      notes: '',
      imageMediaId: null,
      createdAt: t,
      updatedAt: t,
    },
    en_inn: { id: 'en_inn', kind: 'location', name: 'The Inn', aliases: [], color: null, summary: '', fields: [], notes: '', imageMediaId: null, createdAt: t, updatedAt: t },
  };
  const pages: Record<string, Page> = {
    pg_1: page('pg_1', 'The <Beginning> & more', 0, {
      type: 'doc',
      content: [
        { type: 'paragraph' },
        p(text('It was '), text('dark', [{ type: 'bold' }]), text(' and '), text('stormy', [{ type: 'italic' }, { type: 'link', attrs: { href: 'https://example.com/?a=1&b=2' } }]), text('.')),
        p(
          { type: 'entityRef', attrs: { entityId: 'en_ada', aliasId: 'al_1', fallback: 'A' } },
          text(' met '),
          { type: 'entityRef', attrs: { entityId: 'en_ada', aliasId: null, fallback: 'A' } },
          text(' at the inn.'),
          { type: 'footnote', attrs: { id: 'fn1', text: 'A note with <tags> & "quotes".' } },
        ),
        { type: 'paragraph', attrs: { textAlign: 'center', indent: 2, firstLine: 'none', spaceBeforePt: 6, lineHeight: 2 }, content: [text('Centred', [{ type: 'textStyle', attrs: { fontFamily: 'inter', fontSizePt: 14, color: '#ff0000', letterSpacingEm: 0.1, smallCaps: true } }])] },
        { type: 'heading', attrs: { level: 1 }, content: [text('A heading')] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [p(text('one'))] }, { type: 'listItem', content: [p(text('two'))] }] },
        { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [p(text('three'))] }] },
        { type: 'blockquote', content: [p(text('Quoted'))] },
        { type: 'horizontalRule' },
        { type: 'image', attrs: { mediaId: 'md_img', alt: 'A dot', caption: 'Figure 1', widthPct: 50, align: 'float-right' } },
        { type: 'audio', attrs: { mediaId: 'md_snd', title: 'Rain' } },
        { type: 'pageBreak' },
        { type: 'columns', attrs: { count: 2 }, content: [{ type: 'column', content: [p(text('Left'))] }, { type: 'column', content: [p(text('Right'), { type: 'hardBreak' }, text('line'))] }] },
        p(text('H'), text('2', [{ type: 'subscript' }]), text('O and x'), text('2', [{ type: 'superscript' }]), text(' marked', [{ type: 'highlight', attrs: { color: '#ffff00' } }]), text(' gone', [{ type: 'strike' }]), text(' under', [{ type: 'underline' }])),
        { type: 'paragraph' },
      ],
    }),
    pg_2: page('pg_2', 'Scene two', 1, { type: 'doc', content: [p(text('Second scene.'), { type: 'footnote', attrs: { id: 'fn2', text: 'Second note' } })] }),
    pg_x: page('pg_x', 'Secret draft', 0, { type: 'doc', content: [p(text('DO NOT EXPORT'))] }, { excludeFromExport: true }),
    pg_3: page('pg_3', 'Chapter 3', 0, { type: 'doc', content: [p(text('Third.'), { type: 'footnote', attrs: { id: 'fn3', text: 'Third note' } })] }, { layout: { fontSizePt: 14, widthMm: 200 } }),
  };
  const manifest: ProjectManifest = {
    format: 'poet-project',
    formatVersion: 1,
    id: 'pr_test',
    name: 'My: Book?',
    type: 'novel',
    author: 'Jane Writer',
    createdAt: t,
    updatedAt: t,
    layout: { ...DEFAULT_LAYOUT },
    pageOrder: ['pg_1', 'pg_2', 'pg_x', 'pg_3'],
    media: {
      md_img: { id: 'md_img', name: 'dot.png', mime: 'image/png', ext: 'png', size: PNG_1PX.length, kind: 'image', width: 1, height: 1, createdAt: t },
      md_snd: { id: 'md_snd', name: 'rain.mp3', mime: 'audio/mpeg', ext: 'mp3', size: 3, kind: 'audio', createdAt: t },
    },
    cover: { title: '', subtitle: 'A test', author: '', imageMediaId: 'md_img', background: '#223344', foreground: '#ffeedd', blurb: 'First para.\n\nSecond para.' },
  };
  const story: StoryGraph = {
    endings: [
      { id: 'end_a', name: 'Good', color: '#0f0', summary: 'All is well' },
      { id: 'end_b', name: 'Bad', color: '#f00', summary: '' },
    ],
    variables: [
      { id: 'v_key', name: 'hasKey', type: 'flag', initial: false, description: '' },
      { id: 'v_gold', name: 'gold', type: 'number', initial: 0, description: '' },
    ],
    nodes: [
      {
        id: 'nd_start',
        kind: 'start',
        title: 'Opening',
        summary: 'It begins',
        lanes: ['end_a', 'end_b'],
        row: 0,
        side: false,
        locationId: 'en_inn',
        entityIds: [],
        script: [
          { id: 'ln_1', type: 'line', speakerId: 'en_ada', text: 'Hello, "world", again', direction: 'whispering' },
          { id: 'ln_2', type: 'line', speakerId: null, speakerLabel: 'Guard #2', text: 'Halt!\nWho goes there?' },
          { id: 'nr_1', type: 'narration', text: 'Rain falls.', condition: { op: '==', variableId: 'v_key', value: true } },
          { id: 'dr_1', type: 'direction', text: 'Thunder.' },
          {
            id: 'ch_1',
            type: 'choice',
            prompt: 'What now?',
            options: [
              { id: 'op_1', text: 'Go left', edgeId: 'ed_1', effects: [{ variableId: 'v_gold', op: 'add', value: 5 }] },
              { id: 'op_2', text: 'Go right', edgeId: 'ed_2', condition: { op: 'all', of: [{ op: '>=', variableId: 'v_gold', value: 3 }, { op: 'not', of: { op: '==', variableId: 'v_key', value: true } }] } },
            ],
            extensions: { 'game.ui': { style: 'wheel' } },
          },
          { id: 'pb_1', type: 'page', pageId: 'pg_2' },
        ],
        extensions: { 'studio.vo': { take: 3 } },
      },
      { id: 'nd_a', kind: 'ending', title: 'Good end', summary: '', lanes: ['end_a'], row: 6, side: false, endingId: 'end_a', locationId: null, entityIds: [], script: [] },
      { id: 'nd_b', kind: 'ending', title: 'Bad end', summary: '', lanes: ['end_b'], row: 6, side: false, endingId: 'end_b', locationId: null, entityIds: [], script: [] },
    ],
    edges: [
      { id: 'ed_1', from: 'nd_start', to: 'nd_a', label: 'left', condition: null, effects: [], lockOut: ['end_b'] },
      { id: 'ed_2', from: 'nd_start', to: 'nd_b', label: '', condition: null, effects: [], lockOut: [], extensions: { 'game.camera': 'pan' } },
    ],
  };
  return { manifest, pages, entities, story };
}

export function makeMedia(src: ExportSource): MediaBytes {
  return {
    md_img: { asset: src.manifest.media.md_img, bytes: PNG_1PX },
    md_snd: { asset: src.manifest.media.md_snd, bytes: new Uint8Array([1, 2, 3]) },
  };
}

/**
 * A minimal XML well-formedness check: tags balance and nest, attributes are
 * quoted, and every & starts an entity. Enough to catch broken markup.
 */
export function assertWellFormed(xml: string): void {
  const body = xml.replace(/<\?xml[^?]*\?>/, '').replace(/<!DOCTYPE[^>]*>/i, '').replace(/<!--[\s\S]*?-->/g, '');
  const amp = /&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.exec(body);
  if (amp) throw new Error(`Bare & at ${amp.index}: ${body.slice(amp.index - 20, amp.index + 20)}`);
  const stack: string[] = [];
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(body))) {
    const between = body.slice(last, m.index);
    if (between.includes('<')) throw new Error(`Malformed tag near: ${between.slice(between.indexOf('<'), between.indexOf('<') + 60)}`);
    last = re.lastIndex;
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) {
      const open = stack.pop();
      if (open !== name) throw new Error(`</${name}> closes <${open}>`);
    } else stack.push(name);
  }
  if (body.slice(last).includes('<')) throw new Error('Malformed tag at end');
  if (stack.length) throw new Error(`Unclosed: ${stack.join(', ')}`);
}
