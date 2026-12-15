import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, type EditorBridge } from './bridge';
import { EntityRow } from './toolbar/panels';

/**
 * The list that follows the caret while a name is typed after "@". Arrow keys
 * and Enter are handled by the editor (see extensions/entityRef); this only
 * draws the list and takes clicks and taps.
 */
export function SuggestList({ bridge, bottomGuard }: { bridge: EditorBridge; bottomGuard: number }) {
  const s = useStore(bridge.suggest);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!s.open) {
      setPos(null);
      return;
    }
    const place = () => {
      const rect = s.rect?.();
      const el = ref.current;
      if (!rect || !el) return;
      const box = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const top = vv ? vv.offsetTop : 0;
      const bottom = (vv ? vv.offsetTop + vv.height : window.innerHeight) - bottomGuard;
      const m = 6;
      const left = Math.max(m, Math.min(rect.left, window.innerWidth - box.width - m));
      let y = rect.bottom + 4;
      if (y + box.height > bottom - m) y = Math.max(top + m, rect.top - box.height - 4);
      setPos({ left, top: y });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [s.open, s.rect, s.items, bottomGuard]);

  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [s.index]);

  if (!s.open || !s.items.length) return null;
  return createPortal(
    <div
      ref={ref}
      role="listbox"
      aria-label="Entities"
      onMouseDown={(e) => e.preventDefault()}
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className="fixed z-50 max-h-64 w-72 max-w-[calc(100vw-0.75rem)] overflow-y-auto rounded-lg border border-line-strong bg-paper p-1 shadow-pop"
    >
      {s.items.map((item, i) => (
        <EntityRow key={item.key} item={item} selected={i === s.index} onClick={() => bridge.pickSuggestion?.(item)} />
      ))}
    </div>,
    document.body,
  );
}
