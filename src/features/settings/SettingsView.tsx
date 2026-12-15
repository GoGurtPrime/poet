import { useDeferredValue, useMemo, type ReactNode } from 'react';
import { PROJECT_TYPES } from '@/core/projectTypes';
import { usePrefs } from '@/core/prefs';
import { removeMedia, updateManifest, useProject } from '@/core/store';
import { Button, Field, Icon, TextInput, confirm, cx, toast, type IconName } from '@/ui';
import LayoutForm from '@/features/editor/LayoutForm';
import { MediaImage } from '@/features/media';
import { describeUse, formatBytes, mediaUsage } from './logic';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h3 className="mb-3 border-b border-line pb-1 text-xs font-semibold tracking-wide text-ink-2 uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange(v: boolean): void; label: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors coarse:h-6 coarse:w-11',
          checked ? 'border-accent-strong bg-accent' : 'border-line-strong bg-paper-3',
        )}
      >
        <span className={cx('absolute top-0.5 left-0.5 size-3.5 rounded-full bg-paper shadow-raised transition-transform coarse:size-4.5', checked && 'translate-x-4 coarse:translate-x-5')} />
      </button>
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-xs text-ink-3">{hint}</div>}
      </div>
    </div>
  );
}

export default function SettingsView() {
  const manifest = useProject((s) => s.manifest);
  const location = useProject((s) => s.location);
  const pages = useProject((s) => s.pages);
  const boards = useProject((s) => s.boards);
  const entities = useProject((s) => s.entities);
  const uiScale = usePrefs((s) => s.uiScale);
  const setUiScale = usePrefs((s) => s.setUiScale);
  const tipsDismissed = usePrefs((s) => s.tipsDismissed);
  const setTipsDismissed = usePrefs((s) => s.setTipsDismissed);
  const markTourSeen = usePrefs((s) => s.markTourSeen);

  const dPages = useDeferredValue(pages);
  const media = manifest?.media;
  const cover = manifest?.cover;
  const usage = useMemo(() => (cover ? mediaUsage(dPages, boards, entities, cover) : {}), [dPages, boards, entities, cover]);
  const assets = useMemo(() => Object.values(media ?? {}).sort((a, b) => a.name.localeCompare(b.name)), [media]);

  if (!manifest) return null;
  const type = PROJECT_TYPES[manifest.type];
  const unused = assets.filter((a) => !usage[a.id]?.total);
  const unusedBytes = unused.reduce((n, a) => n + a.size, 0);

  const removeUnused = async () => {
    const ok = await confirm({
      title: `Remove ${unused.length} unused ${unused.length === 1 ? 'file' : 'files'}?`,
      message: `Frees ${formatBytes(unusedBytes)}. Nothing in the project uses ${unused.length === 1 ? 'it' : 'them'}. This cannot be undone.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    unused.forEach((a) => removeMedia(a.id));
    toast(`Removed ${unused.length} ${unused.length === 1 ? 'file' : 'files'}`);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 pb-24 md:px-6">
        <Section title="Project">
          <div className="space-y-4">
            <Field label="Name">
              <TextInput value={manifest.name} onChange={(e) => updateManifest((m) => void (m.name = e.target.value))} />
            </Field>
            <Field label="Author">
              <TextInput value={manifest.author} placeholder="Your name" onChange={(e) => updateManifest((m) => void (m.author = e.target.value))} />
            </Field>
            <div>
              <div className="mb-1 text-[0.8125rem] font-medium text-ink-2">Type</div>
              <div className="text-sm">{type.label}</div>
              <div className="text-xs text-ink-3">Fixed when the project is created.</div>
            </div>
            <div>
              <div className="mb-1 text-[0.8125rem] font-medium text-ink-2">Stored in</div>
              <div className="flex items-center gap-2 text-sm">
                <Icon name={location === 'folder' ? 'folder' : 'browser'} className="text-ink-3" />
                {location === 'folder' ? 'Folder on this computer' : 'This browser'}
              </div>
              {location === 'browser' && (
                <p className="mt-1 text-xs text-ink-3">Clearing this site’s data in the browser removes the project. Use Export, then Project archive, to keep a backup.</p>
              )}
            </div>
          </div>
        </Section>

        <Section title="Default page layout">
          <p className="mb-3 text-sm text-ink-3">Used by every {type.pageNoun.one.toLowerCase()} unless it sets its own.</p>
          <LayoutForm value={manifest.layout} onChange={(next) => updateManifest((m) => void (m.layout = next))} />
        </Section>

        <Section title="Interface">
          <div className="space-y-4">
            <div>
              <label className="mb-1 flex items-center justify-between text-[0.8125rem] font-medium text-ink-2" htmlFor="ui-scale">
                <span>Size of the interface</span>
                <span className="tabular-nums">{uiScale}%</span>
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="ui-scale"
                  type="range"
                  min={80}
                  max={140}
                  step={5}
                  value={uiScale}
                  onChange={(e) => setUiScale(Number(e.target.value))}
                  className="h-8 min-w-0 flex-1 accent-accent"
                />
                <Button size="sm" disabled={uiScale === 100} onClick={() => setUiScale(100)}>
                  Reset
                </Button>
              </div>
              <p className="mt-1 text-xs text-ink-3">Applies to menus, panels and buttons on this device. Pages keep their printed size.</p>
            </div>
            <Switch checked={tipsDismissed} onChange={setTipsDismissed} label="Turn off tips" hint="Hides tips and the tour on this device." />
            <Button
              onClick={() => {
                setTipsDismissed(false);
                markTourSeen(manifest.type, false);
                toast('The tour will show again.');
              }}
            >
              Show the tour again
            </Button>
          </div>
        </Section>

        <Section title="Media">
          {assets.length === 0 ? (
            <p className="text-sm text-ink-3">No images or recordings in this project.</p>
          ) : (
            <>
              <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                {assets.map((a) => {
                  const icon: IconName = a.kind === 'image' ? 'image' : a.kind === 'audio' ? 'audio' : 'note';
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-paper-3 text-ink-3">
                        {a.kind === 'image' ? <MediaImage mediaId={a.id} alt="" className="size-full object-cover" /> : <Icon name={icon} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{a.name}</div>
                        <div className={cx('truncate text-xs', usage[a.id]?.total ? 'text-ink-3' : 'text-accent-strong')}>
                          {a.kind} · {formatBytes(a.size)} · {describeUse(usage[a.id])}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button variant="danger" icon="trash" disabled={unused.length === 0} onClick={() => void removeUnused()}>
                  Remove unused
                </Button>
                <span className="text-xs text-ink-3">
                  {unused.length === 0 ? 'Every file is in use.' : `${unused.length} unused, ${formatBytes(unusedBytes)}`}
                </span>
              </div>
            </>
          )}
        </Section>
      </div>
    </div>
  );
}
