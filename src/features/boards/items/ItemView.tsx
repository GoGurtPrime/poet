import { memo } from 'react';
import type { BoardItem } from '@/core/types';
import { cx } from '@/ui';
import { noteBg, noteEdge } from '../palette';
import { AudioItem, ImageItem } from './MediaItems';
import { RefItem } from './RefItem';
import { TextBody } from './TextBody';

export interface ItemViewProps {
  item: BoardItem;
  /** Position and size to draw at; differs from the item while it is dragged or resized. */
  x: number;
  y: number;
  w: number;
  h: number;
  editing: boolean;
}

/** One item on a board, positioned in board units. */
export const ItemView = memo(function ItemView({ item, x, y, w, h, editing }: ItemViewProps) {
  return (
    <div
      data-item-id={item.id}
      className={cx('absolute', editing ? 'cursor-text' : 'cursor-default')}
      style={{ left: x, top: y, width: w, height: h }}
    >
      <ItemBody item={item} editing={editing} />
    </div>
  );
});

function ItemBody({ item, editing }: { item: BoardItem; editing: boolean }) {
  switch (item.type) {
    case 'note':
      return (
        <div
          className="h-full w-full rounded-[3px] border"
          style={{
            background: noteBg(item.color),
            borderColor: noteEdge(item.color),
            boxShadow: '0 1px 1px rgb(90 60 30 / 0.08), 0 4px 10px -6px rgb(90 60 30 / 0.35)',
          }}
        >
          <TextBody item={item} editing={editing} placeholder="" className="p-3 font-serif text-[16px] leading-[1.4] text-ink" />
        </div>
      );
    case 'text':
      return <TextBody item={item} editing={editing} placeholder="Text" color={item.color} className="px-1 py-0.5 font-serif text-[18px] leading-[1.35] text-ink" />;
    case 'image':
      return <ImageItem item={item} />;
    case 'audio':
      return <AudioItem item={item} editing={editing} />;
    case 'ref':
      return <RefItem item={item} />;
  }
}
