import { useEffect, useState, type ReactNode } from 'react';
import { FONTS } from '@/core/fonts';
import type { PageLayout, PageSizeId } from '@/core/types';
import { PAGE_SIZES } from '@/core/units';
import { Checkbox, Select, TextInput, cx } from '@/ui';
import { clamp, round } from './docUtils';

/**
 * Form for a page layout: paper size, margins and the default typography.
 * Used for the project default (settings) and for one page's override (the
 * editor). With `base`, fields that differ from it are marked.
 */
export function LayoutForm({ value, onChange, base }: { value: PageLayout; onChange(next: PageLayout): void; base?: PageLayout }) {
  const set = (patch: Partial<PageLayout>) => onChange({ ...value, ...patch });
  const setMargin = (side: keyof PageLayout['marginMm'], n: number) => onChange({ ...value, marginMm: { ...value.marginMm, [side]: n } });
  const differs = (pick: (l: PageLayout) => unknown) => !!base && pick(base) !== pick(value);

  const setSize = (size: PageSizeId) => {
    if (size === 'custom') set({ size });
    else set({ size, widthMm: PAGE_SIZES[size].widthMm, heightMm: PAGE_SIZES[size].heightMm });
  };

  // Margins may not swallow the page.
  const maxSide = Math.max(0, Math.floor(value.widthMm / 2 - 10));
  const maxTop = Math.max(0, Math.floor(value.heightMm / 2 - 10));

  return (
    <div className="flex flex-col gap-4 text-sm">
      <Group title="Paper">
        <Row label="Size" changed={differs((l) => l.size)} wide>
          <Select value={value.size} onChange={(e) => setSize(e.target.value as PageSizeId)}>
            {(Object.keys(PAGE_SIZES) as (keyof typeof PAGE_SIZES)[]).map((id) => (
              <option key={id} value={id}>
                {PAGE_SIZES[id].label}
              </option>
            ))}
            <option value="custom">Custom size</option>
          </Select>
        </Row>
        <Row label="Width" changed={differs((l) => l.widthMm)}>
          <NumberInput value={value.widthMm} min={50} max={600} step={1} unit="mm" label="Width in millimetres" onChange={(n) => set({ widthMm: n, size: 'custom' })} />
        </Row>
        <Row label="Height" changed={differs((l) => l.heightMm)}>
          <NumberInput value={value.heightMm} min={50} max={900} step={1} unit="mm" label="Height in millimetres" onChange={(n) => set({ heightMm: n, size: 'custom' })} />
        </Row>
      </Group>

      <Group title="Margins">
        <Row label="Top" changed={differs((l) => l.marginMm.top)}>
          <NumberInput value={value.marginMm.top} min={0} max={maxTop} step={1} unit="mm" label="Top margin in millimetres" onChange={(n) => setMargin('top', n)} />
        </Row>
        <Row label="Bottom" changed={differs((l) => l.marginMm.bottom)}>
          <NumberInput value={value.marginMm.bottom} min={0} max={maxTop} step={1} unit="mm" label="Bottom margin in millimetres" onChange={(n) => setMargin('bottom', n)} />
        </Row>
        <Row label="Left" changed={differs((l) => l.marginMm.left)}>
          <NumberInput value={value.marginMm.left} min={0} max={maxSide} step={1} unit="mm" label="Left margin in millimetres" onChange={(n) => setMargin('left', n)} />
        </Row>
        <Row label="Right" changed={differs((l) => l.marginMm.right)}>
          <NumberInput value={value.marginMm.right} min={0} max={maxSide} step={1} unit="mm" label="Right margin in millimetres" onChange={(n) => setMargin('right', n)} />
        </Row>
      </Group>

      <Group title="Text">
        <Row label="Font" changed={differs((l) => l.fontFamily)} wide>
          <Select value={value.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
            {FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </Row>
        <Row label="Size" changed={differs((l) => l.fontSizePt)}>
          <NumberInput value={value.fontSizePt} min={5} max={72} step={0.5} unit="pt" label="Font size in points" onChange={(n) => set({ fontSizePt: n })} />
        </Row>
        <Row label="Leading" changed={differs((l) => l.lineHeight)}>
          <NumberInput value={value.lineHeight} min={0.9} max={3} step={0.05} unit="×" label="Line height as a multiple of the font size" onChange={(n) => set({ lineHeight: n })} />
        </Row>
        <Row label="Space after paragraphs" changed={differs((l) => l.paragraphSpacingPt)}>
          <NumberInput value={value.paragraphSpacingPt} min={0} max={48} step={1} unit="pt" label="Space after each paragraph in points" onChange={(n) => set({ paragraphSpacingPt: n })} />
        </Row>
        <Row label="First-line indent" changed={differs((l) => l.firstLineIndentEm)}>
          <NumberInput value={value.firstLineIndentEm} min={0} max={5} step={0.1} unit="em" label="First-line indent in em" onChange={(n) => set({ firstLineIndentEm: n })} />
        </Row>
        <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-2 pt-1">
          <Checkbox label={<Marked changed={differs((l) => l.justify)}>Justify</Marked>} checked={value.justify} onChange={(e) => set({ justify: e.target.checked })} />
          <Checkbox label={<Marked changed={differs((l) => l.hyphenate)}>Hyphenate</Marked>} checked={value.hyphenate} onChange={(e) => set({ hyphenate: e.target.checked })} />
        </div>
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-xs font-semibold tracking-wide text-ink-3 uppercase">{title}</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">{children}</div>
    </fieldset>
  );
}

function Marked({ changed, children }: { changed: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {children}
      {changed && <span className="size-1.5 shrink-0 rounded-full bg-accent" title="Differs from the project layout" aria-label="Differs from the project layout" />}
    </span>
  );
}

function Row({ label, changed, wide, children }: { label: string; changed: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cx('block min-w-0', wide && 'col-span-2')}>
      <span className="mb-1 block text-[0.8125rem] font-medium text-ink-2">
        <Marked changed={changed}>{label}</Marked>
      </span>
      {children}
    </label>
  );
}

/** A number field that keeps what is being typed and commits valid values as they appear. */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  label,
  className,
}: {
  value: number;
  onChange(n: number): void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  label?: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const parse = (raw: string): number | null => {
    const n = parseFloat(raw.replace(',', '.'));
    return isFinite(n) ? n : null;
  };

  return (
    <span className={cx('relative block', className)}>
      <TextInput
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={text}
        className={unit ? 'pr-8' : undefined}
        onFocus={(e) => {
          setEditing(true);
          e.target.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = parse(e.target.value);
          if (n != null && n >= min && n <= max && n !== value) onChange(round(n, 2));
        }}
        onBlur={() => {
          setEditing(false);
          const n = parse(text);
          const next = n == null ? value : round(clamp(n, min, max), 2);
          if (next !== value) onChange(next);
          setText(String(next));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = round(clamp((parse(text) ?? value) + (e.key === 'ArrowUp' ? step : -step), min, max), 2);
            setText(String(next));
            if (next !== value) onChange(next);
          } else if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      {unit && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-ink-3">{unit}</span>}
    </span>
  );
}
export default LayoutForm;
