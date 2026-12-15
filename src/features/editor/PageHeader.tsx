import type { Editor } from '@tiptap/core';
import { useCallback, useState } from 'react';
import { updatePage, useProject } from '@/core/store';
import type { PageLayout } from '@/core/types';
import { Button, IconButton, Menu, Popover, cx, type MenuItem } from '@/ui';
import { layoutDiff } from './docUtils';
import { useWordCounts } from './hooks';
import { LayoutForm } from './LayoutForm';
import { EdIcon } from './toolbar/icons';

export type ZoomMode = 'fit' | number;
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const nf = new Intl.NumberFormat();

/** The strip above the sheet: page title, word count, zoom, and this page's layout. */
export function PageHeader({
  pageId,
  editor,
  mobile,
  layout,
  baseLayout,
  zoom,
  zoomMode,
  onZoom,
}: {
  pageId: string;
  editor: Editor;
  mobile: boolean;
  layout: PageLayout;
  baseLayout: PageLayout;
  zoom: number;
  zoomMode: ZoomMode;
  onZoom(mode: ZoomMode): void;
}) {
  const title = useProject((s) => s.pages[pageId]?.title ?? '');
  const overridden = useProject((s) => !!s.pages[pageId]?.layout);

  return (
    <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-paper-2 pr-1.5 pl-2 coarse:h-12">
      <input
        aria-label="Page title"
        value={title}
        placeholder="Untitled"
        onChange={(e) => updatePage(pageId, { title: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault();
            editor.commands.focus('start');
          }
        }}
        className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-base font-semibold text-ink placeholder:font-normal placeholder:text-ink-3 hover:border-line focus:border-accent focus:bg-paper focus:ring-2 focus:ring-accent/20 focus:outline-none coarse:h-10"
      />
      <WordCount editor={editor} mobile={mobile} />
      <ZoomControl zoom={zoom} mode={zoomMode} onZoom={onZoom} mobile={mobile} />
      <LayoutButton pageId={pageId} layout={layout} baseLayout={baseLayout} overridden={overridden} />
    </div>
  );
}

function WordCount({ editor, mobile }: { editor: Editor; mobile: boolean }) {
  const { total, selected } = useWordCounts(editor);
  const words = total === 1 ? 'word' : 'words';
  const long = selected != null ? `${nf.format(selected)} of ${nf.format(total)} ${words}` : `${nf.format(total)} ${words}`;
  const short = selected != null ? `${nf.format(selected)} / ${nf.format(total)}` : long;
  return (
    <span className="shrink-0 px-1.5 text-xs whitespace-nowrap text-ink-3 tabular-nums" title={selected != null ? `${long} selected` : long}>
      {mobile ? short : long}
    </span>
  );
}

function ZoomControl({ zoom, mode, onZoom, mobile }: { zoom: number; mode: ZoomMode; onZoom(mode: ZoomMode): void; mobile: boolean }) {
  const step = (dir: 1 | -1) => {
    // Move to the next tenth in that direction.
    const next = dir > 0 ? Math.floor(zoom * 10 + 1.001) / 10 : Math.ceil(zoom * 10 - 1.001) / 10;
    onZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)));
  };
  const items: MenuItem[] = [
    { label: 'Fit width', checked: mode === 'fit', onSelect: () => onZoom('fit') },
    ...ZOOM_STEPS.map((z, i) => ({ label: `${Math.round(z * 100)}%`, checked: mode === z, separated: i === 0, onSelect: () => onZoom(z) })),
  ];
  if (mobile) {
    items.push({ label: 'Zoom in', icon: 'zoomIn', separated: true, onSelect: () => step(1) }, { label: 'Zoom out', icon: 'zoomOut', onSelect: () => step(-1) });
  }
  return (
    <div className="flex shrink-0 items-center">
      {!mobile && <IconButton icon="zoomOut" label="Zoom out" size="sm" disabled={zoom <= ZOOM_MIN} onClick={() => step(-1)} />}
      <Menu items={items} align="end">
        {(p) => (
          <button
            {...p}
            type="button"
            title={mode === 'fit' ? 'Zoom: fit width' : 'Zoom'}
            aria-label={`Zoom, ${Math.round(zoom * 100)} percent`}
            className="flex h-7 min-w-12 items-center justify-center gap-1 rounded-md px-1 text-xs text-ink-2 tabular-nums hover:bg-paper-3 hover:text-ink coarse:h-10"
          >
            {mode === 'fit' && <EdIcon name="fitWidth" size="0.95rem" className="text-ink-3" />}
            {Math.round(zoom * 100)}%
          </button>
        )}
      </Menu>
      {!mobile && <IconButton icon="zoomIn" label="Zoom in" size="sm" disabled={zoom >= ZOOM_MAX} onClick={() => step(1)} />}
    </div>
  );
}

function LayoutButton({ pageId, layout, baseLayout, overridden }: { pageId: string; layout: PageLayout; baseLayout: PageLayout; overridden: boolean }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        ref={setAnchor}
        type="button"
        aria-label="Page layout"
        title={overridden ? 'Page layout (this page has its own)' : 'Page layout'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          'relative inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent transition-colors coarse:size-10',
          open ? 'border-accent/25 bg-accent-soft text-accent-strong' : 'text-ink-2 hover:bg-paper-3 hover:text-ink',
        )}
      >
        <EdIcon name="pageLayout" />
        {overridden && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />}
      </button>
      <Popover anchor={anchor} open={open} onClose={close} align="end">
        <div className="w-80 max-w-full p-3">
          <div className="mb-3">
            <h3 className="text-sm font-semibold">Layout of this page</h3>
            <p className="mt-0.5 text-xs text-ink-3">Changes here apply to this page only. Other pages keep the project layout.</p>
          </div>
          <LayoutForm value={layout} base={baseLayout} onChange={(next) => updatePage(pageId, { layout: layoutDiff(baseLayout, next) })} />
          <div className="mt-3 flex justify-end border-t border-line pt-2.5">
            <Button size="sm" disabled={!overridden} onClick={() => updatePage(pageId, { layout: undefined })}>
              Reset to project layout
            </Button>
          </div>
        </div>
      </Popover>
    </>
  );
}
