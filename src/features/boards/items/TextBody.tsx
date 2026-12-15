import { useLayoutEffect, useRef } from 'react';
import type { BoardItem } from '@/core/types';
import { cx } from '@/ui';
import { useBoardApi } from '../context';

/**
 * Text of a note or a bare text item. Shown as plain text; while editing it is
 * a textarea that reports the height its content needs so the item can grow.
 */
export function TextBody({ item, editing, className, placeholder, color }: { item: BoardItem; editing: boolean; className: string; placeholder: string; color?: string }) {
  const api = useBoardApi();
  const ref = useRef<HTMLTextAreaElement>(null);

  const measure = (el: HTMLTextAreaElement) => {
    const prev = el.style.height;
    el.style.height = '0px';
    const need = el.scrollHeight;
    el.style.height = prev;
    return need;
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
      const end = el.value.length;
      el.setSelectionRange(end, end);
    }
  }, [editing]);

  if (editing) {
    return (
      <textarea
        ref={ref}
        data-edit-for={item.id}
        value={item.text ?? ''}
        placeholder={placeholder}
        spellCheck
        onChange={(e) => api.setText(item.id, e.target.value, measure(e.target))}
        onBlur={() => api.stopEditing()}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
            e.preventDefault();
            e.currentTarget.blur();
          }
          e.stopPropagation();
        }}
        style={{ color }}
        className={cx(className, 'block h-full w-full select-text resize-none overflow-hidden border-0 bg-transparent outline-none placeholder:text-ink-3/70')}
      />
    );
  }
  const text = item.text ?? '';
  return (
    <div data-text-for={item.id} style={{ color }} className={cx(className, 'h-full w-full overflow-hidden break-words whitespace-pre-wrap')}>
      {text || <span className="text-ink-3/70">{placeholder}</span>}
    </div>
  );
}
