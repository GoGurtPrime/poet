import { getSchema } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PROJECT_TYPES } from '@/core/projectTypes';
import { docFromText, docText } from '@/core/richdoc';
import { getProject, setPageContent, useProject } from '@/core/store';
import type { PageLayout, RichDoc, RichNode } from '@/core/types';
import { fitWidthZoom, paperStyle, resolveLayout } from '@/core/units';
import { EmptyState, useIsMobile } from '@/ui';
import { EditorBridge } from './bridge';
import { ContextBar } from './ContextBar';
import { clamp, sanitizeDoc, toStoredDoc } from './docUtils';
import { EntityPopover, type EntityTarget } from './EntityPopover';
import { buildExtensions } from './extensions';
import { FootnoteList, FootnotePopover, useFootnotes } from './Footnotes';
import { useKeyboardInset } from './hooks';
import { PageHeader, ZOOM_MAX, ZOOM_MIN, type ZoomMode } from './PageHeader';
import { SuggestList } from './SuggestList';
import { editLink } from './toolbar/actions';
import { Toolbar } from './toolbar/Toolbar';
import { useSelectedMedia } from './toolbar/state';
import './editor.css';

/** The zoom last chosen, kept while the app is open so every page opens the same way. */
let rememberedZoom: ZoomMode = 'fit';

const SAVE_DELAY_MS = 300;

/** The page editor: title strip, toolbar, and the page as a sheet of paper. */
export default function PageView({ pageId }: { pageId: string }) {
  const exists = useProject((s) => !!s.pages[pageId] && !!s.manifest);
  if (!exists) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        <EmptyState icon="pages" title="This page no longer exists">
          Close this tab and choose another page.
        </EmptyState>
      </div>
    );
  }
  return <PageEditor key={pageId} pageId={pageId} />;
}

/**
 * Stored content as something the editor can certainly load. Content the
 * schema refuses even after cleaning falls back to its plain text rather than
 * to nothing.
 */
function loadable(schema: Schema, content: RichDoc | undefined): RichDoc {
  const clean = sanitizeDoc(content);
  try {
    schema.nodeFromJSON(clean).check();
    return clean;
  } catch {
    return docFromText(docText(clean, getProject().entities));
  }
}

function PageEditor({ pageId }: { pageId: string }) {
  const mobile = useIsMobile();
  const projectType = useProject((s) => s.manifest!.type);
  const baseLayout = useProject((s) => s.manifest!.layout);
  const pageLayout = useProject((s) => s.pages[pageId]?.layout);
  const layout = useMemo(() => resolveLayout(baseLayout, pageLayout), [baseLayout, pageLayout]);
  const entitiesOn = PROJECT_TYPES[projectType].tools.includes('entities');

  const bridge = useMemo(() => new EditorBridge(), []);
  bridge.entitiesEnabled = entitiesOn;

  // Room the editor keeps between the caret and the edges when it scrolls; the
  // bottom grows while the on-screen keyboard is up (see below).
  const scrollInsets = useRef({ top: 32, bottom: 32, left: 0, right: 0 }).current;

  const setup = useMemo(() => {
    const extensions = buildExtensions({ bridge, pageId });
    const schema = getSchema(extensions);
    return { extensions, schema, content: loadable(schema, getProject().pages[pageId]?.content) };
  }, [bridge, pageId]);

  const editorProps = useMemo(
    () => ({
      attributes: { class: 'poet-doc', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Page text' },
      scrollThreshold: scrollInsets,
      scrollMargin: scrollInsets,
    }),
    [scrollInsets],
  );

  const editor = useEditor({
    extensions: setup.extensions,
    content: setup.content,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps,
  });

  usePersistence(editor, pageId, setup.schema);

  /* ---------------- popovers opened from inside the text ---------------- */

  const [footnote, setFootnote] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [entityTarget, setEntityTarget] = useState<EntityTarget | null>(null);
  const closeFootnote = useCallback(() => setFootnote(null), []);
  const closeEntity = useCallback(() => setEntityTarget(null), []);

  useEffect(() => {
    bridge.onFootnoteClick = (id) => {
      const anchor = editor.view.dom.querySelector<HTMLElement>(`[data-footnote-id="${CSS.escape(id)}"]`);
      if (anchor) setFootnote({ id, anchor });
    };
    bridge.onEntityClick = (pos, anchor) => setEntityTarget({ pos, anchor });
    bridge.onLink = () => void editLink(editor);
  }, [bridge, editor]);

  /* ---------------- zoom ---------------- */

  const scroller = useRef<HTMLDivElement>(null);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(rememberedZoom);
  const [available, setAvailable] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const pad = (mobile ? 0.5 : 1.5) * rem * 2;
      setAvailable(Math.max(120, el.clientWidth - pad));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobile]);

  const fit = available == null ? 1 : fitWidthZoom(layout.widthMm, available);
  // On a desktop "fit" never enlarges the page; on a phone it is the true fit, so nothing scrolls sideways.
  const zoom = zoomMode === 'fit' ? (mobile ? fit : Math.min(1, fit)) : zoomMode;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const changeZoom = useCallback((mode: ZoomMode) => {
    rememberedZoom = mode;
    setZoomMode(mode);
  }, []);

  // Keep the same part of the text in view when the zoom changes.
  const lastZoom = useRef(zoom);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && lastZoom.current !== zoom && lastZoom.current > 0) el.scrollTop = el.scrollTop * (zoom / lastZoom.current);
    lastZoom.current = zoom;
  }, [zoom]);

  // Ctrl/⌘ + wheel zooms the sheet instead of the whole browser page.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const next = clamp(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1), ZOOM_MIN, ZOOM_MAX);
      changeZoom(Math.round(next * 100) / 100);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [changeZoom]);

  /* ---------------- phone keyboard ---------------- */

  const keyboard = useKeyboardInset(mobile);
  // The phone toolbar is 3rem tall; in px it follows the interface scale.
  const barHeight = mobile ? 3 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) : 0;
  const [extraBottom, setExtraBottom] = useState(0);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !mobile || !keyboard) {
      scrollInsets.bottom = 32;
      setExtraBottom(0);
      return;
    }
    // The part of the scrolling area hidden behind the keyboard and the pinned toolbar.
    const hidden = Math.max(0, el.getBoundingClientRect().bottom - (window.innerHeight - keyboard - barHeight));
    scrollInsets.bottom = hidden + 24;
    setExtraBottom(hidden);
  }, [keyboard, mobile, scrollInsets, barHeight]);

  /* ---------------- render ---------------- */

  const toolbar = <Toolbar editor={editor} bridge={bridge} pageId={pageId} layout={layout} entities={entitiesOn} mobile={mobile} keyboardInset={keyboard} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader pageId={pageId} editor={editor} mobile={mobile} layout={layout} baseLayout={baseLayout} zoom={zoom} zoomMode={zoomMode} onZoom={changeZoom} />
      {!mobile && toolbar}

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={scroller} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-paper-2 [scrollbar-gutter:stable]">
          <div className={mobile ? 'flex w-max min-w-full justify-center px-2 py-3' : 'flex w-max min-w-full justify-center px-6 py-6'} style={extraBottom ? { paddingBottom: extraBottom + 16 } : undefined}>
            <Sheet editor={editor} layout={layout} zoom={zoom} ready={available != null} footnoteOpenId={footnote?.id ?? null} onFootnote={(id, anchor) => setFootnote({ id, anchor })} />
          </div>
        </div>
        <MediaBar editor={editor} />
      </div>

      {mobile && (
        <>
          {/* Pinned to the top of the keyboard while it is up; otherwise the last row of the view. */}
          {keyboard > 0 && <div style={{ height: barHeight }} className="shrink-0" />}
          <div className="z-40 shrink-0" style={keyboard > 0 ? { position: 'fixed', left: 0, right: 0, bottom: keyboard } : undefined}>
            {toolbar}
          </div>
        </>
      )}

      <FootnoteLayer editor={editor} open={footnote} onClose={closeFootnote} />
      <EntityPopover editor={editor} target={entityTarget} onClose={closeEntity} />
      {entitiesOn && <SuggestList bridge={bridge} bottomGuard={mobile ? barHeight : 0} />}
    </div>
  );
}

/** The sheet of paper: the editable text and, at its foot, the page's footnotes. */
function Sheet({
  editor,
  layout,
  zoom,
  ready,
  footnoteOpenId,
  onFootnote,
}: {
  editor: Editor;
  layout: PageLayout;
  zoom: number;
  ready: boolean;
  footnoteOpenId: string | null;
  onFootnote(id: string, anchor: HTMLElement): void;
}) {
  const notes = useFootnotes(editor);
  const style = useMemo(() => paperStyle(layout, zoom), [layout, zoom]);
  return (
    <div
      className="paper poet-sheet"
      style={ready ? style : { ...style, visibility: 'hidden' }}
      onMouseDown={(e) => {
        // A press in the margins puts the caret in the text rather than nowhere.
        if (e.target === e.currentTarget) {
          e.preventDefault();
          editor.commands.focus();
        }
      }}
    >
      <EditorContent editor={editor} className="poet-editor" />
      <FootnoteList notes={notes} openId={footnoteOpenId} onOpen={onFootnote} />
    </div>
  );
}

function FootnoteLayer({ editor, open, onClose }: { editor: Editor; open: { id: string; anchor: HTMLElement } | null; onClose(): void }) {
  const notes = useFootnotes(editor);
  return <FootnotePopover editor={editor} notes={notes} open={open} onClose={onClose} />;
}

function MediaBar({ editor }: { editor: Editor }) {
  const media = useSelectedMedia(editor);
  return media ? <ContextBar editor={editor} media={media} /> : null;
}

/**
 * Saving and reloading. The editor's document goes to the store a moment
 * after each change, and at once on blur, when the tab is hidden and on
 * unmount. When something else rewrites the page (find and replace, an entity
 * being deleted), the store's revision number changes and the editor takes the
 * new content, keeping the caret where it was as far as possible.
 */
function usePersistence(editor: Editor, pageId: string, schema: Schema) {
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const save = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = undefined;
      if (!dirty.current) return;
      dirty.current = false;
      try {
        setPageContent(pageId, toStoredDoc(editor.getJSON() as RichNode));
      } catch {
        /* the editor is gone; the last scheduled save already ran */
      }
    };
    const onUpdate = () => {
      dirty.current = true;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(save, SAVE_DELAY_MS);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    editor.on('update', onUpdate);
    editor.on('blur', save);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save, true);
    return () => {
      editor.off('update', onUpdate);
      editor.off('blur', save);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save, true);
      save();
    };
  }, [editor, pageId]);

  const rev = useProject((s) => s.pageRevs[pageId] ?? 0);
  const seenRev = useRef(rev);
  useEffect(() => {
    if (rev === seenRev.current) return;
    seenRev.current = rev;
    // The rewrite was made from the stored content, so that is now the truth.
    if (timer.current) clearTimeout(timer.current);
    timer.current = undefined;
    dirty.current = false;
    const content = loadable(schema, getProject().pages[pageId]?.content);
    const { from, to } = editor.state.selection;
    editor
      .chain()
      .setContent(content, { emitUpdate: false })
      .command(({ tr }) => {
        const max = tr.doc.content.size;
        try {
          tr.setSelection(TextSelection.between(tr.doc.resolve(Math.min(from, max)), tr.doc.resolve(Math.min(to, max))));
        } catch {
          /* keep the selection the new content came with */
        }
        return true;
      })
      .run();
  }, [rev, editor, pageId, schema]);
}
