import { docText } from '@/core/richdoc';
import type { Condition, Effect, Entity, Id, ScriptBlock, StoryEdge, StoryGraph, StoryNode } from '@/core/types';
import { noteCollector, renderBlocks, renderNotes, trimBlocks } from './html';
import { coverInfo, esc, type ExportSource } from './model';

/**
 * Branching stories: the game script hand-off (JSON), the dialogue sheet for
 * localisation and voice work (CSV), and a readable script laid out like a
 * screenplay (HTML, printable).
 */

/* ----------------------------- ordering ---------------------------- */

/** Nodes in reading order: by row, then by their first lane, side nodes after. */
export function orderedNodes(g: StoryGraph): StoryNode[] {
  const laneIndex = new Map(g.endings.map((e, i) => [e.id, i]));
  const firstLane = (n: StoryNode) => Math.min(...n.lanes.map((l) => laneIndex.get(l) ?? 99), 99);
  return [...g.nodes].sort((a, b) => a.row - b.row || Number(a.side) - Number(b.side) || firstLane(a) - firstLane(b) || a.title.localeCompare(b.title));
}

export function speakerName(line: { speakerId: Id | null; speakerLabel?: string }, entities: Record<Id, Entity>): string | null {
  if (line.speakerLabel?.trim()) return line.speakerLabel.trim();
  if (line.speakerId) return entities[line.speakerId]?.name ?? null;
  return null;
}

/* ----------------------------- game script ------------------------- */

export interface GameScript {
  format: 'poet-game-script';
  version: 1;
  project: { id: Id; name: string; title: string; author: string; exportedAt: string };
  endings: { id: Id; name: string; summary: string; color: string; extensions?: Record<string, unknown> }[];
  variables: { id: Id; name: string; type: 'flag' | 'number' | 'text'; initial: boolean | number | string; description: string }[];
  entities: { id: Id; kind: string; name: string }[];
  startNodeId: Id | null;
  nodes: GameNode[];
  edges: (StoryEdge & { fromTitle: string; toTitle: string })[];
  extensions?: Record<string, unknown>;
}

export interface GameNode {
  id: Id;
  kind: StoryNode['kind'];
  title: string;
  summary: string;
  lanes: Id[];
  row: number;
  side: boolean;
  endingId: Id | null;
  location: { id: Id; name: string } | null;
  entityIds: Id[];
  script: GameBlock[];
  /** Edges leaving this node, in order. */
  exits: Id[];
  extensions?: Record<string, unknown>;
}

export type GameBlock =
  | { id: Id; type: 'line'; speakerId: Id | null; speaker: string | null; text: string; direction: string | null; condition: Condition | null; extensions?: Record<string, unknown> }
  | { id: Id; type: 'narration'; text: string; condition: Condition | null; extensions?: Record<string, unknown> }
  | { id: Id; type: 'direction'; text: string; extensions?: Record<string, unknown> }
  | {
      id: Id;
      type: 'choice';
      prompt: string;
      options: { id: Id; text: string; edgeId: Id | null; targetNodeId: Id | null; condition: Condition | null; effects: Effect[]; extensions?: Record<string, unknown> }[];
      extensions?: Record<string, unknown>;
    }
  | { id: Id; type: 'page'; pageId: Id; title: string; text: string; extensions?: Record<string, unknown> };

const ext = (e: Record<string, unknown> | undefined) => (e && Object.keys(e).length ? { extensions: e } : {});

function gameBlock(b: ScriptBlock, src: ExportSource, edges: Map<Id, StoryEdge>): GameBlock {
  switch (b.type) {
    case 'line':
      return {
        id: b.id,
        type: 'line',
        speakerId: b.speakerId,
        speaker: speakerName(b, src.entities),
        text: b.text,
        direction: b.direction?.trim() || null,
        condition: b.condition ?? null,
        ...ext(b.extensions),
      };
    case 'narration':
      return { id: b.id, type: 'narration', text: b.text, condition: b.condition ?? null, ...ext(b.extensions) };
    case 'direction':
      return { id: b.id, type: 'direction', text: b.text, ...ext(b.extensions) };
    case 'choice':
      return {
        id: b.id,
        type: 'choice',
        prompt: b.prompt,
        options: b.options.map((o) => ({
          id: o.id,
          text: o.text,
          edgeId: o.edgeId,
          targetNodeId: (o.edgeId && edges.get(o.edgeId)?.to) || null,
          condition: o.condition ?? null,
          effects: o.effects ?? [],
          ...ext(o.extensions),
        })),
        ...ext(b.extensions),
      };
    case 'page': {
      const page = src.pages[b.pageId];
      return { id: b.id, type: 'page', pageId: b.pageId, title: page?.title ?? '', text: page ? docText(page.content, src.entities) : '', ...ext(b.extensions) };
    }
  }
}

export function buildGameScript(src: ExportSource, now = new Date()): GameScript {
  const g = src.story;
  if (!g) throw new Error('This project has no story.');
  const info = coverInfo(src.manifest);
  const edges = new Map(g.edges.map((e) => [e.id, e]));
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const nodes = orderedNodes(g);
  return {
    format: 'poet-game-script',
    version: 1,
    project: { id: src.manifest.id, name: src.manifest.name, title: info.title, author: info.author, exportedAt: now.toISOString() },
    endings: g.endings.map((e) => ({ id: e.id, name: e.name, summary: e.summary, color: e.color, ...ext(e.extensions) })),
    variables: g.variables.map((v) => ({ id: v.id, name: v.name, type: v.type, initial: v.initial, description: v.description })),
    entities: Object.values(src.entities)
      .map((e) => ({ id: e.id, kind: e.kind, name: e.name }))
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
    startNodeId: g.nodes.find((n) => n.kind === 'start')?.id ?? nodes[0]?.id ?? null,
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      summary: n.summary,
      lanes: n.lanes,
      row: n.row,
      side: n.side,
      endingId: n.endingId ?? null,
      location: n.locationId && src.entities[n.locationId] ? { id: n.locationId, name: src.entities[n.locationId].name } : null,
      entityIds: n.entityIds,
      script: n.script.map((b) => gameBlock(b, src, edges)),
      exits: g.edges.filter((e) => e.from === n.id).map((e) => e.id),
      ...ext(n.extensions),
    })),
    edges: g.edges.map((e) => ({ ...e, fromTitle: nodeById.get(e.from)?.title ?? '', toTitle: nodeById.get(e.to)?.title ?? '' })),
    ...ext(g.extensions),
  };
}

export const gameScriptJson = (src: ExportSource, now?: Date) => JSON.stringify(buildGameScript(src, now), null, 2) + '\n';

/* ----------------------------- CSV --------------------------------- */

export function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_COLUMNS = ['line id', 'type', 'node id', 'node title', 'speaker', 'direction', 'text'];

/**
 * Every player-facing string, one per row: dialogue lines, narration, choice
 * prompts and options. Starts with a byte order mark so spreadsheet programs
 * read it as UTF-8.
 */
export function buildDialogueCsv(src: ExportSource): string {
  const g = src.story;
  if (!g) throw new Error('This project has no story.');
  const rows: unknown[][] = [CSV_COLUMNS];
  for (const n of orderedNodes(g)) {
    for (const b of n.script) {
      if (b.type === 'line') rows.push([b.id, 'line', n.id, n.title, speakerName(b, src.entities) ?? '', b.direction ?? '', b.text]);
      else if (b.type === 'narration') rows.push([b.id, 'narration', n.id, n.title, '', '', b.text]);
      else if (b.type === 'choice') {
        if (b.prompt.trim()) rows.push([b.id, 'choice', n.id, n.title, '', '', b.prompt]);
        for (const o of b.options) rows.push([o.id, 'option', n.id, n.title, '', '', o.text]);
      }
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/* ----------------------------- readable script --------------------- */

export function describeCondition(c: Condition | null | undefined, g: StoryGraph): string {
  if (!c) return '';
  const name = (id: Id) => g.variables.find((v) => v.id === id)?.name ?? '?';
  const val = (v: unknown) => (typeof v === 'string' ? `"${v}"` : String(v));
  switch (c.op) {
    case 'all':
    case 'any': {
      const parts = c.of.map((x) => describeCondition(x, g)).filter(Boolean);
      return parts.length > 1 ? `(${parts.join(c.op === 'all' ? ' and ' : ' or ')})` : (parts[0] ?? '');
    }
    case 'not':
      return `not ${describeCondition(c.of, g)}`;
    default: {
      const v = g.variables.find((x) => x.id === c.variableId);
      if (v?.type === 'flag' && c.op === '==' && typeof c.value === 'boolean') return c.value ? name(c.variableId) : `not ${name(c.variableId)}`;
      return `${name(c.variableId)} ${c.op} ${val(c.value)}`;
    }
  }
}

export function describeEffects(effects: Effect[] | undefined, g: StoryGraph): string {
  return (effects ?? [])
    .map((e) => {
      const name = g.variables.find((v) => v.id === e.variableId)?.name ?? '?';
      return e.op === 'add' ? `${name} ${Number(e.value) < 0 ? '−' : '+'}= ${Math.abs(Number(e.value))}` : `${name} = ${typeof e.value === 'string' ? `"${e.value}"` : e.value}`;
    })
    .join(', ');
}

/** A printable script: one section per node, dialogue set like a screenplay. */
export function buildScriptHtml(src: ExportSource): string {
  const g = src.story;
  if (!g) throw new Error('This project has no story.');
  const info = coverInfo(src.manifest);
  const nodes = orderedNodes(g);
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const edgeById = new Map(g.edges.map((e) => [e.id, e]));
  const endingName = (id: Id) => g.endings.find((e) => e.id === id)?.name ?? '';
  const nodeLink = (id: Id | null | undefined) => {
    const n = id ? nodeById.get(id) : null;
    return n ? `<a href="#n-${esc(n.id)}">${esc(n.title || 'Untitled')}</a>` : '<span class="muted">nowhere yet</span>';
  };
  const cond = (c: Condition | null | undefined) => (c ? ` <span class="cond">[if ${esc(describeCondition(c, g))}]</span>` : '');

  let body = `<header class="title"><h1>${esc(info.title)}</h1>${info.subtitle ? `<p class="sub">${esc(info.subtitle)}</p>` : ''}${info.author ? `<p class="by">${esc(info.author)}</p>` : ''}</header>\n`;
  if (g.endings.length) {
    body += `<section class="endings"><h2>Endings</h2><ul>${g.endings.map((e) => `<li><strong>${esc(e.name)}</strong>${e.summary ? ` — ${esc(e.summary)}` : ''}</li>`).join('')}</ul></section>\n`;
  }
  if (g.variables.length) {
    body += `<section class="endings"><h2>Variables</h2><ul>${g.variables
      .map((v) => `<li><strong>${esc(v.name)}</strong> (${v.type}, starts ${esc(typeof v.initial === 'string' ? `"${v.initial}"` : v.initial)})${v.description ? ` — ${esc(v.description)}` : ''}</li>`)
      .join('')}</ul></section>\n`;
  }

  nodes.forEach((n, i) => {
    const kind = { start: 'Start', scene: 'Scene', decision: 'Decision', event: 'Event', ending: 'Ending' }[n.kind];
    const lanes = n.lanes.length === g.endings.length ? 'All paths' : n.lanes.map(endingName).filter(Boolean).join(', ');
    const loc = n.locationId ? src.entities[n.locationId]?.name : '';
    body += `<section class="node" id="n-${esc(n.id)}">\n<h2 class="slug"><span class="num">${i + 1}</span>${esc((n.title || 'Untitled').toUpperCase())}${
      loc ? ` <span class="loc">— ${esc(loc.toUpperCase())}</span>` : ''
    }</h2>\n<p class="meta">${esc(kind)}${n.side ? ' · side branch' : ''}${lanes ? ` · ${esc(lanes)}` : ''}${n.kind === 'ending' && n.endingId ? ` · concludes ${esc(endingName(n.endingId))}` : ''}</p>\n`;
    if (n.summary.trim()) body += `<p class="summary">${esc(n.summary)}</p>\n`;
    for (const b of n.script) {
      switch (b.type) {
        case 'line':
          body += `<div class="line"><p class="speaker">${esc((speakerName(b, src.entities) ?? 'Voice').toUpperCase())}${cond(b.condition)}</p>${
            b.direction?.trim() ? `<p class="paren">(${esc(b.direction.trim().replace(/^\(|\)$/g, ''))})</p>` : ''
          }<p class="dialogue">${esc(b.text)}</p></div>\n`;
          break;
        case 'narration':
          body += `<p class="narration">${esc(b.text)}${cond(b.condition)}</p>\n`;
          break;
        case 'direction':
          body += `<p class="direction">${esc(b.text)}</p>\n`;
          break;
        case 'choice':
          body += `<div class="choice"><p class="prompt">${esc(b.prompt || 'Choice')}</p><ol>${b.options
            .map((o) => {
              const e = o.edgeId ? edgeById.get(o.edgeId) : null;
              const fx = describeEffects(o.effects, g);
              return `<li>${esc(o.text)}${cond(o.condition)} <span class="to">→ ${nodeLink(e?.to)}</span>${fx ? ` <span class="fx">(${esc(fx)})</span>` : ''}</li>`;
            })
            .join('')}</ol></div>\n`;
          break;
        case 'page': {
          const page = src.pages[b.pageId];
          if (!page) break;
          const notes = noteCollector(`${b.id}-`);
          body += `<div class="embedded">${page.title ? `<p class="embedded-title">${esc(page.title)}</p>` : ''}${renderBlocks(trimBlocks(page.content.content), {
            entities: src.entities,
            media: src.manifest.media,
            mediaSrc: () => null,
            addNote: notes.add,
            indentCss: '1.5em',
            audio: 'note',
          })}${renderNotes(notes.notes)}</div>\n`;
          break;
        }
      }
    }
    const exits = g.edges.filter((e) => e.from === n.id);
    if (exits.length) {
      body += `<div class="exits"><p class="exits-head">Leads to</p><ul>${exits
        .map((e) => {
          const fx = describeEffects(e.effects, g);
          const lock = e.lockOut.map(endingName).filter(Boolean);
          return `<li>${nodeLink(e.to)}${e.label ? ` — ${esc(e.label)}` : ''}${cond(e.condition)}${fx ? ` <span class="fx">(${esc(fx)})</span>` : ''}${
            lock.length ? ` <span class="lock">closes ${esc(lock.join(', '))}</span>` : ''
          }</li>`;
        })
        .join('')}</ul></div>\n`;
    }
    body += '</section>\n';
  });

  const css = `
@page { size: A4; margin: 25mm 25mm 25mm 38mm; @bottom-right { content: counter(page) "."; font: 10pt 'Courier Prime', 'Courier New', monospace; } }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Courier Prime', 'Courier New', Courier, monospace; font-size: 12pt; line-height: 1.25; color: #111; margin: 0 auto; max-width: 160mm; padding: 0 4mm; }
@media screen { body { padding: 10mm 6mm; } }
a { color: inherit; }
.title { text-align: center; padding: 70mm 0 40mm; break-after: page; }
.title h1 { font-size: 16pt; text-transform: uppercase; margin: 0; }
.title .sub { margin: 1em 0 0; } .title .by { margin: 3em 0 0; }
.endings { break-after: page; } .endings h2 { font-size: 12pt; text-transform: uppercase; } .endings li { margin: 0.4em 0; }
.node { break-before: auto; margin: 0 0 2.5em; }
.slug { font-size: 12pt; font-weight: bold; margin: 2em 0 0.2em; break-after: avoid; }
.num { display: inline-block; min-width: 3ch; font-weight: normal; }
.loc { font-weight: normal; }
.meta { margin: 0 0 1em 3ch; font-size: 10pt; color: #555; break-after: avoid; }
.summary { margin: 0 0 1em 3ch; font-style: italic; }
.narration, .direction, .embedded, .choice, .exits { margin: 0 0 1em; }
.direction { font-style: italic; color: #333; }
.direction::before { content: "("; } .direction::after { content: ")"; }
.line { margin: 0 0 1em; break-inside: avoid; }
.speaker { margin: 0 0 0 38%; }
.paren { margin: 0 0 0 30%; max-width: 40%; }
.dialogue { margin: 0 15% 0 20%; white-space: pre-wrap; }
.cond { font-size: 10pt; color: #555; text-transform: none; }
.prompt { margin: 0 0 0.3em; font-weight: bold; }
.choice ol { margin: 0; padding-left: 4ch; } .choice li { margin: 0.2em 0; }
.to, .fx, .lock { font-size: 10pt; color: #444; } .lock { color: #8a2d22; }
.exits { border-top: 1px dashed #999; padding-top: 0.4em; font-size: 10.5pt; }
.exits-head { margin: 0; text-transform: uppercase; font-size: 10pt; color: #555; }
.exits ul { margin: 0.2em 0 0; padding-left: 3ch; }
.embedded { font-family: Georgia, serif; font-size: 11pt; line-height: 1.45; border-left: 2px solid #ccc; padding-left: 1em; }
.embedded p { margin: 0 0 0.5em; }
.embedded-title { font-weight: bold; }
.muted { color: #888; }
.notes-list { font-size: 9.5pt; }
`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(info.title)} — script</title>
<style>${css}</style>
</head>
<body>
${body}</body>
</html>
`;
}
