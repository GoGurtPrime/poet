import { useProject } from '@/core/store';
import type { BoardItem } from '@/core/types';
import { Icon, cx } from '@/ui';
import { useBoardApi } from '../context';
import { refIcon, refKindLabel, refTitle } from '../refs';

/** A card linking to a page, entity, board or story node. The title is read live. */
export function RefItem({ item }: { item: BoardItem }) {
  const api = useBoardApi();
  const ref = item.ref;
  const title = useProject((s) => (ref ? refTitle(s, ref) : null));
  const kind = useProject((s) => (ref ? refKindLabel(s, ref) : 'Link'));
  const icon = useProject((s) => (ref ? refIcon(s, ref) : 'link'));
  const missing = title == null;
  return (
    <div className={cx('flex h-full w-full items-center gap-2.5 rounded-[6px] border bg-paper px-2.5 shadow-[0_1px_2px_rgb(90_60_30/0.12)]', missing ? 'border-dashed border-line-strong' : 'border-line-strong')}>
      <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-[5px]', missing ? 'bg-paper-3 text-ink-3' : 'bg-accent-soft text-accent-strong')}>
        <Icon name={icon} size="20px" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-[11px] tracking-wide text-ink-3 uppercase">{kind}</span>
        <span className={cx('truncate text-[15px]', missing ? 'text-ink-3 italic' : 'font-medium text-ink')}>{missing ? 'Missing' : title}</span>
      </span>
      {ref && !missing && (
        <button
          type="button"
          title="Open"
          aria-label={`Open ${title}`}
          onClick={() => api.openRef(ref)}
          className="flex size-8 shrink-0 items-center justify-center rounded-[5px] text-ink-2 hover:bg-paper-3 hover:text-ink"
        >
          <Icon name="arrowRight" size="16px" />
        </button>
      )}
    </div>
  );
}
