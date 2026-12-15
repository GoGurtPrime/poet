import type { Editor } from '@tiptap/core';
import { useState, type ReactNode } from 'react';
import { FONTS } from '@/core/fonts';
import type { PageLayout } from '@/core/types';
import { Icon, MenuList, cx, type IconName, type MenuItem } from '@/ui';
import type { EditorBridge } from '../bridge';
import type { TextAlign } from '../extensions/paragraphFormat';
import { addMediaFromPicker, addRecording, changeIndent, editLink, insertFootnote, linkSelectionToEntity, startEntitySuggestion } from './actions';
import { EdIcon, HighlightIcon, TextColorIcon, type EdIconName } from './icons';
import { BLOCK_STYLES, Chip, EntityPickPanel, FontList, HighlightPanel, LetterSpacingChips, SizePanel, SpacingPanel, StyleList, TextColorPanel } from './panels';
import { ALT, Drop, Group, MOD, PanelLabel, SHIFT, Sep, TB, ToolbarContext, keepFocus } from './parts';
import { useToolbarState, type ToolbarState } from './state';

interface Props {
  editor: Editor;
  bridge: EditorBridge;
  pageId: string;
  /** The page's resolved layout: what "follow the page" means for font, size and spacing. */
  layout: PageLayout;
  /** Whether the project type has entities. */
  entities: boolean;
  mobile: boolean;
  /** Height of the on-screen keyboard, when the toolbar is pinned above it. */
  keyboardInset?: number;
}

interface Ctx extends Props {
  state: ToolbarState;
}

const ALIGNS: { value: TextAlign; label: string; icon: EdIconName; key: string }[] = [
  { value: 'left', label: 'Align left', icon: 'alignLeft', key: 'L' },
  { value: 'center', label: 'Centre', icon: 'alignCenter', key: 'E' },
  { value: 'right', label: 'Align right', icon: 'alignRight', key: 'R' },
  { value: 'justify', label: 'Justify', icon: 'alignJustify', key: 'J' },
];

/**
 * The formatting toolbar. Desktop: every control in a row that wraps to two.
 * Phone: one row that scrolls sideways, with the less used controls gathered
 * into three panels (text, paragraph, insert).
 */
export function Toolbar(props: Props) {
  const state = useToolbarState(props.editor);
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const ctx: Ctx = { ...props, state };
  return (
    <ToolbarContext.Provider value={{ mobile: props.mobile, bar, shift: props.keyboardInset ?? 0 }}>
      <div
        ref={setBar}
        role="toolbar"
        aria-label="Formatting"
        onMouseDown={keepFocus}
        className={cx(
          'flex items-center gap-y-0.5 bg-paper-2 px-1.5',
          props.mobile ? 'h-12 overflow-x-auto overscroll-x-contain border-t border-line [scrollbar-width:none]' : 'min-h-10 flex-wrap border-b border-line py-1',
        )}
      >
        {props.mobile ? <MobileRow {...ctx} /> : <DesktopRows {...ctx} />}
      </div>
    </ToolbarContext.Provider>
  );
}

/* ------------------------------ shared groups --------------------- */

function History({ editor, state }: Ctx) {
  return (
    <Group>
      <TB label={`Undo (${MOD}Z)`} icon="undo" disabled={!state.canUndo} onClick={() => editor.chain().focus().undo().run()} />
      <TB label={`Redo (${MOD}${SHIFT}Z)`} icon="redo" disabled={!state.canRedo} onClick={() => editor.chain().focus().redo().run()} />
    </Group>
  );
}

function StyleDrop({ editor, state, mobile }: Ctx) {
  const current = BLOCK_STYLES.find((s) => s.value === state.block)?.label ?? 'Body';
  return (
    <Drop label="Paragraph style" button={<span className={cx('truncate text-left text-sm', mobile ? 'max-w-20' : 'w-20')}>{current}</span>}>
      {(close) => <StyleList editor={editor} state={state} close={close} />}
    </Drop>
  );
}

const letter = 'font-serif text-[1.0625rem] leading-none';

function BasicMarks({ editor, state }: Ctx) {
  return (
    <Group>
      <TB label={`Bold (${MOD}B)`} active={state.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
        <span className={cx(letter, 'font-bold')}>B</span>
      </TB>
      <TB label={`Italic (${MOD}I)`} active={state.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <span className={cx(letter, 'italic')}>I</span>
      </TB>
      <TB label={`Underline (${MOD}U)`} active={state.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <span className={cx(letter, 'underline underline-offset-2')}>U</span>
      </TB>
    </Group>
  );
}

function MoreMarks({ editor, state }: Ctx) {
  return (
    <Group>
      <TB label={`Strikethrough (${MOD}${SHIFT}S)`} active={state.strike} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <span className={cx(letter, 'line-through')}>S</span>
      </TB>
      <TB label={`Superscript (${MOD}.)`} active={state.superscript} onClick={() => editor.chain().focus().unsetSubscript().toggleSuperscript().run()}>
        <span className={letter}>
          x<sup className="text-[0.6em]">2</sup>
        </span>
      </TB>
      <TB label={`Subscript (${MOD},)`} active={state.subscript} onClick={() => editor.chain().focus().unsetSuperscript().toggleSubscript().run()}>
        <span className={letter}>
          x<sub className="text-[0.6em]">2</sub>
        </span>
      </TB>
      <TB label={`Small caps (${MOD}${SHIFT}K)`} active={state.smallCaps} onClick={() => editor.chain().focus().toggleSmallCaps().run()}>
        <span className={cx(letter, 'text-[0.9375rem] [font-variant-caps:small-caps]')}>Aa</span>
      </TB>
    </Group>
  );
}

function AlignButtons({ editor, state }: Ctx) {
  return (
    <Group>
      {ALIGNS.map((a) => (
        <TB
          key={a.value}
          label={`${a.label} (${MOD}${SHIFT}${a.key})`}
          ed={a.icon}
          active={state.align === a.value}
          // Pressing the active one goes back to the page layout.
          onClick={() =>
            editor
              .chain()
              .focus()
              .setTextAlign(state.align === a.value ? null : a.value)
              .run()
          }
        />
      ))}
    </Group>
  );
}

function IndentButtons({ editor, state }: Ctx) {
  return (
    <Group>
      <TB label={`Decrease indent (${MOD}[)`} icon="outdent" disabled={!state.inList && state.indent <= 0} onClick={() => changeIndent(editor, -1, state.inList)} />
      <TB label={`Increase indent (${MOD}])`} icon="indent" onClick={() => changeIndent(editor, 1, state.inList)} />
      <TB
        label="First-line indent"
        ed="firstLine"
        active={state.firstLine}
        disabled={state.block !== 'body' && state.block !== 'quote'}
        onClick={() =>
          editor
            .chain()
            .focus()
            .setFirstLine(state.firstLine ? 'none' : 'indent')
            .run()
        }
      />
    </Group>
  );
}

function ListButtons({ editor, state }: Ctx) {
  return (
    <Group>
      <TB label={`Bulleted list (${MOD}${SHIFT}8)`} ed="bulletList" active={state.bulletList} onClick={() => editor.chain().focus().toggleBulletList().run()} />
      <TB label={`Numbered list (${MOD}${SHIFT}7)`} ed="orderedList" active={state.orderedList} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
    </Group>
  );
}

function columnItems({ editor, state }: Ctx): MenuItem[] {
  return [
    { label: 'Two columns', checked: state.columns === 2, onSelect: () => editor.chain().focus().setColumns(2).run() },
    { label: 'Three columns', checked: state.columns === 3, onSelect: () => editor.chain().focus().setColumns(3).run() },
    { label: 'Remove columns', checked: false, separated: true, disabled: !state.columns, onSelect: () => editor.chain().focus().unsetColumns().run() },
  ];
}

function EntityButtons(ctx: Ctx) {
  const { editor, state } = ctx;
  const sel = state.nameSelection;
  return (
    <Group>
      <TB label="Insert entity reference (@)" ed="at" onClick={() => startEntitySuggestion(editor)} />
      <Drop label={sel ? 'Make entity from selection' : 'Make entity from selection (select a name in the text first)'} button={<EdIcon name="entityAdd" />} caret={false} disabled={!sel} className="min-w-8 coarse:min-w-10">
        {(close) =>
          sel ? (
            <EntityPickPanel
              text={sel.text}
              onPick={(item) => {
                linkSelectionToEntity(editor, item, sel);
                close();
              }}
            />
          ) : null
        }
      </Drop>
    </Group>
  );
}

/* ------------------------------ desktop --------------------------- */

function DesktopRows(ctx: Ctx) {
  const { editor, state, bridge, pageId, layout, entities } = ctx;
  const fontLabel = FONTS.find((f) => f.id === (state.fontFamily ?? layout.fontFamily))?.label ?? 'Font';
  return (
    <>
      <History {...ctx} />
      <Sep />
      <Group>
        <StyleDrop {...ctx} />
        <Drop label="Font" button={<span className={cx('w-28 truncate text-left text-sm', !state.fontFamily && 'text-ink-3')}>{fontLabel}</span>}>
          {(close) => <FontList editor={editor} state={state} close={close} pageFont={layout.fontFamily} />}
        </Drop>
        <Drop label="Font size (pt)" button={<span className={cx('w-8 text-left text-sm tabular-nums', state.fontSizePt == null && 'text-ink-3')}>{state.fontSizePt ?? layout.fontSizePt}</span>}>
          {(close) => <SizePanel editor={editor} state={state} close={close} pageSize={layout.fontSizePt} />}
        </Drop>
      </Group>
      <Sep />
      <BasicMarks {...ctx} />
      <MoreMarks {...ctx} />
      <Sep />
      <Group>
        <Drop label="Text colour" button={<TextColorIcon color={state.color} />} panelClassName="p-2.5">
          {(close) => <TextColorPanel editor={editor} state={state} close={close} />}
        </Drop>
        <Drop label={`Highlight (${MOD}${SHIFT}H)`} button={<HighlightIcon color={state.highlight ? (state.highlightColor ?? '#f6e7a8') : null} />} active={state.highlight} panelClassName="p-2.5">
          {(close) => <HighlightPanel editor={editor} state={state} close={close} />}
        </Drop>
        <Drop label="Letter spacing" button={<EdIcon name="letterSpacing" />} active={state.letterSpacingEm != null} panelClassName="w-64 p-2.5">
          {(close) => (
            <>
              <PanelLabel>Letter spacing</PanelLabel>
              <LetterSpacingChips editor={editor} state={state} close={close} />
            </>
          )}
        </Drop>
      </Group>
      <Sep />
      <AlignButtons {...ctx} />
      <Group>
        <Drop label="Line height and paragraph spacing" button={<EdIcon name="lineHeight" />} active={state.lineHeight != null || state.spaceBeforePt != null || state.spaceAfterPt != null} panelClassName="p-2.5">
          {() => <SpacingPanel editor={editor} state={state} pageLineHeight={layout.lineHeight} pageSpaceAfter={layout.paragraphSpacingPt} />}
        </Drop>
      </Group>
      <IndentButtons {...ctx} />
      <Sep />
      <ListButtons {...ctx} />
      <Sep />
      <Group>
        <TB label={`Link (${MOD}K)`} icon="link" active={state.link != null} onClick={() => void editLink(editor)} />
        <TB label={`Footnote (${MOD}${ALT}F)`} icon="footnote" onClick={() => insertFootnote(editor, bridge)} />
        <TB label="Horizontal rule" ed="rule" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
        <TB label={`Page break (${MOD}Enter)`} ed="pageBreak" onClick={() => editor.chain().focus().insertPageBreak().run()} />
        <Drop label="Columns" button={<EdIcon name={state.columns === 3 ? 'columns3' : 'columns'} />} active={state.columns > 0}>
          {(close) => <MenuList items={columnItems(ctx)} onDone={close} />}
        </Drop>
      </Group>
      <Sep />
      <Group>
        <TB label="Insert image" icon="image" onClick={() => void addMediaFromPicker(editor, pageId, 'image')} />
        <TB label="Insert audio file" icon="audio" onClick={() => void addMediaFromPicker(editor, pageId, 'audio')} />
        <TB label="Record audio note" icon="mic" onClick={() => void addRecording(editor, pageId)} />
      </Group>
      {entities && (
        <>
          <Sep />
          <EntityButtons {...ctx} />
        </>
      )}
      <Sep />
      <TB label={`Clear formatting (${MOD}\\)`} ed="clear" onClick={() => editor.chain().focus().clearFormatting().run()} />
    </>
  );
}

/* ------------------------------ phone ----------------------------- */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <PanelLabel>{title}</PanelLabel>
      {children}
    </section>
  );
}

function BigAction({ icon, ed, label, onClick, disabled }: { icon?: IconName; ed?: EdIconName; label: string; onClick(): void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 items-center gap-2 rounded-md border border-line-strong bg-paper px-2.5 text-left text-sm text-ink active:bg-paper-3 disabled:opacity-40"
    >
      <span className="shrink-0 text-ink-2">{icon ? <Icon name={icon} /> : ed ? <EdIcon name={ed} /> : null}</span>
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
    </button>
  );
}

function MobileRow(ctx: Ctx) {
  const { editor, state, bridge, pageId, layout, entities } = ctx;
  const cols = columnItems(ctx);
  return (
    <>
      <History {...ctx} />
      <Sep />
      <StyleDrop {...ctx} />
      <Sep />
      <BasicMarks {...ctx} />
      <Sep />

      <Drop label="Text" button={<span className="font-serif text-[1.0625rem] leading-none">Aa</span>} panelClassName="flex flex-col gap-4 p-3 pb-4">
        {() => (
          <>
            <div className="grid grid-cols-[1fr_6.5rem] gap-2">
              <Section title="Font">
                <FontSelect {...ctx} />
              </Section>
              <Section title="Size">
                <SizeField {...ctx} />
              </Section>
            </div>
            <Section title="Style">
              <MoreMarks {...ctx} />
            </Section>
            <Section title="Text colour">
              <TextColorPanel editor={editor} state={state} />
            </Section>
            <Section title="Highlight">
              <HighlightPanel editor={editor} state={state} />
            </Section>
            <Section title="Letter spacing">
              <LetterSpacingChips editor={editor} state={state} />
            </Section>
          </>
        )}
      </Drop>

      <Drop label="Paragraph" button={<EdIcon name="paragraph" />} panelClassName="flex flex-col gap-4 p-3 pb-4">
        {() => (
          <>
            <Section title="Alignment">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <AlignButtons {...ctx} />
                <IndentButtons {...ctx} />
              </div>
            </Section>
            <Section title="Lists">
              <ListButtons {...ctx} />
            </Section>
            <SpacingPanel editor={editor} state={state} pageLineHeight={layout.lineHeight} pageSpaceAfter={layout.paragraphSpacingPt} />
          </>
        )}
      </Drop>

      <Drop label="Insert" button={<Icon name="plus" />} panelClassName="flex flex-col gap-4 p-3 pb-4">
        {(close) => {
          const run = (fn: () => void) => () => {
            close();
            fn();
          };
          return (
            <>
              <div className="grid grid-cols-2 gap-2">
                <BigAction icon="image" label="Image" onClick={run(() => void addMediaFromPicker(editor, pageId, 'image'))} />
                <BigAction icon="audio" label="Audio file" onClick={run(() => void addMediaFromPicker(editor, pageId, 'audio'))} />
                <BigAction icon="mic" label="Record audio note" onClick={run(() => void addRecording(editor, pageId))} />
                <BigAction icon="footnote" label="Footnote" onClick={run(() => insertFootnote(editor, bridge))} />
                <BigAction icon="link" label={state.link != null ? 'Edit link' : 'Link'} onClick={run(() => void editLink(editor))} />
                <BigAction ed="rule" label="Horizontal rule" onClick={run(() => editor.chain().focus().setHorizontalRule().run())} />
                <BigAction ed="pageBreak" label="Page break" onClick={run(() => editor.chain().focus().insertPageBreak().run())} />
              </div>
              <Section title="Columns">
                <div className="flex flex-wrap gap-1">
                  <Chip selected={state.columns === 2} onClick={run(cols[0].onSelect)}>
                    Two
                  </Chip>
                  <Chip selected={state.columns === 3} onClick={run(cols[1].onSelect)}>
                    Three
                  </Chip>
                  {state.columns > 0 && <Chip onClick={run(cols[2].onSelect)}>Remove columns</Chip>}
                </div>
              </Section>
            </>
          );
        }}
      </Drop>

      {entities && (
        <>
          <Sep />
          <EntityButtons {...ctx} />
        </>
      )}
      <Sep />
      <TB label="Clear formatting" ed="clear" onClick={() => editor.chain().focus().clearFormatting().run()} />
      <span className="w-1 shrink-0" />
    </>
  );
}

const selectCls =
  'h-10 w-full rounded-md border border-line-strong bg-paper px-2 text-base text-ink focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none';

function FontSelect({ editor, state, layout }: Ctx) {
  const pageLabel = FONTS.find((f) => f.id === layout.fontFamily)?.label ?? 'Page font';
  return (
    <select aria-label="Font" className={selectCls} value={state.fontFamily ?? ''} onChange={(e) => editor.chain().setTextStyle({ fontFamily: e.target.value || null }).run()}>
      <option value="">{pageLabel} (page font)</option>
      {FONTS.map((f) => (
        <option key={f.id} value={f.id}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

/** Size on a phone: a number field with steppers, which also takes any typed value. */
function SizeField({ editor, state, layout }: Ctx) {
  const current = state.fontSizePt ?? layout.fontSizePt;
  const [text, setText] = useState<string | null>(null);
  const set = (n: number | null) => editor.chain().setTextStyle({ fontSizePt: n }).run();
  const step = (d: number) => set(Math.max(4, Math.round((current + d) * 2) / 2));
  return (
    <div className="flex h-10 items-stretch overflow-hidden rounded-md border border-line-strong bg-paper">
      <button type="button" aria-label="Smaller" className="w-8 shrink-0 text-ink-2 active:bg-paper-3" onClick={() => step(-0.5)}>
        <Icon name="minus" size="0.9rem" />
      </button>
      <input
        aria-label="Font size in points"
        inputMode="decimal"
        className={cx('w-full min-w-0 border-x border-line bg-transparent text-center text-base tabular-nums focus:outline-none', state.fontSizePt == null && text == null && 'text-ink-3')}
        value={text ?? String(current)}
        onFocus={(e) => {
          setText(String(current));
          e.target.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value.replace(',', '.'));
          if (isFinite(n) && n >= 4 && n <= 400) set(Math.round(n * 100) / 100);
        }}
        onBlur={() => {
          if (text !== null && text.trim() === '') set(null);
          setText(null);
        }}
      />
      <button type="button" aria-label="Larger" className="w-8 shrink-0 text-ink-2 active:bg-paper-3" onClick={() => step(0.5)}>
        <Icon name="plus" size="0.9rem" />
      </button>
    </div>
  );
}
