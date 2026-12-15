import type { Editor } from '@tiptap/core';
import { useState, type ReactNode } from 'react';
import { FONTS, FONT_SIZES_PT, fontCss } from '@/core/fonts';
import { useProject } from '@/core/store';
import { Icon, TextInput, cx, type IconName } from '@/ui';
import type { EntityItem } from '../bridge';
import { buildEntityItems } from '../entityItems';
import { NumberInput } from '../LayoutForm';
import { HIGHLIGHT_COLORS, LETTER_SPACINGS, LINE_HEIGHTS, TEXT_COLORS } from '../styles';
import { setBlockStyle } from './actions';
import { PanelItem, PanelLabel } from './parts';
import type { BlockStyle, ToolbarState } from './state';

/** The contents of the toolbar's drop-down panels. Each works the same on desktop and phone. */

export const BLOCK_STYLES: { value: BlockStyle; label: string; className: string }[] = [
  { value: 'body', label: 'Body', className: '' },
  { value: 'h1', label: 'Heading 1', className: 'text-xl font-medium' },
  { value: 'h2', label: 'Heading 2', className: 'text-lg font-semibold' },
  { value: 'h3', label: 'Heading 3', className: 'text-base font-semibold' },
  { value: 'h4', label: 'Heading 4', className: 'font-semibold italic' },
  { value: 'quote', label: 'Quote', className: 'border-l-2 border-line-strong pl-2 italic text-ink-2' },
];

export function StyleList({ editor, state, close }: { editor: Editor; state: ToolbarState; close(): void }) {
  return (
    <div role="listbox" aria-label="Paragraph style" className="min-w-44 p-1">
      {BLOCK_STYLES.map((s) => (
        <PanelItem
          key={s.value}
          selected={state.block === s.value}
          onClick={() => {
            setBlockStyle(editor, s.value);
            close();
          }}
        >
          <span className={s.className}>{s.label}</span>
        </PanelItem>
      ))}
    </div>
  );
}

export function FontList({ editor, state, close, pageFont }: { editor: Editor; state: ToolbarState; close(): void; pageFont: string }) {
  const pick = (id: string | null) => {
    editor.chain().focus().setTextStyle({ fontFamily: id }).run();
    close();
  };
  const pageLabel = FONTS.find((f) => f.id === pageFont)?.label ?? 'Page font';
  return (
    <div role="listbox" aria-label="Font" className="min-w-52 p-1">
      <PanelItem selected={!state.fontFamily} onClick={() => pick(null)} style={{ fontFamily: fontCss(pageFont) }}>
        <span className="flex-1">{pageLabel}</span>
        <span className="font-sans text-xs text-ink-3">page font</span>
      </PanelItem>
      <div className="my-1 border-t border-line" />
      {FONTS.map((f) => (
        <PanelItem key={f.id} selected={state.fontFamily === f.id} onClick={() => pick(f.id)} style={{ fontFamily: f.css }} className="text-[0.9375rem]">
          {f.label}
        </PanelItem>
      ))}
    </div>
  );
}

export function SizePanel({ editor, state, close, pageSize }: { editor: Editor; state: ToolbarState; close(): void; pageSize: number }) {
  const [text, setText] = useState(String(state.fontSizePt ?? pageSize));
  const apply = (size: number | null, done = true) => {
    editor.chain().setTextStyle({ fontSizePt: size }).run();
    if (done) {
      editor.commands.focus();
      close();
    }
  };
  const submit = () => {
    const n = parseFloat(text.replace(',', '.'));
    if (isFinite(n) && n >= 4 && n <= 400) apply(Math.round(n * 100) / 100);
  };
  return (
    <div className="w-36 p-1">
      <form
        className="flex items-center gap-1 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextInput aria-label="Font size in points" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} className="h-8 px-2" />
        <span className="text-xs text-ink-3">pt</span>
      </form>
      <div role="listbox" aria-label="Font size" className="max-h-64 overflow-y-auto">
        <PanelItem selected={state.fontSizePt == null} onClick={() => apply(null)}>
          <span className="flex-1">{pageSize}</span>
          <span className="font-sans text-xs text-ink-3">page size</span>
        </PanelItem>
        {FONT_SIZES_PT.map((s) => (
          <PanelItem key={s} selected={state.fontSizePt === s} onClick={() => apply(s)}>
            {s}
          </PanelItem>
        ))}
      </div>
    </div>
  );
}

export function Swatches({
  colors,
  value,
  onPick,
  noneLabel,
  customLabel,
}: {
  colors: { label: string; value: string }[];
  value: string | null;
  onPick(color: string | null): void;
  noneLabel: string;
  customLabel: string;
}) {
  return (
    <div>
      <div className="grid grid-cols-6 gap-1.5">
        {colors.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.label}
            title={c.label}
            aria-pressed={value?.toLowerCase() === c.value}
            onClick={() => onPick(c.value)}
            style={{ backgroundColor: c.value }}
            className={cx(
              'size-6.5 rounded-md border border-ink/20 coarse:size-9',
              value?.toLowerCase() === c.value && 'ring-2 ring-accent ring-offset-1 ring-offset-paper',
            )}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 text-sm">
        <button type="button" onClick={() => onPick(null)} className="rounded-md border border-line-strong px-2 py-1 text-[0.8125rem] text-ink-2 hover:bg-paper-3 coarse:py-2">
          {noneLabel}
        </button>
        <label className="ml-auto inline-flex items-center gap-1.5 text-[0.8125rem] text-ink-2">
          {customLabel}
          <input
            type="color"
            aria-label={customLabel}
            value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? (value as string) : '#2a2019'}
            onChange={(e) => onPick(e.target.value)}
            className="h-7 w-9 cursor-pointer rounded-md border border-line-strong bg-paper p-0.5 coarse:h-9 coarse:w-11"
          />
        </label>
      </div>
    </div>
  );
}

export function TextColorPanel({ editor, state, close }: { editor: Editor; state: ToolbarState; close?(): void }) {
  return (
    <Swatches
      colors={TEXT_COLORS}
      value={state.color}
      noneLabel="Page colour"
      customLabel="Other"
      onPick={(color) => {
        editor.chain().focus().setTextStyle({ color }).run();
        // The colour well keeps its own dialog open; only close for a swatch.
        if (color === null || TEXT_COLORS.some((c) => c.value === color)) close?.();
      }}
    />
  );
}

export function HighlightPanel({ editor, state, close }: { editor: Editor; state: ToolbarState; close?(): void }) {
  return (
    <Swatches
      colors={HIGHLIGHT_COLORS}
      value={state.highlightColor}
      noneLabel="No highlight"
      customLabel="Other"
      onPick={(color) => {
        if (color === null) editor.chain().focus().unsetHighlight().run();
        else editor.chain().focus().setHighlight({ color }).run();
        if (color === null || HIGHLIGHT_COLORS.some((c) => c.value === color)) close?.();
      }}
    />
  );
}

/** Line height and the space around paragraphs. */
export function SpacingPanel({ editor, state, pageLineHeight, pageSpaceAfter }: { editor: Editor; state: ToolbarState; pageLineHeight: number; pageSpaceAfter: number }) {
  return (
    <div className="flex w-60 max-w-full flex-col gap-3">
      <div>
        <PanelLabel>Line height</PanelLabel>
        <div className="flex flex-wrap gap-1">
          <Chip selected={state.lineHeight == null} onClick={() => editor.chain().focus().setLineHeight(null).run()} title={`Follow the page layout (${pageLineHeight})`}>
            Page
          </Chip>
          {LINE_HEIGHTS.map((v) => (
            <Chip key={v} selected={state.lineHeight === v} onClick={() => editor.chain().focus().setLineHeight(v).run()}>
              {v}
            </Chip>
          ))}
        </div>
      </div>
      <div>
        <PanelLabel>Paragraph spacing</PanelLabel>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[0.8125rem] text-ink-2">
            <span className="mb-1 block">Before</span>
            <NumberInput value={state.spaceBeforePt ?? 0} min={0} max={200} step={1} unit="pt" label="Space before the paragraph in points" onChange={(n) => editor.chain().setParagraphSpacing({ beforePt: n }).run()} />
          </label>
          <label className="block text-[0.8125rem] text-ink-2">
            <span className="mb-1 block">After</span>
            <NumberInput
              value={state.spaceAfterPt ?? pageSpaceAfter}
              min={0}
              max={200}
              step={1}
              unit="pt"
              label="Space after the paragraph in points"
              onChange={(n) => editor.chain().setParagraphSpacing({ afterPt: n }).run()}
            />
          </label>
        </div>
        {(state.spaceBeforePt != null || state.spaceAfterPt != null) && (
          <button type="button" className="mt-2 text-[0.8125rem] text-accent-strong underline-offset-2 hover:underline" onClick={() => editor.chain().focus().setParagraphSpacing({ beforePt: null, afterPt: null }).run()}>
            Follow the page layout
          </button>
        )}
      </div>
    </div>
  );
}

export function LetterSpacingChips({ editor, state, close }: { editor: Editor; state: ToolbarState; close?(): void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {LETTER_SPACINGS.map((o) => (
        <Chip
          key={o.label}
          selected={state.letterSpacingEm === o.value}
          onClick={() => {
            editor.chain().focus().setTextStyle({ letterSpacingEm: o.value }).run();
            close?.();
          }}
        >
          <span style={{ letterSpacing: o.value ? `${o.value}em` : undefined }}>{o.label}</span>
        </Chip>
      ))}
    </div>
  );
}

export function Chip({ selected, onClick, children, title, icon }: { selected?: boolean; onClick(): void; children?: ReactNode; title?: string; icon?: IconName }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={!!selected}
      onClick={onClick}
      className={cx(
        'inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[0.8125rem] coarse:h-9 coarse:px-3',
        selected ? 'border-accent/30 bg-accent-soft text-accent-strong' : 'border-line-strong text-ink-2 hover:bg-paper-3',
      )}
    >
      {icon && <Icon name={icon} size="1rem" />}
      {children}
    </button>
  );
}

/** Entities matching some text, with offers to create one. Used for "Make entity from selection". */
export function EntityPickPanel({ text, onPick }: { text: string; onPick(item: EntityItem): void }) {
  const entities = useProject((s) => s.entities);
  const items = buildEntityItems(text, entities, { limit: 6, createKinds: ['character', 'location', 'item', 'group', 'event', 'term'] });
  const existing = items.filter((i) => i.type === 'entity');
  const create = items.filter((i) => i.type === 'create');
  return (
    <div className="w-72 max-w-full p-1">
      <div className="px-2 pt-1 pb-1.5 text-[0.8125rem] text-ink-2">
        Make “<span className="font-medium text-ink">{text}</span>” a reference to
      </div>
      {existing.length > 0 && (
        <div role="listbox" aria-label="Existing entities">
          {existing.map((item) => (
            <EntityRow key={item.key} item={item} onClick={() => onPick(item)} />
          ))}
          <div className="my-1 border-t border-line" />
        </div>
      )}
      {create.map((item) => (
        <EntityRow key={item.key} item={item} onClick={() => onPick(item)} />
      ))}
      {create.length === 0 && existing.length === 0 && <div className="px-2 py-2 text-sm text-ink-3">Nothing to link.</div>}
    </div>
  );
}

const KIND_ICONS: Record<string, IconName> = { character: 'character', location: 'location', event: 'event', item: 'item', group: 'group', term: 'term' };

export function EntityRow({ item, selected, onClick }: { item: EntityItem; selected?: boolean; onClick(): void }) {
  return (
    <PanelItem selected={selected} onClick={onClick}>
      <span className="contents">
        {item.type === 'create' ? (
          <Icon name="plus" size="1rem" className="shrink-0 text-ink-3" />
        ) : (
          <Icon name={KIND_ICONS[item.kind] ?? 'entities'} size="1rem" className="shrink-0" style={{ color: item.color ?? undefined }} />
        )}
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.type === 'entity' && <span className="max-w-[45%] shrink-0 truncate text-xs text-ink-3">{item.detail}</span>}
      </span>
    </PanelItem>
  );
}
