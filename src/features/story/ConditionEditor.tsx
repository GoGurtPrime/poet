import { useCallback, useState } from 'react';
import { newId } from '@/core/ids';
import { updateStory } from '@/core/store';
import type { Condition, Effect, Id, StoryVariable } from '@/core/types';
import { Button, IconButton, Popover, cx, prompt } from '@/ui';
import { COMPARE_OPS, OP_LABEL, coerce, defaultValue, describeCondition, describeEffect, isGroup, isNot, type CompareOp, type Comparison, type Value } from './model';
import { useStory } from './uiState';

/**
 * Editors for the two pieces of game logic a story carries: conditions
 * (requirements over variables) and effects (changes to variables). Both
 * are plain data; see Condition and Effect in core/types.
 */

const field = 'h-7 min-w-0 rounded-sm border border-line-strong bg-paper px-1.5 text-[0.8125rem] text-ink focus:border-accent focus:outline-none coarse:h-9 coarse:text-base';

async function createVariable(): Promise<Id | null> {
  const name = (await prompt({ title: 'New variable', placeholder: 'Name, for example met_guard', confirmLabel: 'Add' }))?.trim();
  if (!name) return null;
  const id = newId('var');
  updateStory((g) => void g.variables.push({ id, name, type: 'flag', initial: false, description: '' }));
  return id;
}

function NoVariables() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-ink-3">
      <span>The story has no variables yet.</span>
      <Button size="sm" icon="plus" onClick={() => void createVariable()}>
        New variable
      </Button>
    </div>
  );
}

function VariableSelect({ value, vars, onChange }: { value: Id; vars: StoryVariable[]; onChange(id: Id): void }) {
  return (
    <select
      aria-label="Variable"
      className={cx(field, 'max-w-32 flex-1')}
      value={value}
      onChange={(e) => {
        if (e.target.value === '+') void createVariable().then((id) => id && onChange(id));
        else onChange(e.target.value);
      }}
    >
      {!vars.some((v) => v.id === value) && <option value={value}>Missing variable</option>}
      {vars.map((v) => (
        <option key={v.id} value={v.id}>
          {v.name || 'Unnamed'}
        </option>
      ))}
      <option value="+">New variable…</option>
    </select>
  );
}

export function ValueInput({ type, value, onChange, className }: { type: StoryVariable['type']; value: Value; onChange(v: Value): void; className?: string }) {
  if (type === 'flag') {
    return (
      <select aria-label="Value" className={cx(field, className)} value={String(coerce(value, 'flag'))} onChange={(e) => onChange(e.target.value === 'true')}>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    );
  }
  if (type === 'number') {
    return <input aria-label="Value" type="number" className={cx(field, 'w-16', className)} value={String(coerce(value, 'number'))} onChange={(e) => onChange(coerce(e.target.value, 'number'))} />;
  }
  return <input aria-label="Value" className={cx(field, 'w-24 flex-1', className)} value={String(value)} onChange={(e) => onChange(e.target.value)} />;
}

function newComparison(vars: StoryVariable[]): Comparison {
  const v = vars[0];
  return { op: '==', variableId: v.id, value: v.type === 'flag' ? true : defaultValue(v.type) };
}

function Rule({ c, vars, onChange }: { c: Comparison; vars: StoryVariable[]; onChange(c: Condition | null): void }) {
  const variable = vars.find((v) => v.id === c.variableId);
  const type = variable?.type ?? (typeof c.value === 'boolean' ? 'flag' : typeof c.value === 'number' ? 'number' : 'text');
  const ops: readonly CompareOp[] = type === 'number' ? COMPARE_OPS : ['==', '!='];
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
      <VariableSelect
        value={c.variableId}
        vars={vars}
        onChange={(id) => {
          const t = vars.find((v) => v.id === id)?.type ?? 'flag';
          onChange({ op: t === 'number' ? c.op : c.op === '!=' ? '!=' : '==', variableId: id, value: t === type ? c.value : t === 'flag' ? true : defaultValue(t) });
        }}
      />
      <select aria-label="Comparison" className={cx(field, 'w-16')} value={c.op} onChange={(e) => onChange({ ...c, op: e.target.value as CompareOp })}>
        {ops.map((op) => (
          <option key={op} value={op}>
            {OP_LABEL[op]}
          </option>
        ))}
      </select>
      <ValueInput type={type} value={c.value} onChange={(value) => onChange({ ...c, value })} />
    </div>
  );
}

function Node({ c, vars, onChange, depth }: { c: Condition; vars: StoryVariable[]; onChange(c: Condition | null): void; depth: number }) {
  const negated = isNot(c);
  const inner = isNot(c) ? c.of : c;
  const setInner = (next: Condition | null) => onChange(next && negated ? { op: 'not', of: next } : next);
  const notButton = (
    <button
      type="button"
      aria-pressed={negated}
      title={negated ? 'Remove "not"' : 'Negate: true when this is not met'}
      onClick={() => onChange(negated ? inner : { op: 'not', of: inner })}
      className={cx('h-7 shrink-0 rounded-sm border px-1.5 text-xs coarse:h-9', negated ? 'border-accent/40 bg-accent-soft font-semibold text-accent-strong' : 'border-line text-ink-3 hover:text-ink')}
    >
      not
    </button>
  );
  const remove = <IconButton icon="close" size="sm" label="Remove" onClick={() => onChange(null)} />;

  if (isGroup(inner)) {
    const group = inner;
    const setChild = (i: number, next: Condition | null) => {
      const of = [...group.of];
      if (next) of[i] = next;
      else of.splice(i, 1);
      setInner({ ...group, of });
    };
    return (
      <div className={cx('min-w-0 flex-1', depth > 0 && 'rounded-md border border-line bg-paper-2 p-1.5')}>
        <div className="flex items-center gap-1">
          {notButton}
          <select aria-label="Group" className={cx(field, 'flex-1')} value={group.op} onChange={(e) => setInner({ ...group, op: e.target.value as 'all' | 'any' })}>
            <option value="all">All of these</option>
            <option value="any">Any of these</option>
          </select>
          {remove}
        </div>
        <div className="mt-1 space-y-1 border-l-2 border-line pl-2">
          {group.of.map((child, i) => (
            <Node key={i} c={child} vars={vars} depth={depth + 1} onChange={(next) => setChild(i, next)} />
          ))}
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" icon="plus" onClick={() => setInner({ ...group, of: [...group.of, newComparison(vars)] })}>
              Rule
            </Button>
            {depth < 2 && (
              <Button size="sm" variant="ghost" icon="plus" onClick={() => setInner({ ...group, of: [...group.of, { op: group.op === 'all' ? 'any' : 'all', of: [newComparison(vars)] }] })}>
                Group
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
  if (isNot(inner)) {
    // A doubled "not" (from outside data): edit the inside directly.
    return <Node c={inner.of} vars={vars} depth={depth} onChange={(next) => onChange(next && !negated ? { op: 'not', of: next } : next)} />;
  }
  return (
    <div className="flex items-start gap-1">
      {notButton}
      <Rule c={inner} vars={vars} onChange={setInner} />
      {remove}
    </div>
  );
}

/** Edits a requirement. `null` means "always". */
export function ConditionEditor({ value, onChange }: { value: Condition | null; onChange(c: Condition | null): void }) {
  const vars = useStory()?.variables ?? [];
  if (!vars.length) return <NoVariables />;
  const grouped = !!value && isGroup(value);
  return (
    <div className="space-y-1.5">
      {value ? <Node c={value} vars={vars} depth={0} onChange={onChange} /> : <p className="text-[0.8125rem] text-ink-3">No condition: always.</p>}
      {!grouped && (
        <Button size="sm" icon="plus" onClick={() => onChange(value ? { op: 'all', of: [value, newComparison(vars)] } : newComparison(vars))}>
          {value ? 'Add another rule' : 'Add a rule'}
        </Button>
      )}
    </div>
  );
}

/** Edits a list of changes to variables. */
export function EffectsEditor({ value, onChange }: { value: Effect[]; onChange(e: Effect[]): void }) {
  const vars = useStory()?.variables ?? [];
  if (!vars.length) return <NoVariables />;
  const set = (i: number, next: Effect | null) => {
    const out = [...value];
    if (next) out[i] = next;
    else out.splice(i, 1);
    onChange(out);
  };
  return (
    <div className="space-y-1.5">
      {value.length === 0 && <p className="text-[0.8125rem] text-ink-3">No effects.</p>}
      {value.map((e, i) => {
        const type = vars.find((v) => v.id === e.variableId)?.type ?? 'flag';
        return (
          <div key={i} className="flex flex-wrap items-center gap-1">
            <VariableSelect
              value={e.variableId}
              vars={vars}
              onChange={(id) => {
                const t = vars.find((v) => v.id === id)?.type ?? 'flag';
                set(i, { variableId: id, op: t === 'number' ? e.op : 'set', value: t === type ? e.value : t === 'flag' ? true : defaultValue(t) });
              }}
            />
            <select aria-label="Change" className={cx(field, 'w-16')} value={e.op} onChange={(ev) => set(i, { ...e, op: ev.target.value as Effect['op'] })}>
              <option value="set">set to</option>
              {type === 'number' && <option value="add">add</option>}
            </select>
            <ValueInput type={type} value={e.value} onChange={(v) => set(i, { ...e, value: v })} />
            <IconButton icon="close" size="sm" label="Remove effect" onClick={() => set(i, null)} />
          </div>
        );
      })}
      <Button size="sm" icon="plus" onClick={() => onChange([...value, { variableId: vars[0].id, op: 'set', value: vars[0].type === 'flag' ? true : defaultValue(vars[0].type) }])}>
        Add an effect
      </Button>
    </div>
  );
}

const chip = 'inline-flex h-6 max-w-40 shrink-0 items-center rounded-sm border px-1.5 text-xs coarse:h-8 coarse:px-2';

/** A small button showing a condition; opens the editor in a popover. */
export function ConditionButton({ value, onChange, emptyLabel = 'if…' }: { value: Condition | null | undefined; onChange(c: Condition | null): void; emptyLabel?: string }) {
  const vars = useStory()?.variables ?? [];
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const text = describeCondition(value, vars);
  return (
    <>
      <button
        ref={setAnchor}
        type="button"
        title={value ? `Condition: ${text}` : 'Add a condition'}
        onClick={() => setOpen((o) => !o)}
        className={cx(chip, value ? 'border-ochre/50 bg-ochre/10 text-ink' : 'border-line text-ink-3 hover:border-line-strong hover:text-ink')}
      >
        <span className="truncate">{value ? `if ${text}` : emptyLabel}</span>
      </button>
      <Popover anchor={anchor} open={open} onClose={close} className="w-88 p-3">
        <p className="mb-2 text-[0.8125rem] font-medium text-ink-2">Shown or available only if</p>
        <ConditionEditor value={value ?? null} onChange={onChange} />
      </Popover>
    </>
  );
}

/** A small button showing effects; opens the editor in a popover. */
export function EffectsButton({ value, onChange }: { value: Effect[] | undefined; onChange(e: Effect[]): void }) {
  const vars = useStory()?.variables ?? [];
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const list = value ?? [];
  const text = list.map((e) => describeEffect(e, vars)).join(', ');
  return (
    <>
      <button
        ref={setAnchor}
        type="button"
        title={list.length ? `Effects: ${text}` : 'Add effects on variables'}
        onClick={() => setOpen((o) => !o)}
        className={cx(chip, list.length ? 'border-slate/50 bg-slate/10 text-ink' : 'border-line text-ink-3 hover:border-line-strong hover:text-ink')}
      >
        <span className="truncate">{list.length ? text : 'set…'}</span>
      </button>
      <Popover anchor={anchor} open={open} onClose={close} className="w-88 p-3">
        <p className="mb-2 text-[0.8125rem] font-medium text-ink-2">When taken, change</p>
        <EffectsEditor value={list} onChange={onChange} />
      </Popover>
    </>
  );
}
