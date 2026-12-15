import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { PROJECT_TYPES, TOOL_LABELS } from '@/core/projectTypes';
import { usePrefs } from '@/core/prefs';
import { activateTab, closeProject, closeTab, flush, openTab, selectTool, setPanelOpen, useProject } from '@/core/store';
import type { ToolId } from '@/core/types';
import { Icon, IconButton, Menu, cx, toastError, useIsMobile, type MenuItem } from '@/ui';
import Tour from '@/features/tour/Tour';
import { PANELS, TOOL_ICONS, TabView, describeTab } from './registry';

/**
 * The workspace shell.
 *
 * Desktop:  [rail][panel][ tabs + view ]
 * Phone:    top bar, one view, bottom tool bar; the panel slides over as a drawer.
 *
 * Elements carry data-tour attributes that the tour points at:
 *   rail, tool-<id>, panel, tabs, main, project-menu, save-state
 */
export default function Workspace() {
  const mobile = useIsMobile();
  return (
    <div className="flex h-dvh flex-col bg-paper-2 text-ink print:hidden">
      {mobile ? <MobileLayout /> : <DesktopLayout />}
      <Tour />
    </div>
  );
}

/* ------------------------------ desktop --------------------------- */

function DesktopLayout() {
  const panelOpen = useProject((s) => s.panelOpen);
  const activeTool = useProject((s) => s.activeTool);
  return (
    <div className="flex min-h-0 flex-1">
      <Rail />
      {panelOpen && (
        <aside data-tour="panel" className="flex w-72 shrink-0 flex-col border-r border-line bg-paper-2">
          <Panel tool={activeTool} />
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TabStrip />
        <Main />
      </div>
    </div>
  );
}

function Rail() {
  const type = useProject((s) => s.manifest!.type);
  const activeTool = useProject((s) => s.activeTool);
  const panelOpen = useProject((s) => s.panelOpen);
  return (
    <nav data-tour="rail" aria-label="Tools" className="flex w-13 shrink-0 flex-col items-center gap-1 border-r border-line bg-paper-3 py-2">
      <ProjectMenu />
      <div className="my-1 w-6 border-t border-line-strong/60" />
      {PROJECT_TYPES[type].tools.map((tool) => (
        <RailButton key={tool} tool={tool} active={panelOpen && activeTool === tool} />
      ))}
      <div className="flex-1" />
      <SaveDot />
    </nav>
  );
}

function RailButton({ tool, active }: { tool: ToolId; active: boolean }) {
  return (
    <button
      type="button"
      data-tour={`tool-${tool}`}
      aria-label={TOOL_LABELS[tool]}
      title={TOOL_LABELS[tool]}
      aria-pressed={active}
      onClick={() => selectTool(tool)}
      className={cx(
        'relative flex size-9.5 items-center justify-center rounded-lg transition-colors',
        active ? 'bg-paper text-accent-strong shadow-raised' : 'text-ink-2 hover:bg-paper-4/70 hover:text-ink',
      )}
    >
      <Icon name={TOOL_ICONS[tool]} size="1.3rem" />
    </button>
  );
}

function TabStrip() {
  const tabs = useProject((s) => s.tabs);
  const activeTabId = useProject((s) => s.activeTabId);
  const state = useProject();
  const activeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId]);
  return (
    <div data-tour="tabs" role="tablist" className="flex h-10 shrink-0 items-end gap-0.5 overflow-x-auto border-b border-line bg-paper-3 px-1.5 pt-1.5 [scrollbar-width:none]">
      {tabs.map((tab) => {
        const { title, icon } = describeTab(tab, state);
        const active = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            ref={active ? activeRef : undefined}
            role="tab"
            aria-selected={active}
            tabIndex={0}
            onClick={() => activateTab(tab.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && activateTab(tab.id)}
            onAuxClick={(e) => e.button === 1 && closeTab(tab.id)}
            className={cx(
              'group flex h-8.5 max-w-52 min-w-24 shrink-0 cursor-default items-center gap-1.5 rounded-t-md border border-b-0 pr-1 pl-2.5 text-sm select-none',
              active ? 'border-line bg-paper-2 text-ink' : 'border-transparent text-ink-2 hover:bg-paper-4/50',
            )}
          >
            <Icon name={icon} size="1rem" className={active ? 'text-accent' : 'text-ink-3'} />
            <span className="min-w-0 flex-1 truncate">{title}</span>
            <button
              type="button"
              aria-label={`Close ${title}`}
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.id);
              }}
              className={cx('flex size-5 items-center justify-center rounded-sm text-ink-3 hover:bg-paper-4 hover:text-ink', !active && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
            >
              <Icon name="close" size="0.8rem" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ phone ----------------------------- */

function MobileLayout() {
  const type = useProject((s) => s.manifest!.type);
  const activeTool = useProject((s) => s.activeTool);
  const panelOpen = useProject((s) => s.panelOpen);
  const tabs = useProject((s) => s.tabs);
  const activeTabId = useProject((s) => s.activeTabId);
  const state = useProject();
  const active = tabs.find((t) => t.id === activeTabId);

  const tabItems: MenuItem[] = tabs.map((t) => ({
    label: describeTab(t, state).title,
    icon: describeTab(t, state).icon,
    onSelect: () => activateTab(t.id),
  }));
  if (active) tabItems.push({ label: 'Close this tab', icon: 'close', separated: true, onSelect: () => closeTab(active.id) });

  return (
    <>
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-paper-3 px-1.5 pt-[env(safe-area-inset-top)]">
        <ProjectMenu />
        <Menu items={tabItems}>
          {(p) => (
            <button {...p} type="button" data-tour="tabs" disabled={!tabs.length} className="flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-left font-medium active:bg-paper-4">
              <span className="min-w-0 truncate">{active ? describeTab(active, state).title : 'Nothing open'}</span>
              {tabs.length > 0 && <Icon name="chevronDown" size="1rem" className="shrink-0 text-ink-3" />}
              {tabs.length > 1 && <span className="shrink-0 rounded-full bg-paper-4 px-1.5 text-xs text-ink-2">{tabs.length}</span>}
            </button>
          )}
        </Menu>
        <SaveDot />
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <Main />
        {panelOpen && (
          <div className="absolute inset-0 z-[45] flex" onPointerDown={(e) => e.target === e.currentTarget && setPanelOpen(false)}>
            <aside data-tour="panel" className="flex w-[min(22rem,88vw)] flex-col border-r border-line-strong bg-paper-2 shadow-pop">
              <Panel tool={activeTool} />
            </aside>
            <button type="button" aria-label="Close panel" className="flex-1 bg-ink/25" onClick={() => setPanelOpen(false)} />
          </div>
        )}
      </div>

      <nav data-tour="rail" aria-label="Tools" className="flex shrink-0 items-stretch justify-around border-t border-line bg-paper-3 pb-[env(safe-area-inset-bottom)]">
        {PROJECT_TYPES[type].tools.map((tool) => {
          const on = panelOpen && activeTool === tool;
          return (
            <button
              key={tool}
              type="button"
              data-tour={`tool-${tool}`}
              aria-pressed={on}
              onClick={() => selectTool(tool)}
              className={cx('flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem]', on ? 'text-accent-strong' : 'text-ink-2')}
            >
              <Icon name={TOOL_ICONS[tool]} size="1.35rem" />
              <span className="truncate">{TOOL_LABELS[tool]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

/* ------------------------------ shared ---------------------------- */

function ProjectMenu() {
  const name = useProject((s) => s.manifest!.name);
  const setTipsDismissed = usePrefs((s) => s.setTipsDismissed);
  const markTourSeen = usePrefs((s) => s.markTourSeen);
  const type = useProject((s) => s.manifest!.type);
  const items: MenuItem[] = [
    { label: 'Project settings', icon: 'settings', onSelect: () => openTab('settings') },
    { label: 'Export', icon: 'export', onSelect: () => openTab('export') },
    {
      label: 'Show the tour',
      icon: 'help',
      separated: true,
      onSelect: () => {
        setTipsDismissed(false);
        markTourSeen(type, false);
      },
    },
    { label: 'Save now', icon: 'save', onSelect: () => void flush() },
    {
      label: 'Open the demo project',
      icon: 'book',
      separated: true,
      onSelect: () => void import('@/features/demo').then((m) => m.openDemo()).catch(toastError),
    },
    { label: 'Close project', icon: 'home', onSelect: () => void closeProject() },
  ];
  return (
    <Menu items={items}>
      {(p) => (
        <button
          {...p}
          type="button"
          data-tour="project-menu"
          aria-label={`Project menu: ${name}`}
          title={name}
          className="flex size-9.5 shrink-0 items-center justify-center rounded-lg font-serif text-lg font-semibold text-accent-strong hover:bg-paper-4/70 coarse:size-10"
        >
          <Icon name="menu" size="1.25rem" />
        </button>
      )}
    </Menu>
  );
}

function SaveDot() {
  const saveState = useProject((s) => s.saveState);
  const saveError = useProject((s) => s.saveError);
  const location = useProject((s) => s.location);
  const where = location === 'folder' ? 'to the project folder' : 'in this browser';
  const label =
    saveState === 'saved' ? `All changes saved ${where}` : saveState === 'error' ? `Could not save: ${saveError ?? 'unknown error'}. Click to retry.` : 'Saving…';
  return (
    <button
      type="button"
      data-tour="save-state"
      title={label}
      aria-label={label}
      onClick={() => void flush()}
      className={cx('flex size-9.5 shrink-0 items-center justify-center rounded-lg', saveState === 'error' ? 'text-accent-strong' : 'text-ink-3')}
    >
      {saveState === 'error' ? (
        <Icon name="warning" />
      ) : (
        <span className={cx('size-2 rounded-full transition-colors', saveState === 'saved' ? 'bg-sage' : 'animate-pulse bg-ochre')} />
      )}
    </button>
  );
}

function Panel({ tool }: { tool: ToolId }) {
  const P = PANELS[tool];
  return (
    <Boundary key={tool}>
      <Suspense fallback={null}>
        <P />
      </Suspense>
    </Boundary>
  );
}

function Main() {
  const tabs = useProject((s) => s.tabs);
  const activeTabId = useProject((s) => s.activeTabId);
  const tab = tabs.find((t) => t.id === activeTabId);
  return (
    <main data-tour="main" className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-paper-2">
      {tab ? (
        <Boundary key={tab.id}>
          <Suspense fallback={null}>
            <TabView tab={tab} />
          </Suspense>
        </Boundary>
      ) : (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-ink-3">Nothing is open. Choose something from the panel.</div>
      )}
    </main>
  );
}

/** Keeps a failure in one view from taking down the workspace. */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="m-4 rounded-lg border border-accent/40 bg-accent-soft p-4 text-sm text-accent-strong">
        <p className="font-semibold">This view stopped working.</p>
        <p className="mt-1 font-mono text-xs break-words">{this.state.error.message}</p>
        <p className="mt-2 text-ink-2">Your project is saved. Close this tab and open it again.</p>
      </div>
    );
  }
}
