import { useCallback, useEffect, useRef, useState } from 'react';
import { usePrefs } from '@/core/prefs';
import { PROJECT_TYPES } from '@/core/projectTypes';
import { createProject, forgetProject, openFolderProject, openRecent, pickFolder, useProject } from '@/core/store';
import { supportsFolders, listRecents, type RecentProject } from '@/core/storage';
import type { ProjectType } from '@/core/types';
import { importArchive } from '@/features/export/archive';
import { Button, Checkbox, Dialog, Field, IconButton, Menu, Svg, TextInput, confirm, cx, toastError } from '@/ui';

/* --------------------------- small helpers ------------------------- */

const TYPE_ORDER: ProjectType[] = ['novel', 'branching', 'pages', 'scratch'];

function TypeIcon({ type, size = '1.5rem' }: { type: ProjectType; size?: string }) {
  switch (type) {
    case 'novel':
      return (
        <Svg size={size}>
          <path d="M4 3.75h8.5a1.75 1.75 0 0 1 1.75 1.75v10.75H5.75A1.75 1.75 0 0 1 4 14.5V3.75Z" />
          <path d="M4 14.5a1.75 1.75 0 0 1 1.75-1.75h8.5" />
          <path d="M7 6.5h4.5" />
        </Svg>
      );
    case 'branching':
      return (
        <Svg size={size}>
          <circle cx="10" cy="3.75" r="1.5" />
          <circle cx="4.5" cy="16.25" r="1.5" />
          <circle cx="15.5" cy="16.25" r="1.5" />
          <path d="M10 5.25V8M10 8c0 3-5.5 2.5-5.5 6.75M10 8c0 3 5.5 2.5 5.5 6.75" />
        </Svg>
      );
    case 'pages':
      return (
        <Svg size={size}>
          <path d="M5.5 2.75h6.25L15 6v10.5a.75.75 0 0 1-.75.75H5.5a.75.75 0 0 1-.75-.75v-13a.75.75 0 0 1 .75-.75Z" />
          <path d="M11.5 2.75V6.25H15M7.5 10h5M7.5 13h5" />
        </Svg>
      );
    case 'scratch':
      return (
        <Svg size={size}>
          <rect x="2.75" y="3.25" width="14.5" height="13.5" rx="1.5" />
          <rect x="5.25" y="5.75" width="4" height="4" rx=".6" />
          <path d="M11.75 6.5h3M11.75 9h2M5.5 13.25c1.5-1.5 2.5 1 4 0s2-1.5 5 0" />
        </Svg>
      );
  }
}

function relativeDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diff = Date.now() - t;
  const min = Math.round(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`;
  const day = Math.round(hr / 24);
  if (day === 1) return 'yesterday';
  if (day < 30) return `${day} days ago`;
  return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/* ------------------------------- home ------------------------------ */

export default function Home() {
  const status = useProject((s) => s.status);
  const opening = status === 'opening';
  const [recents, setRecents] = useState<RecentProject[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    listRecents()
      .then(setRecents)
      .catch(() => setRecents([]));
  }, []);
  useEffect(refresh, [refresh]);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPromptEvent);
    };
    const done = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', h);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', h);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  const open = (r: RecentProject) => {
    // Called straight from the click: the folder permission prompt needs a user gesture.
    setBusyId(r.id);
    openRecent(r)
      .catch(toastError)
      .finally(() => {
        setBusyId(null);
        refresh();
      });
  };

  const openFolder = () => {
    openFolderProject()
      .catch(toastError)
      .finally(refresh);
  };

  const onArchive = (file: File | undefined) => {
    if (!file) return;
    importArchive(file)
      .catch(toastError)
      .finally(refresh);
  };

  // Loaded on demand so the sample's text is not part of the first download.
  const openDemoProject = () => {
    import('@/features/demo')
      .then((m) => m.openDemo())
      .catch(toastError)
      .finally(refresh);
  };

  const remove = async (r: RecentProject) => {
    const folder = r.location === 'folder';
    const ok = await confirm({
      title: folder ? 'Remove from list' : 'Delete project',
      message: folder
        ? `"${r.name}" will no longer be listed here. The folder and its files are not touched, and you can open it again with Open folder.`
        : `This deletes "${r.name}" and all of its pages, boards and files from this browser. It cannot be undone. Export an archive first if you want to keep a copy.`,
      confirmLabel: folder ? 'Remove' : 'Delete',
      danger: !folder,
    });
    if (!ok) return;
    try {
      await forgetProject(r);
    } catch (err) {
      toastError(err);
    }
    refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-6 md:pt-16">
        <header>
          <h1 className="font-serif text-4xl font-semibold tracking-tight">Poet</h1>
          <p className="mt-1.5 text-sm text-ink-2">A writing tool for structured text: novels, branching stories, pages and notes.</p>
        </header>

        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="primary" icon="plus" disabled={opening} onClick={() => setCreating(true)}>
            New project
          </Button>
          {supportsFolders && (
            <Button icon="folder" disabled={opening} onClick={openFolder}>
              Open folder
            </Button>
          )}
          <Button disabled={opening} onClick={() => fileRef.current?.click()}>
            Import archive
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              onArchive(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        <section className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-paper-2 px-4 py-3" aria-labelledby="demo-heading">
          <div className="min-w-56 flex-1">
            <h2 id="demo-heading" className="text-sm font-semibold">
              Demo project
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              The Bell of Nine Tides: a sample branching story with four endings, a cast of characters and places, in-world texts and thought boards. It is kept in this browser and can be changed freely.
            </p>
          </div>
          <Button disabled={opening} onClick={openDemoProject}>
            Open the demo
          </Button>
        </section>

        <section className="mt-8" aria-labelledby="recent-heading" aria-busy={opening}>
          <h2 id="recent-heading" className="mb-2 text-[0.8125rem] font-semibold tracking-wide text-ink-2 uppercase">
            Recent projects
          </h2>
          {opening && <p className="mb-2 rounded-md border border-line bg-paper-2 px-3 py-2 text-sm text-ink-2">Opening project…</p>}
          {recents === null ? (
            <p className="text-sm text-ink-3">Loading…</p>
          ) : recents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">No projects yet. Choose New project to start one.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper">
              {recents.map((r) => (
                <RecentRow key={r.id} r={r} busy={busyId === r.id} disabled={opening} onOpen={() => open(r)} onRemove={() => void remove(r)} />
              ))}
            </ul>
          )}
        </section>

        <div className="flex-1" />
        <footer className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-3">
          <span className="flex-1">The interface size can be changed in a project's settings.</span>
          {install && (
            <Button
              size="sm"
              onClick={() => {
                const ev = install;
                setInstall(null);
                void ev.prompt().catch(() => {});
              }}
            >
              Install
            </Button>
          )}
        </footer>
      </main>

      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function RecentRow({ r, busy, disabled, onOpen, onRemove }: { r: RecentProject; busy: boolean; disabled: boolean; onOpen(): void; onRemove(): void }) {
  const where = r.location === 'folder' ? (r.handle?.name ?? 'A folder') : 'This browser';
  return (
    <li className="flex items-center gap-1 pr-1.5 hover:bg-paper-2">
      <button
        type="button"
        disabled={disabled}
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left disabled:opacity-60 coarse:py-3"
      >
        <span className="shrink-0 text-ink-3">
          <TypeIcon type={r.type} size="1.375rem" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{busy ? `${r.name} (opening…)` : r.name}</span>
          <span className="block truncate text-xs text-ink-3">
            {PROJECT_TYPES[r.type]?.label ?? r.type} · {where} · {relativeDate(r.lastOpened)}
          </span>
        </span>
      </button>
      <Menu align="end" items={[{ label: r.location === 'folder' ? 'Remove from list' : 'Delete', icon: r.location === 'folder' ? 'close' : 'trash', danger: r.location === 'browser', onSelect: onRemove }]}>
        {(p) => <IconButton {...p} icon="more" label={`Actions for ${r.name}`} disabled={disabled} />}
      </Menu>
    </li>
  );
}

/* --------------------------- new project --------------------------- */

function NewProjectDialog({ onClose }: { onClose(): void }) {
  const authorPref = usePrefs((s) => s.authorName);
  const setAuthorName = usePrefs((s) => s.setAuthorName);
  const [type, setType] = useState<ProjectType>('novel');
  const [name, setName] = useState('');
  const [author, setAuthor] = useState(authorPref);
  const [endings, setEndings] = useState(3);
  const [where, setWhere] = useState<'folder' | 'browser'>(supportsFolders ? 'folder' : 'browser');
  const [folder, setFolder] = useState<FileSystemDirectoryHandle | null>(null);
  const [subfolder, setSubfolder] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    try {
      const h = await pickFolder();
      if (h) {
        setFolder(h);
        setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const trimmed = name.trim();
  const canCreate = !!trimmed && !busy && (where === 'browser' || !!folder);

  const create = async () => {
    if (!canCreate) return;
    setBusy(true);
    setError(null);
    try {
      const base = { name: trimmed, type, author: author.trim() || undefined, endings: type === 'branching' ? endings : undefined };
      setAuthorName(author.trim());
      if (where === 'folder' && folder) await createProject({ ...base, location: 'folder', parent: folder, createFolder: subfolder });
      else await createProject({ ...base, location: 'browser' });
      // The workspace replaces this screen.
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      title="New project"
      width="36rem"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!canCreate} onClick={() => void create()}>
            {busy ? 'Creating…' : 'Create'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <fieldset>
          <legend className="mb-1 text-[0.8125rem] font-medium text-ink-2">Type</legend>
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
            {TYPE_ORDER.map((t) => {
              const def = PROJECT_TYPES[t];
              const on = t === type;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setType(t)}
                  className={cx(
                    'flex gap-2.5 rounded-lg border p-2.5 text-left transition-colors',
                    on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-paper hover:bg-paper-2',
                  )}
                >
                  <span className={cx('mt-0.5 shrink-0', on ? 'text-accent-strong' : 'text-ink-3')}>
                    <TypeIcon type={t} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{def.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-2">{def.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field label="Name">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Author" hint="Saved in this browser and used as the default for new projects.">
          <TextInput value={author} onChange={(e) => setAuthor(e.target.value)} autoComplete="name" />
        </Field>

        {type === 'branching' && (
          <Field label="Number of endings" hint="Endings can be added or removed later.">
            <div className="inline-flex items-center gap-1">
              <IconButton icon="minus" label="Fewer endings" disabled={endings <= 2} onClick={() => setEndings((n) => Math.max(2, n - 1))} />
              <output className="w-8 text-center text-sm font-medium" aria-live="polite">
                {endings}
              </output>
              <IconButton icon="plus" label="More endings" disabled={endings >= 8} onClick={() => setEndings((n) => Math.min(8, n + 1))} />
            </div>
          </Field>
        )}

        <fieldset>
          <legend className="mb-1 text-[0.8125rem] font-medium text-ink-2">Where to keep it</legend>
          {supportsFolders ? (
            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="where" className="mt-1 accent-accent" checked={where === 'folder'} onChange={() => setWhere('folder')} />
                <span>A folder on this computer</span>
              </label>
              {where === 'folder' && (
                <div className="ml-6 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" icon="folder" onClick={() => void choose()}>
                      {folder ? 'Change folder' : 'Choose folder'}
                    </Button>
                    <span className="min-w-0 truncate text-sm text-ink-2">{folder ? folder.name : 'No folder chosen'}</span>
                  </div>
                  <Checkbox label="Create a folder named after the project inside it" checked={subfolder} onChange={(e) => setSubfolder(e.target.checked)} />
                </div>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="where" className="mt-1 accent-accent" checked={where === 'browser'} onChange={() => setWhere('browser')} />
                <span>This browser only</span>
              </label>
            </div>
          ) : (
            <p className="mb-2 text-sm text-ink-2">Folders need a Chromium-based browser on a desktop computer, so this project will be kept in the browser.</p>
          )}
          {where === 'browser' && (
            <p className={cx('rounded-md border border-ochre/50 bg-paper-2 px-3 py-2 text-xs leading-snug text-ink-2', supportsFolders && 'ml-6 mt-1')}>
              The project is kept in this browser's storage for this site. Clearing browsing data or site data deletes it. You can export it as an archive at any time.
            </p>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-md border border-accent/50 bg-accent-soft px-3 py-2 text-sm text-accent-strong">
            {error}
          </p>
        )}
        {/* Lets Enter submit the form. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
