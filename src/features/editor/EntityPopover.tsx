import type { Editor } from '@tiptap/core';
import { entityDisplay } from '@/core/richdoc';
import { openTab, useProject } from '@/core/store';
import { Icon, MenuList, Popover, cx, type MenuItem } from '@/ui';
import { kindLabel } from './entityItems';

export interface EntityTarget {
  pos: number;
  anchor: HTMLElement;
}

/**
 * What opens when an entity reference is clicked or tapped: choose the form
 * shown here, open the entity, or turn the reference into ordinary text.
 */
export function EntityPopover({ editor, target, onClose }: { editor: Editor; target: EntityTarget | null; onClose(): void }) {
  const node = target ? editor.state.doc.nodeAt(target.pos) : null;
  const attrs = node?.type.name === 'entityRef' ? node.attrs : null;
  const entity = useProject((s) => (attrs ? s.entities[attrs.entityId] : undefined));

  const setForm = (aliasId: string | null) => {
    if (!target || !attrs) return;
    onClose();
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setNodeMarkup(target.pos, undefined, { ...attrs, aliasId, fallback: entityDisplay(entity, aliasId, attrs.fallback) });
        return true;
      })
      .setTextSelection(target.pos + 1)
      .run();
  };

  const toText = () => {
    if (!target || !attrs || !node) return;
    onClose();
    const text = entityDisplay(entity, attrs.aliasId, attrs.fallback);
    editor
      .chain()
      .focus()
      .command(({ tr, state }) => {
        if (text) tr.replaceWith(target.pos, target.pos + node.nodeSize, state.schema.text(text, node.marks));
        else tr.delete(target.pos, target.pos + node.nodeSize);
        return true;
      })
      .run();
  };

  const actions: MenuItem[] = [];
  if (entity) actions.push({ label: `Open ${kindLabel(entity.kind).toLowerCase()}`, icon: 'arrowRight', onSelect: () => openTab('entity', entity.id) });
  actions.push({ label: 'Convert to plain text', icon: 'close', onSelect: toText });

  const forms = entity ? [{ id: null as string | null, value: entity.name, label: 'Name' }, ...entity.aliases.filter((a) => a.value).map((a) => ({ id: a.id as string | null, value: a.value, label: a.label || 'Other name' }))] : [];
  const current = entity && attrs?.aliasId && entity.aliases.some((a) => a.id === attrs.aliasId && a.value) ? attrs.aliasId : null;

  return (
    <Popover anchor={target?.anchor ?? null} open={!!target && !!attrs} onClose={onClose}>
      {target && attrs && (
        <div className="w-64 max-w-full" onMouseDown={(e) => e.preventDefault()}>
          {entity ? (
            <>
              <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: entity.color ?? 'var(--color-accent)' }} />
                <span className="min-w-0 flex-1 truncate font-medium">{entity.name || 'Unnamed'}</span>
                <span className="shrink-0 text-xs text-ink-3">{kindLabel(entity.kind)}</span>
              </div>
              {forms.length > 1 && (
                <div role="radiogroup" aria-label="Show as" className="border-b border-line p-1">
                  <div className="px-2 pt-1 pb-0.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">Show as</div>
                  {forms.map((f) => (
                    <button
                      key={f.id ?? 'name'}
                      type="button"
                      role="radio"
                      aria-checked={current === f.id}
                      onClick={() => setForm(f.id)}
                      className={cx('flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm coarse:py-2.5', current === f.id ? 'bg-accent-soft text-accent-strong' : 'hover:bg-paper-3')}
                    >
                      <span className="w-[1.25em] shrink-0">{current === f.id && <Icon name="check" />}</span>
                      <span className="min-w-0 flex-1 truncate">{f.value}</span>
                      <span className="max-w-[40%] shrink-0 truncate text-xs text-ink-3">{f.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="border-b border-line px-3 py-2 text-sm text-ink-2">This entity no longer exists. The reference shows the last name it had.</div>
          )}
          <MenuList items={actions} onDone={onClose} />
        </div>
      )}
    </Popover>
  );
}
