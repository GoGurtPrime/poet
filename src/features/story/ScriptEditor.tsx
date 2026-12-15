import { forwardRef, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type TextareaHTMLAttributes } from 'react';
import { docText } from '@/core/richdoc';
import { createEntity, getProject, openTab, updateStory, useProject } from '@/core/store';
import type { ChoiceBlock, ChoiceOption, DialogLine, DirectionBlock, Id, NarrationBlock, PageBlock, ScriptBlock, StoryNode } from '@/core/types';
import { Button, Icon, IconButton, Menu, confirm, cx, prompt, toast, useIsTouch, type MenuItem } from '@/ui';
import { ConditionButton, EffectsButton } from './ConditionEditor';
import { nodeTitle } from './model';
import { BLOCK_LABEL, TYPE_CYCLE, convertBlock, isEmptyBlock, makeBlock, makeOption, moveBlock, nextSpeaker, removeBlock, removeOption, setOptionTarget, type BlockType } from './script';
import { useStory } from './uiState';

/**
 * The script of one node: an ordered list of blocks, written from the
 * keyboard. Enter in a line starts the other speaker's reply; Ctrl+Enter
 * repeats the kind of block; Tab on an empty block changes its kind;
 * Backspace on an empty block removes it; Alt+Up/Down moves it.
 */

type Field = 'text' | 'speaker';

interface Api {
  focus(blockId: Id, field?: Field): void;
  patch<T extends ScriptBlock>(blockId: Id, fn: (b: T) => void): void;
  insertAfter(blockId: Id | null, block: ScriptBlock, field?: Field): void;
  remove(blockId: Id, ask?: boolean): void;
  move(blockId: Id, delta: -1 | 1): void;
  convert(blockId: Id, type: BlockType): void;
  key(e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>, blockId: Id): void;
  nodeId: Id;
}

const currentNode = (nodeId: Id) => getProject().story?.nodes.find((n) => n.id === nodeId);

function makeApi(nodeId: Id, requestFocus: (id: Id, field: Field) => void): Api {
  const edit = (fn: (script: ScriptBlock[], node: StoryNode) => void) =>
    updateStory((g) => {
      const n = g.nodes.find((x) => x.id === nodeId);
      if (n) fn(n.script, n);
    });
  const api: Api = {
    nodeId,
    focus: (id, field = 'text') => requestFocus(id, field),
    patch(blockId, fn) {
      edit((s) => {
        const b = s.find((x) => x.id === blockId);
        if (b) fn(b as never);
      });
    },
    insertAfter(blockId, block, field = 'text') {
      edit((s) => {
        const i = blockId ? s.findIndex((x) => x.id === blockId) : s.length - 1;
        s.splice(i < 0 ? s.length : i + 1, 0, block);
      });
      requestFocus(block.id, field);
    },
    remove(blockId, ask = false) {
      const script = currentNode(nodeId)?.script ?? [];
      const i = script.findIndex((b) => b.id === blockId);
      if (i < 0) return;
      const go = () => {
        updateStory((g) => removeBlock(g, nodeId, blockId));
        const near = script[i - 1] ?? script[i + 1];
        if (near) requestFocus(near.id, 'text');
      };
      const b = script[i];
      if (ask && !isEmptyBlock(b)) {
        void confirm({
          title: `Delete this ${BLOCK_LABEL[b.type].toLowerCase()}?`,
          message: b.type === 'choice' ? 'Its options and the connections they made are removed.' : undefined,
          confirmLabel: 'Delete',
          danger: true,
        }).then((ok) => ok && go());
      } else go();
    },
    move(blockId, delta) {
      edit((s) => {
        const i = s.findIndex((x) => x.id === blockId);
        moveBlock(s, i, delta < 0 ? i - 1 : i + 2);
      });
    },
    convert(blockId, type) {
      edit((s) => {
        const i = s.findIndex((x) => x.id === blockId);
        if (i >= 0) s[i] = convertBlock(s[i], type);
      });
      requestFocus(blockId, 'text');
    },
    key(e, blockId) {
      if (e.nativeEvent.isComposing) return;
      const script = currentNode(nodeId)?.script ?? [];
      const i = script.findIndex((b) => b.id === blockId);
      const b = script[i];
      if (!b) return;
      const field = (e.currentTarget.dataset.field ?? '') as Field | '';
      const mod = e.ctrlKey || e.metaKey;
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        api.move(blockId, e.key === 'ArrowUp' ? -1 : 1);
        if (field) requestFocus(blockId, field);
      } else if (e.key === 'Enter' && mod) {
        e.preventDefault();
        api.insertAfter(blockId, makeBlock(b.type === 'page' ? 'line' : b.type, b.type === 'line' ? b : undefined));
      } else if (e.key === 'Enter' && !e.shiftKey && b.type === 'line' && field === 'text') {
        e.preventDefault();
        const speaker = nextSpeaker(script, i);
        api.insertAfter(blockId, makeBlock('line', speaker), speaker.speakerId || speaker.speakerLabel ? 'text' : 'speaker');
      } else if (e.key === 'Tab' && !e.shiftKey && !mod && !e.altKey && field === 'text' && isEmptyBlock(b)) {
        e.preventDefault();
        api.convert(blockId, TYPE_CYCLE[(TYPE_CYCLE.indexOf(b.type) + 1) % TYPE_CYCLE.length]);
      } else if (e.key === 'Backspace' && field === 'text' && e.currentTarget.value === '' && isEmptyBlock(b)) {
        e.preventDefault();
        api.remove(blockId);
      }
    },
  };
  return api;
}

/* ------------------------------ fields ---------------------------- */

/** A textarea as tall as its text. */
const AutoTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function AutoTextarea({ value, className, ...rest }, outer) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const fitHeight = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(fitHeight, [value]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Text rewraps when the column changes width.
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fitHeight();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <textarea
      ref={(el) => {
        ref.current = el;
        if (typeof outer === 'function') outer(el);
        else if (outer) outer.current = el;
      }}
      rows={1}
      value={value}
      className={cx('block w-full resize-none overflow-hidden rounded-sm border border-transparent bg-transparent px-1.5 py-1 leading-snug placeholder:text-ink-3 hover:border-line focus:border-line-strong focus:bg-paper focus:outline-none coarse:text-base', className)}
      {...rest}
    />
  );
});

const tag = 'mt-1.5 w-16 shrink-0 text-[0.625rem] font-semibold tracking-wider text-ink-3 uppercase select-none';

/* ------------------------------ line ------------------------------ */

type SpeakerItem = { type: 'entity'; id: Id; name: string } | { type: 'create'; name: string } | { type: 'label'; name: string } | { type: 'none' };

function SpeakerPicker({ line, api }: { line: DialogLine; api: Api }) {
  const entities = useProject((s) => s.entities);
  const entity = line.speakerId ? entities[line.speakerId] : undefined;
  const display = entity?.name ?? line.speakerLabel ?? '';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [hi, setHi] = useState(0);
  /** The user has typed or moved through the list, so Enter means "pick this one". */
  const [armed, setArmed] = useState(false);

  const items = useMemo<SpeakerItem[]>(() => {
    if (!open) return [];
    const q = (text ?? '').trim().toLowerCase();
    const chars = Object.values(entities)
      .filter((e) => e.kind === 'character')
      .sort((a, b) => a.name.localeCompare(b.name));
    const starts = chars.filter((c) => c.name.toLowerCase().startsWith(q));
    const rest = q ? chars.filter((c) => !c.name.toLowerCase().startsWith(q) && (c.name.toLowerCase().includes(q) || c.aliases.some((a) => a.value.toLowerCase().includes(q)))) : [];
    const out: SpeakerItem[] = [...starts, ...rest].slice(0, 30).map((c) => ({ type: 'entity', id: c.id, name: c.name || 'Unnamed' }));
    const exact = chars.some((c) => c.name.toLowerCase() === q);
    if (q && !exact) out.push({ type: 'create', name: text!.trim() }, { type: 'label', name: text!.trim() });
    if (!q && (line.speakerId || line.speakerLabel)) out.push({ type: 'none' });
    return out;
  }, [open, text, entities, line.speakerId, line.speakerLabel]);

  const close = () => {
    setOpen(false);
    setText(null);
    setHi(0);
    setArmed(false);
  };
  const choose = (item: SpeakerItem, thenText: boolean) => {
    let speakerId: Id | null = null;
    let label: string | undefined;
    if (item.type === 'entity') speakerId = item.id;
    else if (item.type === 'create') speakerId = createEntity('character', item.name).id;
    else if (item.type === 'label') label = item.name;
    api.patch<DialogLine>(line.id, (b) => {
      b.speakerId = speakerId;
      if (label) b.speakerLabel = label;
      else delete b.speakerLabel;
    });
    close();
    if (thenText) api.focus(line.id, 'text');
  };

  return (
    <div className="relative min-w-0">
      <input
        data-field="speaker"
        aria-label="Speaker"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        value={text ?? display}
        placeholder="Speaker"
        style={{ color: text == null ? (entity?.color ?? undefined) : undefined }}
        className={cx(
          'h-7 w-full rounded-sm border border-transparent bg-transparent px-1.5 text-[0.8125rem] font-semibold tracking-wide uppercase placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-3 placeholder:normal-case hover:border-line focus:border-line-strong focus:bg-paper focus:outline-none coarse:h-9 coarse:text-base',
          !entity && line.speakerLabel && 'italic',
        )}
        onFocus={(e) => {
          setOpen(true);
          e.currentTarget.select();
        }}
        onBlur={close}
        onChange={(e) => {
          setText(e.target.value);
          setHi(0);
          setArmed(true);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'ArrowDown' && open && !e.altKey) {
            e.preventDefault();
            setHi((h) => (armed ? Math.min(items.length - 1, h + 1) : 0));
            setArmed(true);
          } else if (e.key === 'ArrowUp' && open && !e.altKey) {
            e.preventDefault();
            setHi((h) => Math.max(0, h - 1));
            setArmed(true);
          } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            if (open && armed && items[hi]) choose(items[hi], true);
            else {
              close();
              api.focus(line.id, 'text');
            }
          } else if (e.key === 'Tab' && !e.shiftKey && open && text?.trim() && items[hi]) {
            choose(items[hi], false); // and let Tab move on
          } else if (e.key === 'Escape' && open) {
            e.stopPropagation();
            close();
          } else api.key(e, line.id);
        }}
      />
      {open && items.length > 0 && (
        <ul role="listbox" className="absolute top-full left-0 z-30 mt-0.5 max-h-60 w-56 max-w-[80vw] overflow-auto rounded-lg border border-line-strong bg-paper p-1 shadow-pop" onMouseDown={(e) => e.preventDefault()}>
          {items.map((it, i) => (
            <li key={it.type === 'entity' ? it.id : it.type} role="option" aria-selected={i === hi}>
              <button type="button" tabIndex={-1} onClick={() => choose(it, true)} onPointerEnter={() => setHi(i)} className={cx('flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-sm coarse:py-2', i === hi && armed ? 'bg-paper-3' : 'hover:bg-paper-3')}>
                {it.type === 'entity' ? (
                  <>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: entities[it.id]?.color ?? '#c2ad8e' }} />
                    <span className="truncate">{it.name}</span>
                  </>
                ) : it.type === 'create' ? (
                  <>
                    <Icon name="plus" size="0.9rem" className="shrink-0 text-ink-3" />
                    <span className="truncate">Create character "{it.name}"</span>
                  </>
                ) : it.type === 'label' ? (
                  <span className="truncate pl-6 text-ink-2">Just the name "{it.name}"</span>
                ) : (
                  <span className="pl-6 text-ink-2">No speaker</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LineBlock({ block, api }: { block: DialogLine; api: Api }) {
  const edit = (fn: (b: DialogLine) => void) => api.patch<DialogLine>(block.id, fn);
  return (
    <div className="md:flex md:items-start md:gap-2">
      <div className="flex min-w-0 items-center gap-1 md:w-44 md:shrink-0 md:flex-col md:items-stretch md:gap-0">
        <div className="min-w-0 flex-1">
          <SpeakerPicker line={block} api={api} />
        </div>
        {block.speakerId && block.speakerLabel && (
          <span className="shrink-0 truncate px-1.5 text-xs text-ink-3" title="Name shown to the player instead of the character's name">
            shown as "{block.speakerLabel}"
          </span>
        )}
        <input
          aria-label="Delivery"
          value={block.direction ?? ''}
          placeholder="(delivery)"
          onChange={(e) =>
            edit((b) => {
              if (e.target.value) b.direction = e.target.value;
              else delete b.direction;
            })
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              api.focus(block.id, 'text');
            } else api.key(e, block.id);
          }}
          className={cx(
            'h-6 w-28 min-w-0 shrink-0 rounded-sm border border-transparent bg-transparent px-1.5 text-xs text-ink-2 italic placeholder:text-ink-3/70 hover:border-line focus:border-line-strong focus:bg-paper focus:outline-none md:w-full coarse:h-9 coarse:text-sm',
            !block.direction && 'md:opacity-0 md:group-focus-within/block:opacity-100 md:group-hover/block:opacity-100',
          )}
        />
      </div>
      <AutoTextarea data-field="text" aria-label="Line" className="min-w-0 flex-1" value={block.text} placeholder="What they say" onChange={(e) => edit((b) => void (b.text = e.target.value))} onKeyDown={(e) => api.key(e, block.id)} />
    </div>
  );
}

/* ------------------------------ narration, direction -------------- */

function TextBlock({ block, api }: { block: NarrationBlock | DirectionBlock; api: Api }) {
  const direction = block.type === 'direction';
  return (
    <div className={cx('flex items-start gap-2', direction && 'rounded-sm bg-paper-3/70')}>
      <span className={cx(tag, direction && 'pl-1.5')}>{direction ? 'Direction' : 'Narration'}</span>
      <AutoTextarea
        data-field="text"
        aria-label={BLOCK_LABEL[block.type]}
        className={cx('min-w-0 flex-1', direction ? 'font-mono text-[0.8125rem] text-ink-2' : 'italic')}
        value={block.text}
        placeholder={direction ? 'Note for whoever builds the scene; players never see it' : 'What the player is told'}
        onChange={(e) => api.patch<NarrationBlock | DirectionBlock>(block.id, (b) => void (b.text = e.target.value))}
        onKeyDown={(e) => api.key(e, block.id)}
      />
    </div>
  );
}

/* ------------------------------ choice ---------------------------- */

const small = 'h-7 min-w-0 rounded-sm border border-line bg-paper px-1.5 text-[0.8125rem] text-ink focus:border-accent focus:outline-none coarse:h-9 coarse:text-base';

function OptionRow({ block, option, api, index }: { block: ChoiceBlock; option: ChoiceOption; api: Api; index: number }) {
  const g = useStory();
  const edge = option.edgeId ? g?.edges.find((e) => e.id === option.edgeId) : undefined;
  const targets = useMemo(() => (g ? g.nodes.filter((n) => n.id !== api.nodeId).sort((a, b) => a.row - b.row) : []), [g, api.nodeId]);
  const edit = (fn: (o: ChoiceOption) => void) =>
    api.patch<ChoiceBlock>(block.id, (b) => {
      const o = b.options.find((x) => x.id === option.id);
      if (o) fn(o);
    });
  const focusOption = (id: Id) => setTimeout(() => document.querySelector<HTMLInputElement>(`[data-option="${id}"]`)?.focus(), 20);

  const setTarget = async (value: string) => {
    if (value === '+') {
      const title = await prompt({ title: 'New scene for this option', initial: option.text, placeholder: 'Title', confirmLabel: 'Create' });
      if (title == null) return;
      updateStory((d) => void setOptionTarget(d, api.nodeId, block.id, option.id, { title: title.trim() }));
      toast('Scene added below this one on the map.');
    } else updateStory((d) => void setOptionTarget(d, api.nodeId, block.id, option.id, value));
  };

  return (
    <li className="flex flex-wrap items-center gap-1">
      <span className="w-4 shrink-0 text-right text-xs text-ink-3 tabular-nums">{index + 1}</span>
      <input
        data-option={option.id}
        aria-label={`Option ${index + 1}`}
        value={option.text}
        placeholder="What the player can choose"
        onChange={(e) => edit((o) => void (o.text = e.target.value))}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter' && !(e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            const o = makeOption();
            api.patch<ChoiceBlock>(block.id, (b) => void b.options.splice(index + 1, 0, o));
            focusOption(o.id);
          } else if (e.key === 'Backspace' && option.text === '' && !option.edgeId && block.options.length > 1) {
            e.preventDefault();
            updateStory((d) => removeOption(d, api.nodeId, block.id, option.id));
            focusOption(block.options[index - 1]?.id ?? block.options[index + 1].id);
          } else if (e.key !== 'Tab' && e.key !== 'Backspace') api.key(e, block.id);
        }}
        className={cx(small, 'h-8 flex-[1_1_12rem]')}
      />
      <div className="flex min-w-0 flex-[1_1_auto] items-center gap-1 pl-5 md:flex-none md:pl-0">
        <Icon name="arrowRight" size="0.9rem" className="shrink-0 text-ink-3" />
        <select aria-label="Leads to" value={edge?.to ?? ''} onChange={(e) => void setTarget(e.target.value)} className={cx(small, 'w-36 flex-1 md:flex-none', !edge && 'text-ink-3')}>
          <option value="">Stays in this scene</option>
          <option value="+">New scene…</option>
          {targets.map((n) => (
            <option key={n.id} value={n.id}>
              {nodeTitle(n)}
            </option>
          ))}
        </select>
        {edge && <IconButton icon="dialog" size="sm" label="Open the target's script" onClick={() => openTab('node', edge.to)} />}
        <ConditionButton value={option.condition} onChange={(c) => edit((o) => void (o.condition = c))} />
        <EffectsButton value={option.effects} onChange={(v) => edit((o) => void (o.effects = v))} />
        <IconButton icon="close" size="sm" label="Remove option" disabled={block.options.length <= 1} onClick={() => updateStory((d) => removeOption(d, api.nodeId, block.id, option.id))} />
      </div>
    </li>
  );
}

function ChoiceBlockView({ block, api }: { block: ChoiceBlock; api: Api }) {
  return (
    <div className="rounded-md border border-line bg-paper-2 px-2 py-1.5">
      <div className="flex items-start gap-2">
        <span className={tag}>Choice</span>
        <AutoTextarea
          data-field="text"
          aria-label="Prompt"
          className="min-w-0 flex-1 font-medium"
          value={block.prompt}
          placeholder="Prompt (optional)"
          onChange={(e) => api.patch<ChoiceBlock>(block.id, (b) => void (b.prompt = e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !(e.ctrlKey || e.metaKey) && block.options[0]) {
              e.preventDefault();
              document.querySelector<HTMLInputElement>(`[data-option="${block.options[0].id}"]`)?.focus();
            } else api.key(e, block.id);
          }}
        />
      </div>
      <ul className="mt-1 space-y-1">
        {block.options.map((o, i) => (
          <OptionRow key={o.id} block={block} option={o} api={api} index={i} />
        ))}
      </ul>
      <Button
        size="sm"
        variant="ghost"
        icon="plus"
        className="mt-1 ml-4"
        onClick={() => {
          const o = makeOption();
          api.patch<ChoiceBlock>(block.id, (b) => void b.options.push(o));
          setTimeout(() => document.querySelector<HTMLInputElement>(`[data-option="${o.id}"]`)?.focus(), 20);
        }}
      >
        Option
      </Button>
    </div>
  );
}

/* ------------------------------ page ------------------------------ */

function PageBlockView({ block, api }: { block: PageBlock; api: Api }) {
  const order = useProject((s) => s.manifest?.pageOrder ?? EMPTY);
  const pages = useProject((s) => s.pages);
  const entities = useProject((s) => s.entities);
  const page = pages[block.pageId];
  const excerpt = useMemo(() => (page ? docText(page.content, entities).trim().slice(0, 320) : ''), [page, entities]);
  return (
    <div className="rounded-md border border-line bg-paper-2 px-2 py-1.5">
      <div className="flex items-center gap-2">
        <span className={cx(tag, 'mt-0')}>Page</span>
        <select aria-label="Page" value={page ? block.pageId : ''} onChange={(e) => api.patch<PageBlock>(block.id, (b) => void (b.pageId = e.target.value))} className={cx(small, 'flex-1')}>
          <option value="">{block.pageId && !page ? 'Missing page' : 'Choose a page…'}</option>
          {order.map((id) => (
            <option key={id} value={id}>
              {pages[id]?.title || 'Untitled'}
            </option>
          ))}
        </select>
        {page && (
          <Button size="sm" variant="ghost" icon="pages" onClick={() => openTab('page', page.id)}>
            Open page
          </Button>
        )}
      </div>
      {page ? (
        <p className="mt-1 line-clamp-3 pl-18 text-[0.8125rem] text-ink-2">{excerpt || 'This page is empty.'}</p>
      ) : (
        <p className="mt-1 pl-18 text-[0.8125rem] text-ink-3">{order.length ? 'A page holds a longer passage of prose, shown here in the script.' : 'The project has no pages yet. Add one in the Pages tool.'}</p>
      )}
    </div>
  );
}

const EMPTY: Id[] = [];

/* ------------------------------ row ------------------------------- */

const BlockRow = memo(function BlockRow({
  block,
  index,
  count,
  active,
  touch,
  api,
  onActive,
  onGrip,
  dragging,
}: {
  block: ScriptBlock;
  index: number;
  count: number;
  active: boolean;
  touch: boolean;
  api: Api;
  onActive(id: Id): void;
  onGrip(e: ReactPointerEvent<HTMLButtonElement>, id: Id): void;
  dragging: boolean;
}) {
  const conditional = block.type === 'line' || block.type === 'narration';
  const hasCondition = conditional && !!block.condition;
  const convertible = block.type === 'line' || block.type === 'narration' || block.type === 'direction';

  const items: MenuItem[] = [
    {
      label: (
        <>
          Copy id <span className="ml-1 font-mono text-xs text-ink-3">{block.id}</span>
        </>
      ),
      icon: 'copy',
      onSelect: () => {
        void navigator.clipboard?.writeText(block.id).then(
          () => toast('Id copied.'),
          () => toast(block.id),
        );
      },
    },
  ];
  if (block.type === 'line') {
    items.push({
      label: block.speakerLabel && block.speakerId ? 'Change the shown name…' : 'Show another name…',
      icon: 'edit',
      separated: true,
      onSelect: async () => {
        const text = await prompt({ title: 'Name shown to the player', message: 'Shown instead of the character\'s own name, for example "???" or "Guard". Leave empty to use the character\'s name.', initial: block.speakerLabel ?? '' });
        if (text == null) return;
        api.patch<DialogLine>(block.id, (b) => {
          if (text.trim()) b.speakerLabel = text.trim();
          else delete b.speakerLabel;
        });
      },
    });
  }
  if (convertible) {
    (['line', 'narration', 'direction'] as const).filter((t) => t !== block.type).forEach((t, i) => items.push({ label: `Change to ${BLOCK_LABEL[t].toLowerCase()}`, separated: i === 0 && block.type !== 'line', onSelect: () => api.convert(block.id, t) }));
  }
  items.push(
    { label: 'Move up', icon: 'arrowUp', separated: true, disabled: index === 0, onSelect: () => api.move(block.id, -1) },
    { label: 'Move down', icon: 'arrowDown', disabled: index === count - 1, onSelect: () => api.move(block.id, 1) },
    { label: 'Delete', icon: 'trash', danger: true, separated: true, onSelect: () => api.remove(block.id, true) },
  );

  const condition = conditional && <ConditionButton value={block.condition} onChange={(c) => api.patch<DialogLine | NarrationBlock>(block.id, (b) => void (b.condition = c))} />;

  return (
    <div
      data-block={block.id}
      onFocusCapture={() => onActive(block.id)}
      onPointerDownCapture={() => onActive(block.id)}
      className={cx('group/block relative flex items-start gap-0.5 rounded-md border py-0.5 pr-0.5', active ? 'border-line bg-paper/70' : 'border-transparent', dragging && 'opacity-40')}
    >
      {!touch ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Drag to reorder"
          title="Drag to reorder (Alt+Up / Alt+Down)"
          onPointerDown={(e) => onGrip(e, block.id)}
          className="mt-1 flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-ink-3 opacity-0 group-hover/block:opacity-100 hover:bg-paper-3 hover:text-ink active:cursor-grabbing"
        >
          <Icon name="drag" size="0.9rem" />
        </button>
      ) : (
        <span className="w-1 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        {block.type === 'line' ? <LineBlock block={block} api={api} /> : block.type === 'choice' ? <ChoiceBlockView block={block} api={api} /> : block.type === 'page' ? <PageBlockView block={block} api={api} /> : <TextBlock block={block} api={api} />}
        {touch && active && (
          <div className="mt-1 flex items-center gap-1 pl-1">
            <IconButton icon="arrowUp" label="Move up" disabled={index === 0} onClick={() => api.move(block.id, -1)} />
            <IconButton icon="arrowDown" label="Move down" disabled={index === count - 1} onClick={() => api.move(block.id, 1)} />
            {condition}
            <span className="flex-1" />
            <IconButton icon="trash" label="Delete" onClick={() => api.remove(block.id, true)} />
          </div>
        )}
      </div>
      <div className="mt-0.5 flex shrink-0 items-center gap-0.5">
        {!touch && condition && <span className={cx(!hasCondition && 'opacity-0 group-focus-within/block:opacity-100 group-hover/block:opacity-100')}>{condition}</span>}
        {touch && hasCondition && !active && <Icon name="branch" size="0.9rem" className="text-ochre" />}
        <Menu items={items} align="end">
          {(p) => <IconButton {...p} icon="more" size="sm" label="Block menu" tabIndex={-1} className={cx(!touch && !active && 'opacity-0 group-hover/block:opacity-100 aria-expanded:opacity-100')} />}
        </Menu>
      </div>
    </div>
  );
});

/* ------------------------------ editor ---------------------------- */

export default function ScriptEditor({ node }: { node: StoryNode }) {
  const touch = useIsTouch();
  const rootRef = useRef<HTMLDivElement>(null);
  const pending = useRef<{ id: Id; field: Field } | null>(null);
  const [, bump] = useState(0);
  const [activeId, setActiveId] = useState<Id | null>(null);
  const [dragState, setDragState] = useState<{ id: Id; over: number } | null>(null);
  const dragRef = useRef<{ id: Id; over: number } | null>(null);

  const api = useMemo(
    () =>
      makeApi(node.id, (id, field) => {
        pending.current = { id, field };
        bump((n) => n + 1);
      }),
    [node.id],
  );

  // Put the caret where the last action asked for it, once the block exists.
  useEffect(() => {
    const p = pending.current;
    if (!p) return;
    const row = rootRef.current?.querySelector(`[data-block="${p.id}"]`);
    if (!row) return;
    pending.current = null;
    const el = row.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-field="${p.field}"]`) ?? row.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-field], select, input');
    if (!el) return;
    el.focus();
    if ('setSelectionRange' in el && el.dataset.field === 'text') el.setSelectionRange(el.value.length, el.value.length);
    el.scrollIntoView({ block: 'nearest' });
  });

  const overIndex = (clientY: number) => {
    const rows = [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-block]') ?? [])];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return i;
    }
    return rows.length;
  };

  const onGrip = useMemo(
    () => (e: ReactPointerEvent<HTMLButtonElement>, id: Id) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const el = e.currentTarget;
      el.setPointerCapture(e.pointerId);
      const set = (s: { id: Id; over: number } | null) => {
        dragRef.current = s;
        setDragState(s);
      };
      set({ id, over: overIndex(e.clientY) });
      const move = (ev: PointerEvent) => set({ id, over: overIndex(ev.clientY) });
      const end = (ev: PointerEvent) => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
        const s = dragRef.current;
        set(null);
        if (!s || ev.type === 'pointercancel') return;
        updateStory((g) => {
          const n = g.nodes.find((x) => x.id === node.id);
          if (n) moveBlock(n.script, n.script.findIndex((b) => b.id === s.id), s.over);
        });
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    },
    [node.id],
  );

  const add = (type: BlockType) => {
    const last = node.script[node.script.length - 1];
    const speaker = type === 'line' && last?.type === 'line' ? nextSpeaker(node.script, node.script.length - 1) : undefined;
    api.insertAfter(null, makeBlock(type, speaker), type === 'line' && !speaker?.speakerId && !speaker?.speakerLabel ? 'speaker' : 'text');
  };

  const marker = <div className="pointer-events-none -my-px h-0.5 rounded-full bg-accent" />;

  return (
    <div ref={rootRef}>
      {node.script.length === 0 && (
        <div className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-ink-3">
          <p className="font-medium text-ink-2">Nothing written here yet.</p>
          <p className="mt-1">Start with a line of dialogue or some narration. A choice sends the player on to other nodes.</p>
          {!touch && <p className="mt-2 text-[0.8125rem]">Enter starts the other speaker's reply. Ctrl+Enter adds another block of the same kind. Tab on an empty block changes its kind. Backspace on an empty block removes it. Alt+Up and Alt+Down move a block.</p>}
        </div>
      )}
      <div className="space-y-0.5">
        {node.script.map((b, i) => (
          <div key={b.id}>
            {dragState?.over === i && marker}
            <BlockRow block={b} index={i} count={node.script.length} active={activeId === b.id} touch={touch} api={api} onActive={setActiveId} onGrip={onGrip} dragging={dragState?.id === b.id} />
          </div>
        ))}
        {dragState?.over === node.script.length && marker}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        <span className="mr-1 text-[0.8125rem] text-ink-3">Add</span>
        {(['line', 'narration', 'direction', 'choice', 'page'] as const).map((t) => (
          <Button key={t} size="sm" onClick={() => add(t)}>
            {BLOCK_LABEL[t]}
          </Button>
        ))}
      </div>
    </div>
  );
}
