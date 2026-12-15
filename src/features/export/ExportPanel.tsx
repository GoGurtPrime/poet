import { useShallow } from 'zustand/react/shallow';
import { openTab, useProject } from '@/core/store';
import { Icon, PanelHeader, cx } from '@/ui';
import { availableFormats, defaultFormat, selectFormat, useExport } from './state';

/** Compact list of export formats. Choosing one opens the Export tab on it. */
export default function ExportPanel() {
  const { type, hasStory, exportTabActive } = useProject(
    useShallow((s) => ({ type: s.manifest?.type ?? 'pages', hasStory: !!s.story, exportTabActive: s.activeTabId === 'export:' })),
  );
  const chosen = useExport((s) => s.format);
  const formats = availableFormats(type, hasStory);
  const current = chosen && formats.some((f) => f.id === chosen) ? chosen : defaultFormat(type, hasStory);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Export" />
      <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {formats.map((f, i) => {
          const active = exportTabActive && f.id === current;
          const newGroup = i > 0 && formats[i - 1].group !== f.group;
          return (
            <li key={f.id} className={newGroup ? 'mt-1.5 border-t border-line pt-1.5' : ''}>
              <button
                type="button"
                onClick={() => {
                  selectFormat(f.id);
                  openTab('export');
                }}
                className={cx(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors coarse:py-2.5',
                  active ? 'bg-accent-soft text-accent-strong' : 'text-ink hover:bg-paper-3',
                )}
              >
                <Icon name={f.icon} className={active ? '' : 'text-ink-3'} />
                <span className="min-w-0 flex-1 truncate">{f.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
