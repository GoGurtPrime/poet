import type { Ending, Id, StoryNodeKind } from '@/core/types';
import { Icon, Svg, cx, type IconProps } from '@/ui';

/** Small pieces shared by the map, the panel and the script editor. */

export function KindGlyph({ kind, ...rest }: IconProps & { kind: StoryNodeKind }) {
  switch (kind) {
    case 'start':
      return <Icon {...rest} name="play" />;
    case 'decision':
      return (
        <Svg {...rest}>
          <path d="M10 2.75 17.25 10 10 17.25 2.75 10 10 2.75Z" />
          <path d="M10 7v3.25M10 13h.01" />
        </Svg>
      );
    case 'event':
      return (
        <Svg {...rest}>
          <path d="M11.25 2.75 5 11.25h4.25l-.75 6 6.5-8.5h-4.5l.75-6Z" />
        </Svg>
      );
    case 'ending':
      return <Icon {...rest} name="flag" />;
    default:
      return <Icon {...rest} name="dialog" />;
  }
}

/** A row of dots, one per ending; filled for the endings in `on`. */
export function LaneDots({ endings, on, className }: { endings: Ending[]; on: Id[]; className?: string }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-0.5', className)} aria-hidden="true">
      {endings.map((e) => {
        const lit = on.includes(e.id);
        return <span key={e.id} className="size-1.5 rounded-full" style={lit ? { background: e.color } : { boxShadow: `inset 0 0 0 1px ${e.color}66` }} />;
      })}
    </span>
  );
}

/** Read-only chips naming the lanes a node is on. */
export function LaneChips({ endings, lanes, className }: { endings: Ending[]; lanes: Id[]; className?: string }) {
  const on = endings.filter((e) => lanes.includes(e.id));
  if (on.length > 1 && on.length === endings.length) {
    return (
      <span className={cx('inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper px-1.5 py-0.5 text-xs text-ink-2', className)}>
        <LaneDots endings={endings} on={lanes} />
        All endings
      </span>
    );
  }
  return (
    <span className={cx('inline-flex flex-wrap items-center gap-1', className)}>
      {on.map((e) => (
        <span key={e.id} className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs text-ink" style={{ borderColor: `${e.color}88`, background: `${e.color}1c` }}>
          <span className="size-1.5 rounded-full" style={{ background: e.color }} />
          {e.name || 'Unnamed ending'}
        </span>
      ))}
    </span>
  );
}

/** A toggle chip in an ending's colour. */
export function EndingToggle({ ending, on, onChange, disabled, struck }: { ending: Ending; on: boolean; onChange(on: boolean): void; disabled?: boolean; struck?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cx('inline-flex h-7 max-w-full items-center gap-1.5 rounded-sm border px-2 text-[0.8125rem] disabled:opacity-50 coarse:h-9', on ? 'text-ink' : 'border-line text-ink-3')}
      style={on ? { borderColor: ending.color, background: `${ending.color}22` } : undefined}
    >
      <span className="size-2 shrink-0 rounded-full" style={on ? { background: ending.color } : { boxShadow: `inset 0 0 0 1.5px ${ending.color}` }} />
      <span className={cx('truncate', struck && on && 'line-through')}>{ending.name || 'Unnamed ending'}</span>
    </button>
  );
}

/** Heading of a collapsible section in a panel or inspector. */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('mb-1 text-[0.8125rem] font-medium text-ink-2', className)}>{children}</div>;
}
