import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ProjectState } from '@/core/store';
import { PROJECT_TYPES } from '@/core/projectTypes';
import type { Tab, TabKind, ToolId } from '@/core/types';
import type { IconName } from '@/ui';

/**
 * The fixed points where features plug into the shell.
 *
 *   tool  -> the panel shown beside the rail when the tool is selected
 *   tab   -> the view shown in the main area for a tab of that kind
 *
 * Each feature owns its files; the shell only knows these entry points.
 */

export const TOOL_ICONS: Record<ToolId, IconName> = {
  pages: 'pages',
  story: 'story',
  entities: 'entities',
  boards: 'boards',
  search: 'search',
  export: 'export',
};

export const PANELS: Record<ToolId, LazyExoticComponent<ComponentType>> = {
  pages: lazy(() => import('@/features/pages/PagesPanel')),
  story: lazy(() => import('@/features/story/StoryPanel')),
  entities: lazy(() => import('@/features/entities/EntitiesPanel')),
  boards: lazy(() => import('@/features/boards/BoardsPanel')),
  search: lazy(() => import('@/features/search/SearchPanel')),
  export: lazy(() => import('@/features/export/ExportPanel')),
};

const PageView = lazy(() => import('@/features/editor/PageView'));
const EntityView = lazy(() => import('@/features/entities/EntityView'));
const BoardView = lazy(() => import('@/features/boards/BoardView'));
const StoryView = lazy(() => import('@/features/story/StoryView'));
const NodeView = lazy(() => import('@/features/story/NodeView'));
const ExportView = lazy(() => import('@/features/export/ExportView'));
const SettingsView = lazy(() => import('@/features/settings/SettingsView'));

export function TabView({ tab }: { tab: Tab }) {
  switch (tab.kind) {
    case 'page':
      return <PageView key={tab.refId} pageId={tab.refId!} />;
    case 'entity':
      return <EntityView key={tab.refId} entityId={tab.refId!} />;
    case 'board':
      return <BoardView key={tab.refId} boardId={tab.refId!} />;
    case 'story':
      return <StoryView />;
    case 'node':
      return <NodeView key={tab.refId} nodeId={tab.refId!} />;
    case 'export':
      return <ExportView />;
    case 'settings':
      return <SettingsView />;
  }
}

const TAB_ICONS: Record<TabKind, IconName> = {
  page: 'pages',
  entity: 'entities',
  board: 'boards',
  story: 'story',
  node: 'dialog',
  export: 'export',
  settings: 'settings',
};

const ENTITY_ICONS: Record<string, IconName> = { character: 'character', location: 'location', event: 'event', item: 'item', group: 'group', term: 'term' };

/** Title and icon for a tab, read from current project state. */
export function describeTab(tab: Tab, s: ProjectState): { title: string; icon: IconName } {
  const icon = TAB_ICONS[tab.kind];
  switch (tab.kind) {
    case 'page':
      return { title: s.pages[tab.refId!]?.title || 'Untitled', icon };
    case 'entity': {
      const e = s.entities[tab.refId!];
      return { title: e?.name || 'Untitled', icon: ENTITY_ICONS[e?.kind ?? ''] ?? icon };
    }
    case 'board':
      return { title: s.boards[tab.refId!]?.name || 'Board', icon };
    case 'story':
      return { title: 'Story map', icon };
    case 'node':
      return { title: s.story?.nodes.find((n) => n.id === tab.refId)?.title || 'Scene', icon };
    case 'export':
      return { title: 'Export', icon };
    case 'settings':
      return { title: s.manifest ? `${PROJECT_TYPES[s.manifest.type].label} settings` : 'Settings', icon };
  }
}
