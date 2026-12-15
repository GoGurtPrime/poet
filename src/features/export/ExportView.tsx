import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProject } from '@/core/store';
import type { Id } from '@/core/types';
import { Button, Checkbox, Field, Icon, Segmented, Select, TextArea, TextInput, cx, toast, toastError, useIsMobile } from '@/ui';
import { exportArchive } from './archive';
import { buildBookHtml, buildBookPreview, defaultCopyright, type BookOptions, type BookPreview } from './book';
import CoverEditor from './CoverEditor';
import { buildDocx } from './docx';
import { buildEpub } from './epub';
import { appFontFaceCss, loadMedia, loadMediaUrls, printHtml, saveExport, snapshot } from './io';
import { chaptersOf, mediaIdsIn, safeFileName, usedMediaIds, type ExportSource } from './model';
import { BusyLine, Note, ScaledFrame, Section, useBusy } from './parts';
import { availableFormats, defaultFormat, FORMATS, selectFormat, setOptions, useExport, type FormatDef, type FormatId } from './state';
import { buildDialogueCsv, buildGameScript, buildScriptHtml, gameScriptJson } from './story';
import { buildMarkdown, buildMarkdownZip, buildPlainText } from './text';

/* ------------------------------------------------------------------ */
/* Shared bits                                                        */
/* ------------------------------------------------------------------ */

const progressText = (what: string) => (done: number, total: number) => `${what} ${done} of ${total}`;

function useProjectName() {
  return useProject((s) => s.manifest?.name ?? 'Untitled');
}

/** Chapter count and story presence, for the empty notes. */
function useCounts() {
  return useProject(
    useShallow((s) => {
      if (!s.manifest) return { chapters: 0, pages: 0 };
      const chapters = chaptersOf({ manifest: s.manifest, pages: s.pages }).length;
      return { chapters, pages: s.manifest.pageOrder.length };
    }),
  );
}

function Actions({ children, busy }: { children: ReactNode; busy: string | null }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <BusyLine busy={busy} />
    </div>
  );
}

function NoPages() {
  return <Note>There are no pages to export. Pages marked "Leave out of export" are skipped.</Note>;
}

function SectionsChoice({ value, onChange }: { value: 'breaks' | 'titles'; onChange(v: 'breaks' | 'titles'): void }) {
  return (
    <Field label="Nested pages begin with" hint="Pages indented under a chapter are its sections.">
      <Segmented
        value={value}
        onChange={onChange}
        options={[
          { value: 'breaks', label: 'A break (⁂)' },
          { value: 'titles', label: 'Their title' },
        ]}
      />
    </Field>
  );
}

/* ------------------------------------------------------------------ */
/* Book                                                               */
/* ------------------------------------------------------------------ */

function previewMediaIds(src: ExportSource): Id[] {
  const ids = new Set(mediaIdsIn(chaptersOf(src).slice(0, 3).flatMap((c) => [c.page.content, ...c.sections.map((p) => p.content)])));
  const cover = src.manifest.cover.imageMediaId;
  if (cover) ids.add(cover);
  return [...ids].filter((id) => src.manifest.media[id]);
}

function BookPreviewPane({ opts }: { opts: BookOptions }) {
  // Rebuild when the project or the options change, a moment after the last change.
  const deps = useProject(useShallow((s) => [s.manifest, s.pages, s.entities]));
  const [preview, setPreview] = useState<BookPreview | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const src = snapshot();
        const urls = await loadMediaUrls(src, previewMediaIds(src));
        if (live) setPreview(buildBookPreview(src, opts, { mode: 'preview', mediaSrc: urls, fontFaceCss: appFontFaceCss() }));
      } catch (err) {
        if (live) toastError(err);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [opts, ...deps]);

  return (
    <div className="min-w-0">
      <p className="mb-2 text-[0.8125rem] font-medium text-ink-2">First pages</p>
      <div className="max-h-[75dvh] overflow-y-auto rounded-lg border border-line bg-paper-3/60 p-2">
        {preview ? <ScaledFrame title="Book preview" html={preview.html} widthMm={preview.widthMm} heightMm={preview.heightMm} /> : <div className="aspect-[3/2] w-full" />}
      </div>
      <p className="mt-2 text-xs text-ink-3">An approximation of the opening spreads. The printed book flows every page from the full text.</p>
    </div>
  );
}

function BookFormat() {
  const opts = useExport((s) => s.book);
  const name = useProjectName();
  const { chapters } = useCounts();
  const placeholder = useProject((s) => (s.manifest ? defaultCopyright({ manifest: s.manifest }) : ''));
  const { busy, run } = useBusy();
  const set = (p: Partial<BookOptions>) => setOptions('book', p);

  const fullHtml = async (mode: 'print' | 'file', progress: (t: string) => void) => {
    const src = snapshot();
    const urls = await loadMediaUrls(src, usedMediaIds(src, opts.covers), (d, t) => progress(progressText('Loading media')(d, t)));
    progress('Setting the pages…');
    await new Promise((r) => setTimeout(r, 0));
    return buildBookHtml(src, opts, { mode, mediaSrc: urls, fontFaceCss: mode === 'print' ? appFontFaceCss() : undefined });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Section title="Contents">
          <Checkbox label="Front and back cover" checked={opts.covers} onChange={(e) => set({ covers: e.target.checked })} />
          <Checkbox label="Title page" checked={opts.titlePage} onChange={(e) => set({ titlePage: e.target.checked })} />
          <Checkbox label="Copyright page" checked={opts.copyright} onChange={(e) => set({ copyright: e.target.checked })} />
          {opts.copyright && (
            <TextArea rows={2} aria-label="Copyright text" placeholder={placeholder} value={opts.copyrightText} onChange={(e) => set({ copyrightText: e.target.value })} />
          )}
          <Checkbox label="Table of contents" checked={opts.contents} onChange={(e) => set({ contents: e.target.checked })} />
        </Section>
        <Section title="Pages">
          <Checkbox label="Page numbers" checked={opts.pageNumbers} onChange={(e) => set({ pageNumbers: e.target.checked })} />
          <Checkbox label="Chapters start on a right-hand page" checked={opts.rightHandChapters} onChange={(e) => set({ rightHandChapters: e.target.checked })} />
          <Checkbox label='Label chapters "Chapter 1", "Chapter 2"…' checked={opts.numberChapters} onChange={(e) => set({ numberChapters: e.target.checked })} />
          <SectionsChoice value={opts.sections} onChange={(v) => set({ sections: v })} />
          <Field label="Footnotes" hint="Browsers can't place notes at the foot of each printed page, so they are set as endnotes.">
            <Select value={opts.footnotes} onChange={(e) => set({ footnotes: e.target.value as BookOptions['footnotes'] })}>
              <option value="chapter">At the end of each chapter</option>
              <option value="book">Together at the end of the book</option>
            </Select>
          </Field>
          <Field label="Language" hint="Used for hyphenation.">
            <TextInput value={opts.language} onChange={(e) => set({ language: e.target.value.trim() })} className="max-w-32" />
          </Field>
          <Note>Page size, margins and type come from the project's page layout.</Note>
        </Section>
        <Section title="Export">
          {!chapters ? (
            <NoPages />
          ) : (
            <>
              <Note>Opens your browser's print dialog; choose "Save as PDF" as the printer to get a PDF.</Note>
              <Actions busy={busy}>
                <Button
                  variant="primary"
                  icon="print"
                  disabled={!!busy}
                  onClick={() =>
                    run('Preparing…', async (p) => {
                      const html = await fullHtml('print', p);
                      p('Opening the print dialog…');
                      await printHtml(html);
                    })
                  }
                >
                  Print or save as PDF
                </Button>
                <Button
                  icon="download"
                  disabled={!!busy}
                  onClick={() =>
                    run('Preparing…', (p) => saveExport(safeFileName(name, 'html'), { description: 'Web page', mime: 'text/html', ext: 'html' }, () => fullHtml('file', p)))
                  }
                >
                  Download HTML
                </Button>
              </Actions>
            </>
          )}
        </Section>
      </div>
      <BookPreviewPane opts={opts} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Other formats                                                      */
/* ------------------------------------------------------------------ */

function EpubFormat() {
  const opts = useExport((s) => s.epub);
  const name = useProjectName();
  const { chapters } = useCounts();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-xl space-y-4">
      <Section title="Options">
        <Checkbox label="Title page" checked={opts.titlePage} onChange={(e) => setOptions('epub', { titlePage: e.target.checked })} />
        <Checkbox label='Label chapters "Chapter 1", "Chapter 2"…' checked={opts.numberChapters} onChange={(e) => setOptions('epub', { numberChapters: e.target.checked })} />
        <SectionsChoice value={opts.sections} onChange={(v) => setOptions('epub', { sections: v })} />
        <Field label="Language">
          <TextInput value={opts.language} onChange={(e) => setOptions('epub', { language: e.target.value.trim() })} className="max-w-32" />
        </Field>
        <Note>The cover comes from the Cover section. Footnotes become pop-up notes in readers that support them. Images and audio are included.</Note>
      </Section>
      {!chapters ? (
        <NoPages />
      ) : (
        <Actions busy={busy}>
          <Button
            variant="primary"
            icon="download"
            disabled={!!busy}
            onClick={() =>
              run('Preparing…', (p) =>
                saveExport(safeFileName(name, 'epub'), { description: 'EPUB e-book', mime: 'application/epub+zip', ext: 'epub' }, async () => {
                  const src = snapshot();
                  const media = await loadMedia(src, usedMediaIds(src), (d, t) => p(progressText('Loading media')(d, t)));
                  p('Building the e-book…');
                  return buildEpub(src, opts, media);
                }),
              )
            }
          >
            Export EPUB
          </Button>
        </Actions>
      )}
    </div>
  );
}

function DocxFormat() {
  const opts = useExport((s) => s.docx);
  const name = useProjectName();
  const { chapters } = useCounts();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-xl space-y-4">
      <Section title="Options">
        <Checkbox label="Title page" checked={opts.titlePage} onChange={(e) => setOptions('docx', { titlePage: e.target.checked })} />
        <Checkbox label="Page numbers" checked={opts.pageNumbers} onChange={(e) => setOptions('docx', { pageNumbers: e.target.checked })} />
        <Checkbox label='Label chapters "Chapter 1", "Chapter 2"…' checked={opts.numberChapters} onChange={(e) => setOptions('docx', { numberChapters: e.target.checked })} />
        <SectionsChoice value={opts.sections} onChange={(v) => setOptions('docx', { sections: v })} />
        <Note>
          Opens in Word, LibreOffice, Pages and Google Docs. Chapter titles use the Heading 1 style, footnotes are real footnotes, and PNG, JPEG and GIF images are embedded. Columns become
          ordinary paragraphs.
        </Note>
      </Section>
      {!chapters ? (
        <NoPages />
      ) : (
        <Actions busy={busy}>
          <Button
            variant="primary"
            icon="download"
            disabled={!!busy}
            onClick={() =>
              run('Preparing…', (p) =>
                saveExport(
                  safeFileName(name, 'docx'),
                  { description: 'Word document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' },
                  async () => {
                    const src = snapshot();
                    const media = await loadMedia(
                      src,
                      usedMediaIds(src, false).filter((id) => src.manifest.media[id].kind === 'image'),
                      (d, t) => p(progressText('Loading images')(d, t)),
                    );
                    p('Building the document…');
                    return buildDocx(src, opts, media);
                  },
                )
              )
            }
          >
            Export Word document
          </Button>
        </Actions>
      )}
    </div>
  );
}

function MarkdownFormat() {
  const opts = useExport((s) => s.text);
  const name = useProjectName();
  const { chapters } = useCounts();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-xl space-y-4">
      <Section title="Options">
        <Field label="Output">
          <Segmented
            value={opts.split ? 'zip' : 'one'}
            onChange={(v) => setOptions('text', { split: v === 'zip' })}
            options={[
              { value: 'one', label: 'One file' },
              { value: 'zip', label: 'File per chapter (.zip)' },
            ]}
          />
        </Field>
        <SectionsChoice value={opts.sections} onChange={(v) => setOptions('text', { sections: v })} />
        <Note>
          {opts.split
            ? 'The zip holds one file per chapter, a README.md that lists them, and a media folder with the images and audio they link to.'
            : 'Images and audio are named in the text but not included. Choose "File per chapter" to include them.'}{' '}
          Footnotes use the [^1] footnote syntax.
        </Note>
      </Section>
      {!chapters ? (
        <NoPages />
      ) : (
        <Actions busy={busy}>
          <Button
            variant="primary"
            icon="download"
            disabled={!!busy}
            onClick={() =>
              run('Preparing…', (p) =>
                opts.split
                  ? saveExport(safeFileName(name, 'zip'), { description: 'Zip archive', mime: 'application/zip', ext: 'zip' }, async () => {
                      const src = snapshot();
                      const media = await loadMedia(src, usedMediaIds(src, false), (d, t) => p(progressText('Loading media')(d, t)));
                      return buildMarkdownZip(src, opts, media);
                    })
                  : saveExport(safeFileName(name, 'md'), { description: 'Markdown', mime: 'text/markdown', ext: 'md' }, async () => buildMarkdown(snapshot(), opts)),
              )
            }
          >
            Export Markdown
          </Button>
        </Actions>
      )}
    </div>
  );
}

function TextFormat() {
  const opts = useExport((s) => s.text);
  const name = useProjectName();
  const { chapters } = useCounts();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-xl space-y-4">
      <Section title="Options">
        <SectionsChoice value={opts.sections} onChange={(v) => setOptions('text', { sections: v })} />
        <Note>Words only, in UTF-8. Footnotes are numbered in brackets and listed after each chapter.</Note>
      </Section>
      {!chapters ? (
        <NoPages />
      ) : (
        <Actions busy={busy}>
          <Button
            variant="primary"
            icon="download"
            disabled={!!busy}
            onClick={() => run('Preparing…', () => saveExport(safeFileName(name, 'txt'), { description: 'Plain text', mime: 'text/plain', ext: 'txt' }, async () => buildPlainText(snapshot(), opts)))}
          >
            Export text
          </Button>
        </Actions>
      )}
    </div>
  );
}

function StoryStats() {
  const s = useProject(
    useShallow((st) => {
      const g = st.story;
      if (!g) return { nodes: 0, lines: 0, choices: 0, endings: 0 };
      let lines = 0;
      let choices = 0;
      for (const n of g.nodes)
        for (const b of n.script) {
          if (b.type === 'line') lines++;
          if (b.type === 'choice') choices++;
        }
      return { nodes: g.nodes.length, lines, choices, endings: g.endings.length };
    }),
  );
  return (
    <p className="text-sm text-ink-2">
      {s.nodes} scenes · {s.lines} dialogue lines · {s.choices} choices · {s.endings} endings
    </p>
  );
}

function GameJsonFormat() {
  const name = useProjectName();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-2xl space-y-4">
      <Section title="What it contains">
        <StoryStats />
        <Note>
          The hand-off to a game engine. Every scene with its script blocks in order; each dialogue line keeps its stable id, its speaker's entity id and the speaker's current name.
          Conditions and effects are written as data over the story's variables, so a runtime can evaluate them. Endings, variables, entities (id, kind, name) and the connections between
          scenes are included, and anything stored under "extensions" is passed through untouched.
        </Note>
        <pre className="overflow-x-auto rounded-md border border-line bg-paper-2 p-2.5 font-mono text-xs leading-relaxed text-ink-2">
          {`{ "format": "poet-game-script", "version": 1,
  "project", "endings", "variables", "entities",
  "startNodeId", "nodes": [{ "id", "kind", "title", "lanes",
    "script": [{ "id", "type": "line", "speakerId",
                 "speaker", "text", "condition" }, …],
    "exits" }], "edges" }`}
        </pre>
      </Section>
      <Actions busy={busy}>
        <Button
          variant="primary"
          icon="download"
          disabled={!!busy}
          onClick={() =>
            run('Preparing…', () =>
              saveExport(safeFileName(name, 'json'), { description: 'JSON', mime: 'application/json', ext: 'json' }, async () => {
                const src = snapshot();
                buildGameScript(src); // throws a readable error when there is no story
                return gameScriptJson(src);
              }),
            )
          }
        >
          Export game script
        </Button>
      </Actions>
    </div>
  );
}

function CsvFormat() {
  const name = useProjectName();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-2xl space-y-4">
      <Section title="What it contains">
        <StoryStats />
        <Note>
          One row per player-facing string: dialogue lines, narration, choice prompts and options, in story order. Columns: line id, type, node id, node title, speaker, direction, text.
          The line id is the key to match translations and voice recordings back to the script.
        </Note>
      </Section>
      <Actions busy={busy}>
        <Button
          variant="primary"
          icon="download"
          disabled={!!busy}
          onClick={() =>
            run('Preparing…', () => saveExport(`${safeFileName(name)} lines.csv`, { description: 'CSV', mime: 'text/csv', ext: 'csv' }, async () => buildDialogueCsv(snapshot())))
          }
        >
          Export lines
        </Button>
      </Actions>
    </div>
  );
}

function ScriptFormat() {
  const name = useProjectName();
  const { busy, run } = useBusy();
  return (
    <div className="max-w-2xl space-y-4">
      <Section title="What it contains">
        <StoryStats />
        <Note>
          A readable script for reviews and table reads: one section per scene in map order, dialogue set like a screenplay, and every choice with the scene it leads to and its conditions.
        </Note>
      </Section>
      <Actions busy={busy}>
        <Button variant="primary" icon="print" disabled={!!busy} onClick={() => run('Preparing…', () => printHtml(buildScriptHtml(snapshot())))}>
          Print or save as PDF
        </Button>
        <Button
          icon="download"
          disabled={!!busy}
          onClick={() =>
            run('Preparing…', () => saveExport(`${safeFileName(name)} script.html`, { description: 'Web page', mime: 'text/html', ext: 'html' }, async () => buildScriptHtml(snapshot())))
          }
        >
          Download HTML
        </Button>
      </Actions>
    </div>
  );
}

function ArchiveFormat() {
  const name = useProjectName();
  const location = useProject((s) => s.location);
  const { busy, run } = useBusy();
  return (
    <div className="max-w-xl space-y-4">
      <Section title="Back up or move">
        <Note>
          A .zip of the whole project: pages, boards, entities, story and media, exactly as stored. Open it on another computer or browser with "Import project archive" on the home
          screen; it opens as a new copy.
        </Note>
        {location === 'browser' && (
          <p className="flex gap-2 rounded-md border border-ochre/40 bg-ochre/10 px-3 py-2 text-sm text-ink-2">
            <Icon name="warning" className="mt-0.5 shrink-0 text-ochre" />
            This project is stored in this browser only. Clearing site data removes it, so download an archive from time to time.
          </p>
        )}
      </Section>
      <Actions busy={busy}>
        <Button
          variant="primary"
          icon="download"
          disabled={!!busy}
          onClick={() =>
            run('Packing…', async () => {
              const ok = await saveExport(safeFileName(name, 'zip'), { description: 'Zip archive', mime: 'application/zip', ext: 'zip' }, () => exportArchive());
              if (ok) toast('Archive saved.');
            })
          }
        >
          Download archive
        </Button>
      </Actions>
    </div>
  );
}

const VIEWS: Record<FormatId, () => ReactNode> = {
  book: BookFormat,
  cover: CoverEditor,
  epub: EpubFormat,
  docx: DocxFormat,
  markdown: MarkdownFormat,
  text: TextFormat,
  'game-json': GameJsonFormat,
  'dialogue-csv': CsvFormat,
  script: ScriptFormat,
  archive: ArchiveFormat,
};

/* ------------------------------------------------------------------ */
/* View                                                               */
/* ------------------------------------------------------------------ */

function FormatButton({ f, active, onSelect, compact }: { f: FormatDef; active: boolean; onSelect(): void; compact?: boolean }) {
  if (compact) {
    return (
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onSelect}
        className={cx(
          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[0.8125rem] font-medium whitespace-nowrap coarse:h-10',
          active ? 'border-accent/40 bg-accent-soft text-accent-strong' : 'border-line-strong bg-paper text-ink-2',
        )}
      >
        <Icon name={f.icon} />
        {f.label}
      </button>
    );
  }
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onSelect}
      className={cx(
        'flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors coarse:py-3',
        active ? 'bg-accent-soft text-accent-strong' : 'text-ink hover:bg-paper-3',
      )}
    >
      <Icon name={f.icon} className={cx('mt-0.5 shrink-0', active ? '' : 'text-ink-3')} />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{f.label}</span>
        <span className={cx('block text-xs', active ? 'text-accent-strong/80' : 'text-ink-3')}>{f.hint}</span>
      </span>
    </button>
  );
}

export default function ExportView() {
  const { type, hasStory } = useProject(useShallow((s) => ({ type: s.manifest?.type ?? 'pages', hasStory: !!s.story })));
  const chosen = useExport((s) => s.format);
  const formats = useMemo(() => availableFormats(type, hasStory), [type, hasStory]);
  const format = chosen && formats.some((f) => f.id === chosen) ? chosen : defaultFormat(type, hasStory);
  const mobile = useIsMobile();
  const def = FORMATS[format];
  const View = VIEWS[format];

  const groups = useMemo(() => {
    const out: { group: string; items: FormatDef[] }[] = [];
    for (const f of formats) {
      const g = out.find((x) => x.group === f.group);
      if (g) g.items.push(f);
      else out.push({ group: f.group, items: [f] });
    }
    return out;
  }, [formats]);

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {mobile ? (
        <div role="tablist" aria-label="Formats" className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-line bg-paper-2 px-3 py-2">
          {formats.map((f) => (
            <FormatButton key={f.id} f={f} compact active={f.id === format} onSelect={() => selectFormat(f.id)} />
          ))}
        </div>
      ) : (
        <nav role="tablist" aria-label="Formats" aria-orientation="vertical" className="w-64 shrink-0 overflow-y-auto border-r border-line bg-paper-2 p-2">
          {groups.map((g) => (
            <div key={g.group} className="mb-3">
              <p className="px-2.5 pt-1 pb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">{g.group}</p>
              {g.items.map((f) => (
                <FormatButton key={f.id} f={f} active={f.id === format} onSelect={() => selectFormat(f.id)} />
              ))}
            </div>
          ))}
        </nav>
      )}
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6 md:py-5">
          <header className="mb-4">
            <h1 className="text-lg font-semibold">{def.label}</h1>
            <p className="text-sm text-ink-3">{def.hint}</p>
          </header>
          <View key={format} />
        </div>
      </div>
    </div>
  );
}
