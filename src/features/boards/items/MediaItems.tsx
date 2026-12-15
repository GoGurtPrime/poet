import { useLayoutEffect, useRef } from 'react';
import { useProject } from '@/core/store';
import type { BoardItem } from '@/core/types';
import { Icon } from '@/ui';
import { AudioPlayer, MediaImage } from '@/features/media';
import { useBoardApi } from '../context';

export function ImageItem({ item }: { item: BoardItem }) {
  const exists = useProject((s) => !!(item.mediaId && s.manifest?.media[item.mediaId]));
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[3px] bg-paper-3 shadow-[0_1px_2px_rgb(90_60_30/0.15)]">
      {exists ? (
        <MediaImage mediaId={item.mediaId} alt={item.text ?? ''} draggable={false} className="pointer-events-none block h-full w-full object-contain select-none" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[13px] text-ink-3">
          <Icon name="image" size="22px" />
          Missing image
        </div>
      )}
    </div>
  );
}

export function AudioItem({ item, editing }: { item: BoardItem; editing: boolean }) {
  const api = useBoardApi();
  const exists = useProject((s) => !!(item.mediaId && s.manifest?.media[item.mediaId]));
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (editing && input.current && document.activeElement !== input.current) {
      input.current.focus({ preventScroll: true });
      input.current.select();
    }
  }, [editing]);

  return (
    <div className="flex h-full w-full flex-col gap-1.5 rounded-[6px] border border-line-strong bg-paper px-2.5 py-2 shadow-[0_1px_2px_rgb(90_60_30/0.12)]">
      <div className="flex min-w-0 items-center gap-1.5 text-[14px] text-ink">
        <Icon name="audio" size="16px" className="shrink-0 text-accent" />
        {editing ? (
          <input
            ref={input}
            data-edit-for={item.id}
            value={item.text ?? ''}
            placeholder="Title"
            onChange={(e) => api.setText(item.id, e.target.value)}
            onBlur={() => api.stopEditing()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
              e.stopPropagation();
            }}
            className="min-w-0 flex-1 rounded-sm border border-line-strong bg-paper px-1 text-[14px] outline-none select-text focus:border-accent coarse:text-[16px]"
          />
        ) : (
          <span className="min-w-0 flex-1 truncate font-medium">{item.text || 'Recording'}</span>
        )}
      </div>
      <div data-interactive className="min-h-0 flex-1">
        {exists && item.mediaId ? <AudioPlayer mediaId={item.mediaId} className="w-full" /> : <p className="text-[13px] text-ink-3">Missing audio</p>}
      </div>
    </div>
  );
}
