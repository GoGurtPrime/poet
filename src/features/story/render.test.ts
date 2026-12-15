import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { makeEntity, makeProject } from '@/core/project';
import { useProject } from '@/core/store';
import NodeView from './NodeView';
import { addEdge, addNode } from './ops';
import { makeBlock } from './script';
import StoryPanel from './StoryPanel';
import StoryView from './StoryView';
import { useStoryUi } from './uiState';

// Server rendering reads a store's initial state. These stores read the current state instead.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>();
  const { useSyncExternalStore } = await import('react');
  type Init = import('zustand').StateCreator<unknown>;
  const make = (init: Init) => {
    const api = actual.createStore<unknown>()(init);
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(api.subscribe, () => selector(api.getState()), () => selector(api.getState()));
    return Object.assign(hook, api);
  };
  return { ...actual, create: (init?: Init) => (init ? make(init) : make) };
});

/** Renders each entry point once with a small story, to catch anything that throws while drawing. */
describe('story views render', () => {
  let nodeId = '';
  beforeAll(() => {
    const data = makeProject({ name: 'Test', type: 'branching', endings: 3 });
    const g = data.story!;
    const [A, B, C] = g.endings.map((e) => e.id);
    const ann = makeEntity('character', 'Ann');
    data.entities[ann.id] = ann;
    g.variables.push({ id: 'var_1', name: 'trust', type: 'number', initial: 0, description: '' });
    const cross = addNode(g, { kind: 'decision', title: 'Crossroads', lanes: [A, B, C], row: 1 });
    const alone = addNode(g, { title: 'Alone', lanes: [A], row: 2 });
    const detour = addNode(g, { title: 'Detour', lanes: [B], row: 2, side: true });
    const event = addNode(g, { kind: 'event', title: 'Storm', lanes: [B, C], row: 3 });
    addEdge(g, g.nodes[0].id, cross.id);
    const e = addEdge(g, cross.id, alone.id, 'Go alone')!;
    e.condition = { op: '>=', variableId: 'var_1', value: 2 };
    e.lockOut = [B];
    e.effects = [{ variableId: 'var_1', op: 'add', value: 1 }];
    addEdge(g, cross.id, detour.id);
    addEdge(g, detour.id, event.id);
    addEdge(g, alone.id, g.nodes.find((n) => n.endingId === C)!.id); // crosses lanes
    addEdge(g, event.id, cross.id); // back up the page
    const line = makeBlock('line', { speakerId: ann.id });
    if (line.type === 'line') line.text = 'Which way now?';
    const choice = makeBlock('choice');
    if (choice.type === 'choice') choice.options[0].edgeId = e.id;
    cross.script.push(line, makeBlock('narration'), makeBlock('direction'), choice, makeBlock('page'));
    nodeId = cross.id;
    useProject.setState({ status: 'ready', manifest: data.manifest, entities: data.entities, pages: data.pages, boards: data.boards, story: g });
    useStoryUi.setState({ selection: { type: 'node', id: cross.id }, traceEndingId: A, view: { x: 0, y: 34, zoom: 1 }, viewProjectId: data.manifest.id });
  });

  it('the map', () => {
    const html = renderToString(createElement(StoryView));
    expect(html).toContain('Crossroads');
    expect(html).toContain('Ending A');
    expect(html).toContain('Go alone');
    expect(html).toContain('data-handle');
    useStoryUi.setState({ selection: { type: 'edge', id: useProject.getState().story!.edges[1].id }, traceEndingId: null });
    expect(renderToString(createElement(StoryView))).toContain('Locks out');
  });

  it('the panel', () => {
    const html = renderToString(createElement(StoryPanel));
    expect(html).toContain('Endings');
    expect(html).toContain('Detour');
    expect(html).toContain('trust');
    expect(html).toMatch(/used 2/);
  });

  it('the script editor', () => {
    const html = renderToString(createElement(NodeView, { nodeId }));
    expect(html).toContain('Which way now?');
    expect(html).toContain('Ann');
    expect(html).toContain('Leads to');
    expect(html).toContain('Stays in this scene');
  });

  it('a fresh story shows a hint', () => {
    const data = makeProject({ name: 'Fresh', type: 'branching', endings: 4 });
    useProject.setState({ manifest: data.manifest, story: data.story, entities: {} });
    useStoryUi.setState({ selection: null, view: null });
    expect(renderToString(createElement(StoryView))).toContain('Each lane leads to one ending');
  });
});
