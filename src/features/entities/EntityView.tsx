import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { newId } from '@/core/ids';
import { PALETTE } from '@/core/project';
import { deleteEntity, openTab, rewritePages, updateBoard, updateEntity, updateStory, useProject } from '@/core/store';
import type { Entity, Id } from '@/core/types';
import { Button, Checkbox, Dialog, EmptyState, Field, Icon, IconButton, Select, TextArea, TextInput, confirm, cx, prompt, toast } from '@/ui';
import { MediaImage, pickMedia } from '@/features/media';
import { BUILTIN_KINDS, kindLabel, orderedKinds, takeFresh } from './kinds';
import { entityForms, entityUsage, linkUnlinked, mergeInBoard, mergeInStory, moveEntityRefs, planMerge, refExcerpts, scanUnlinked, storyUses } from './logic';

const NO_ORDER: Id[] = [];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const ALIAS_LABELS = ['First name', 'Last name', 'Nickname', 'Title', 'Epithet', 'Spelling'];

export default function EntityView({ entityId }: { entityId: Id }) {
  const entity = useProject((s) => s.entities[entityId]);
  if (!entity) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState icon="entities" title="This entity no longer exists" />
      </div>
    );
  }
  return <Form entity={entity} />;
}

function Section({ title, hint, children, action }: { title: string; hint?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-2 flex items-end gap-2 border-b border-line pb-1">
        <h3 className="flex-1 text-xs font-semibold tracking-wide text-ink-2 uppercase">{title}</h3>
        {action}
      </div>
      {hint && <p className="mb-2 text-sm text-ink-3">{hint}</p>}
      {children}
    </section>
  );
}

function Form({ entity }: { entity: Entity }) {
  const id = entity.id;
  const pages = useProject((s) => s.pages);
  const order = useProject((s) => s.manifest?.pageOrder ?? NO_ORDER);
  const entities = useProject((s) => s.entities);
  const story = useProject((s) => s.story);
  const boards = useProject((s) => s.boards);
  const deferredPages = useDeferredValue(pages);

  const usage = useMemo(() => entityUsage(deferredPages, order, id), [deferredPages, order, id]);
  const nodeUses = useMemo(() => storyUses(story, id), [story, id]);
  const places = usage.total + nodeUses.reduce((n, u) => n + u.speaks + (u.location ? 1 : 0) + (u.linked ? 1 : 0), 0);

  const nameRef = useRef<HTMLInputElement>(null);
  const nameAtFocus = useRef(entity.name);
  const datalistId = useId();
  const [mergeOpen, setMergeOpen] = useState(false);

  useEffect(() => {
    if (takeFresh(id)) {
      nameRef.current?.focus();
      nameRef.current?.select();
    }
  }, [id]);

  const patch = (fn: (e: Entity) => void) => updateEntity(id, fn as any);

  const kinds = useMemo(() => {
    const list = orderedKinds(Object.values(entities));
    return list.includes(entity.kind) ? list : [...list, entity.kind];
  }, [entities, entity.kind]);

  const removeAlias = async (aliasId: Id) => {
    const n = usage.byForm[aliasId] ?? 0;
    if (n > 0) {
      const ok = await confirm({
        title: 'Remove this form?',
        message: `${plural(n, 'place')} use it. They will show the name “${entity.name}” instead.`,
        confirmLabel: 'Remove',
        danger: true,
      });
      if (!ok) return;
    }
    patch((e) => void (e.aliases = e.aliases.filter((a) => a.id !== aliasId)));
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${entity.name || 'this entity'}”?`,
      message:
        places > 0
          ? `It is used in ${plural(places, 'place')}. In pages, each mention stays as plain text showing the name it had. Story lines it speaks keep the name as a speaker label.`
          : 'Nothing refers to it yet.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) deleteEntity(id);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 md:px-6">
        <input
          ref={nameRef}
          value={entity.name}
          placeholder="Name"
          aria-label="Name"
          onFocus={() => (nameAtFocus.current = entity.name)}
          onChange={(e) => patch((x) => void (x.name = e.target.value))}
          onBlur={() => {
            const before = nameAtFocus.current;
            if (!entity.name.trim()) {
              patch((x) => void (x.name = before));
              return;
            }
            if (entity.name !== before && places > 0) toast(`Renamed in ${plural(places, 'place')}`);
          }}
          className="w-full rounded-md border border-transparent bg-transparent px-1 text-2xl font-semibold text-ink placeholder:text-ink-3 hover:border-line focus:border-accent focus:bg-paper focus:ring-2 focus:ring-accent/20 focus:outline-none"
        />
        <p className="mt-1 px-1 text-sm text-ink-3">
          {places === 0
            ? 'Not used anywhere yet.'
            : `Used ${plural(usage.total, 'time')} in ${plural(usage.pages.length, 'page')}${nodeUses.length ? `, and in ${plural(nodeUses.length, 'story scene')}` : ''}. Renaming changes every one.`}
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Kind">
            <Select
              value={entity.kind}
              onChange={async (e) => {
                if (e.target.value === '__new') {
                  const k = await prompt({ title: 'New kind of entity', placeholder: 'Kind', confirmLabel: 'Use' });
                  if (k?.trim()) patch((x) => void (x.kind = k.trim().toLowerCase()));
                } else patch((x) => void (x.kind = e.target.value));
              }}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {kindLabel(k)}
                </option>
              ))}
              <option value="__new">Another kind…</option>
            </Select>
          </Field>
          <div>
            <span className="mb-1 block text-[0.8125rem] font-medium text-ink-2">Colour</span>
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Colour">
              <button
                type="button"
                role="radio"
                aria-checked={!entity.color}
                aria-label="No colour"
                title="No colour"
                onClick={() => patch((x) => void (x.color = null))}
                className={cx('flex size-6 items-center justify-center rounded-full border text-ink-3 coarse:size-9', !entity.color ? 'border-ink ring-2 ring-accent/30' : 'border-line-strong')}
              >
                <Icon name="close" size="0.8rem" />
              </button>
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={entity.color === c}
                  aria-label={`Colour ${c}`}
                  onClick={() => patch((x) => void (x.color = c))}
                  className={cx('size-6 rounded-full border coarse:size-9', entity.color === c ? 'border-ink ring-2 ring-accent/30' : 'border-transparent')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <Section title="Other forms" hint="Other ways the text can name it. A reference can use any of these and still follows the entity.">
          <datalist id={datalistId}>
            {ALIAS_LABELS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <div className="space-y-2">
            {entity.aliases.map((a) => (
              <div key={a.id} className="flex items-center gap-2">
                <TextInput
                  list={datalistId}
                  value={a.label}
                  placeholder="Label"
                  aria-label="Form label"
                  onChange={(e) => patch((x) => void (x.aliases.find((y) => y.id === a.id)!.label = e.target.value))}
                  className="w-2/5 min-w-0"
                />
                <TextInput
                  value={a.value}
                  placeholder="Text"
                  aria-label="Form text"
                  onChange={(e) => patch((x) => void (x.aliases.find((y) => y.id === a.id)!.value = e.target.value))}
                  className="min-w-0 flex-1"
                />
                <span className="w-14 shrink-0 text-right text-xs text-ink-3 tabular-nums">{usage.byForm[a.id] ? plural(usage.byForm[a.id], 'use') : 'unused'}</span>
                <IconButton icon="close" label={`Remove ${a.label || 'form'}`} size="sm" onClick={() => void removeAlias(a.id)} />
              </div>
            ))}
          </div>
          <Button size="sm" icon="plus" className="mt-2" onClick={() => patch((x) => void x.aliases.push({ id: newId('al'), label: '', value: '' }))}>
            Add a form
          </Button>
        </Section>

        <Section title="Summary">
          <TextArea
            value={entity.summary}
            rows={2}
            placeholder="A line or two"
            aria-label="Summary"
            onChange={(e) => patch((x) => void (x.summary = e.target.value))}
            className="field-sizing-content min-h-16 w-full"
          />
        </Section>

        <Section title="Details">
          <div className="space-y-2">
            {entity.fields.map((f) => (
              <div key={f.id} className="flex items-center gap-2">
                <TextInput
                  value={f.label}
                  placeholder="Age, role…"
                  aria-label="Detail label"
                  onChange={(e) => patch((x) => void (x.fields.find((y) => y.id === f.id)!.label = e.target.value))}
                  className="w-2/5 min-w-0"
                />
                <TextInput
                  value={f.value}
                  placeholder="Value"
                  aria-label="Detail value"
                  onChange={(e) => patch((x) => void (x.fields.find((y) => y.id === f.id)!.value = e.target.value))}
                  className="min-w-0 flex-1"
                />
                <IconButton icon="close" label={`Remove ${f.label || 'detail'}`} size="sm" onClick={() => patch((x) => void (x.fields = x.fields.filter((y) => y.id !== f.id)))} />
              </div>
            ))}
          </div>
          <Button size="sm" icon="plus" className="mt-2" onClick={() => patch((x) => void x.fields.push({ id: newId('fd'), label: '', value: '' }))}>
            Add a detail
          </Button>
        </Section>

        <Section title="Notes">
          <TextArea
            value={entity.notes}
            rows={4}
            placeholder="Anything else worth remembering"
            aria-label="Notes"
            onChange={(e) => patch((x) => void (x.notes = e.target.value))}
            className="field-sizing-content min-h-28 w-full"
          />
        </Section>

        <Section title="Portrait">
          <div className="flex items-center gap-4">
            <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line-strong bg-paper-3 text-ink-3">
              {entity.imageMediaId ? <MediaImage mediaId={entity.imageMediaId} alt={entity.name} className="size-full object-cover" /> : <Icon name="image" size="1.5rem" />}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                icon="image"
                onClick={async () => {
                  const asset = await pickMedia('image');
                  if (asset) patch((x) => void (x.imageMediaId = asset.id));
                }}
              >
                {entity.imageMediaId ? 'Change image' : 'Choose image'}
              </Button>
              {entity.imageMediaId && (
                <Button variant="ghost" onClick={() => patch((x) => void (x.imageMediaId = null))}>
                  Remove
                </Button>
              )}
            </div>
          </div>
        </Section>

        <Section title="Mentions">
          {usage.pages.length === 0 && nodeUses.length === 0 ? (
            <p className="text-sm text-ink-3">Nothing refers to this entity yet. Insert it from the editor, or use “Find unlinked mentions” below.</p>
          ) : (
            <ul className="space-y-3">
              {usage.pages.map((u) => {
                const page = deferredPages[u.pageId];
                if (!page) return null;
                const ex = refExcerpts(page.content, entities, id, 44, 3);
                return (
                  <li key={u.pageId}>
                    <button type="button" onClick={() => openTab('page', u.pageId)} className="flex w-full items-center gap-2 text-left font-medium hover:text-accent-strong coarse:py-1">
                      <Icon name="pages" size="1rem" className="text-ink-3" />
                      <span className="min-w-0 flex-1 truncate">{page.title || 'Untitled'}</span>
                      <span className="text-xs font-normal text-ink-3">{plural(u.count, 'mention')}</span>
                    </button>
                    {ex.map((x, i) => (
                      <button key={i} type="button" onClick={() => openTab('page', u.pageId)} className="mt-0.5 block w-full pl-6 text-left text-sm text-ink-2 hover:text-ink">
                        {x.before}
                        <mark className="rounded-xs bg-accent-soft px-0.5 text-ink">{x.match}</mark>
                        {x.after}
                      </button>
                    ))}
                    {u.count > ex.length && <p className="pl-6 text-xs text-ink-3">and {u.count - ex.length} more</p>}
                  </li>
                );
              })}
              {nodeUses.map((u) => (
                <li key={u.nodeId}>
                  <button type="button" onClick={() => openTab('node', u.nodeId)} className="flex w-full items-center gap-2 text-left font-medium hover:text-accent-strong coarse:py-1">
                    <Icon name="dialog" size="1rem" className="text-ink-3" />
                    <span className="min-w-0 flex-1 truncate">{u.title || 'Scene'}</span>
                    <span className="text-xs font-normal text-ink-3">
                      {[u.speaks ? `speaks ${plural(u.speaks, 'line')}` : '', u.location ? 'location' : '', u.linked ? 'linked' : ''].filter(Boolean).join(', ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Unlinked entity={entity} />

        <Section title="Merge and delete">
          <div className="flex flex-wrap gap-2">
            <Button icon="link" disabled={Object.keys(entities).length < 2} onClick={() => setMergeOpen(true)}>
              Merge into another…
            </Button>
            <Button variant="danger" icon="trash" onClick={() => void remove()}>
              Delete
            </Button>
          </div>
          <p className="mt-2 text-sm text-ink-3">Deleting leaves each mention as plain text with the name it showed. Merging moves every mention to the other entity first.</p>
        </Section>
      </div>

      {mergeOpen && <MergeDialog entity={entity} onClose={() => setMergeOpen(false)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Unlinked mentions                                                  */
/* ------------------------------------------------------------------ */

function Unlinked({ entity }: { entity: Entity }) {
  const pages = useProject((s) => s.pages);
  const order = useProject((s) => s.manifest?.pageOrder ?? NO_ORDER);
  const [open, setOpen] = useState(false);
  const [matchCase, setMatchCase] = useState(true);
  const deferred = useDeferredValue(pages);
  const forms = useMemo(() => entityForms(entity), [entity]);
  const found = useMemo(() => (open ? scanUnlinked(deferred, order, entity, matchCase) : []), [open, deferred, order, entity, matchCase]);
  const total = found.reduce((n, f) => n + f.count, 0);

  const link = (pageIds?: Id[]) => {
    let n = 0;
    rewritePages((doc) => {
      const r = linkUnlinked(doc, entity, matchCase);
      n += r.count;
      return r.count ? r.doc : null;
    }, pageIds);
    if (n) toast(`Linked ${plural(n, 'mention')}`);
  };

  return (
    <Section
      title="Find unlinked mentions"
      hint="Looks for the name and each other form written as plain text and turns them into references, so renaming reaches them too."
      action={!open ? <Button size="sm" onClick={() => setOpen(true)}>Scan pages</Button> : <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Hide</Button>}
    >
      {open && (
        <div>
          <p className="mb-2 text-sm text-ink-2">
            Looking for {forms.length ? forms.map((f) => `“${f.text}”`).join(', ') : 'nothing: the name is empty'}.
          </p>
          <Checkbox label="Match case" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
          {found.length === 0 ? (
            <p className="mt-3 text-sm text-ink-3">No unlinked mentions.</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-paper">
                {found.map((f) => (
                  <li key={f.pageId} className="flex items-center gap-2 px-3 py-1.5">
                    <button type="button" onClick={() => openTab('page', f.pageId)} className="min-w-0 flex-1 truncate text-left hover:text-accent-strong coarse:py-1.5">
                      {pages[f.pageId]?.title || 'Untitled'}
                    </button>
                    <span className="text-xs text-ink-3 tabular-nums">{plural(f.count, 'match', 'matches')}</span>
                    <Button size="sm" onClick={() => link([f.pageId])}>
                      Link
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-center gap-3">
                <Button variant="primary" onClick={() => link()}>
                  Link all ({total.toLocaleString()})
                </Button>
                <span className="text-xs text-ink-3">Linked text shows the entity’s own spelling.</span>
              </div>
            </>
          )}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Merge                                                              */
/* ------------------------------------------------------------------ */

function MergeDialog({ entity, onClose }: { entity: Entity; onClose(): void }) {
  const entities = useProject((s) => s.entities);
  const others = useMemo(
    () => Object.values(entities).filter((e) => e.id !== entity.id).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
    [entities, entity.id],
  );
  const [targetId, setTargetId] = useState(others[0]?.id ?? '');
  const target = entities[targetId];

  const merge = () => {
    const src = entities[entity.id];
    const tgt = entities[targetId];
    if (!src || !tgt) return;
    const plan = planMerge(src, tgt, () => newId('al'));
    updateEntity(tgt.id, (e) => {
      e.aliases.push(...plan.addAliases);
      e.fields.push(...plan.addFields);
      if (!e.summary.trim()) e.summary = src.summary;
      if (src.notes.trim()) e.notes = e.notes.trim() ? `${e.notes}\n\n${src.notes}` : src.notes;
      if (!e.imageMediaId) e.imageMediaId = src.imageMediaId;
      if (!e.color) e.color = src.color;
    });
    rewritePages((doc) => moveEntityRefs(doc, src.id, tgt.id, plan.aliasMap));
    if (useProject.getState().story) updateStory((g) => mergeInStory(g, src.id, tgt.id));
    for (const b of Object.values(useProject.getState().boards)) {
      if (b.items.some((i) => i.ref?.kind === 'entity' && i.ref.id === src.id)) updateBoard(b.id, (d) => void mergeInBoard(d as any, src.id, tgt.id));
    }
    deleteEntity(src.id);
    onClose();
    openTab('entity', tgt.id);
    toast(`Merged into ${tgt.name}`);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Merge “${entity.name}”`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!target}
            onClick={async () => {
              const ok = await confirm({
                title: 'Merge these entities?',
                message: `“${entity.name}” is deleted. Everything that refers to it moves to “${target?.name}”, and its name and other forms become forms of “${target?.name}”. This cannot be undone.`,
                confirmLabel: 'Merge',
                danger: true,
              });
              if (ok) merge();
            }}
          >
            Merge
          </Button>
        </>
      }
    >
      <Field label="Merge into">
        <Select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          {others.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name || 'Untitled'} ({kindLabel(e.kind).toLowerCase()})
            </option>
          ))}
        </Select>
      </Field>
      <p className="mt-3 text-sm text-ink-2">
        Pages and story lines that use “{entity.name}” will use the other entity instead and read the same as before. Notes and details are copied over.
      </p>
    </Dialog>
  );
}
