import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, Popover, cx, type IconName } from '@/ui';
import { EdIcon, type EdIconName } from './icons';

/** Small building blocks of the toolbar. */

export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? '⌘' : 'Ctrl+';
export const SHIFT = MOD === '⌘' ? '⇧' : 'Shift+';
export const ALT = MOD === '⌘' ? '⌥' : 'Alt+';

/** Stops a press on a control from taking the focus (and the selection) out of the page. */
export function keepFocus(e: ReactMouseEvent) {
  if (!(e.target as HTMLElement).closest('input, textarea, select')) e.preventDefault();
}

/** `shift` changes whenever the bar moves (the on-screen keyboard opening or closing), so open sheets follow it. */
export const ToolbarContext = createContext<{ mobile: boolean; bar: HTMLElement | null; shift: number }>({ mobile: false, bar: null, shift: 0 });

const btnBase =
  'inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-transparent transition-colors select-none disabled:pointer-events-none disabled:opacity-40 coarse:h-10';
const btnIdle = 'text-ink-2 hover:bg-paper-3 hover:text-ink active:bg-paper-4';
const btnActive = 'border-accent/25 bg-accent-soft text-accent-strong';

/** A toolbar button: an icon from either set, or any content (a letter, a label). */
export function TB({
  label,
  icon,
  ed,
  active,
  disabled,
  onClick,
  children,
  className,
}: {
  label: string;
  icon?: IconName;
  ed?: EdIconName;
  active?: boolean;
  disabled?: boolean;
  onClick(): void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(btnBase, 'min-w-8 px-1 coarse:min-w-10', active ? btnActive : btnIdle, className)}
    >
      {icon ? <Icon name={icon} /> : ed ? <EdIcon name={ed} /> : children}
    </button>
  );
}

export function Sep() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 self-center bg-line" />;
}

/** Keeps the buttons of one group together when the toolbar wraps. */
export function Group({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-px">{children}</div>;
}

/**
 * A button that opens a panel. On desktop the panel hangs from the button; on
 * a phone it opens as a sheet resting on the toolbar, clear of the keyboard.
 */
export function Drop({
  label,
  button,
  children,
  active,
  disabled,
  caret = true,
  className,
  panelClassName,
  align,
}: {
  label: string;
  button: ReactNode;
  children(close: () => void): ReactNode;
  active?: boolean;
  disabled?: boolean;
  caret?: boolean;
  className?: string;
  panelClassName?: string;
  align?: 'start' | 'end';
}) {
  const { mobile, bar, shift } = useContext(ToolbarContext);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        ref={setAnchor}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cx(btnBase, 'gap-0.5 px-1.5', active || open ? btnActive : btnIdle, className)}
      >
        {button}
        {caret && <Icon name="chevronDown" size="0.75rem" className="shrink-0 opacity-60" />}
      </button>
      {mobile ? (
        <BarSheet open={open} onClose={close} anchor={anchor} bar={bar} shift={shift} title={label} className={panelClassName}>
          {open && children(close)}
        </BarSheet>
      ) : (
        <Popover anchor={anchor} open={open} onClose={close} align={align}>
          <div onMouseDown={keepFocus} className={panelClassName}>
            {open && children(close)}
          </div>
        </Popover>
      )}
    </>
  );
}

/** A panel that sits directly above the toolbar, inside what is visible above the on-screen keyboard. */
function BarSheet({
  open,
  onClose,
  anchor,
  bar,
  shift,
  title,
  className,
  children,
}: {
  open: boolean;
  onClose(): void;
  anchor: HTMLElement | null;
  bar: HTMLElement | null;
  shift: number;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const top = (bar ?? anchor)?.getBoundingClientRect().top ?? window.innerHeight;
      const vv = window.visualViewport;
      const visibleTop = vv ? vv.offsetTop : 0;
      setStyle({ bottom: window.innerHeight - top, maxHeight: Math.max(120, top - visibleTop - 8) });
    };
    place();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', place);
    vv?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    return () => {
      vv?.removeEventListener('resize', place);
      vv?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
  }, [open, bar, anchor, shift]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, [open, anchor, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      onMouseDown={keepFocus}
      style={{ ...style, visibility: style ? 'visible' : 'hidden' }}
      className="fixed inset-x-0 z-50 flex flex-col overflow-hidden rounded-t-xl border-t border-line-strong bg-paper shadow-pop"
    >
      <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain', className)}>{children}</div>
    </div>,
    document.body,
  );
}

/** A row in a panel list (fonts, sizes, styles). */
export function PanelItem({ selected, onClick, children, className, style }: { selected?: boolean; onClick(): void; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={!!selected}
      onClick={onClick}
      style={style}
      className={cx('flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm coarse:py-2.5', selected ? 'bg-accent-soft text-accent-strong' : 'text-ink hover:bg-paper-3', className)}
    >
      {children}
    </button>
  );
}

export function PanelLabel({ children }: { children: ReactNode }) {
  return <div className="mb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">{children}</div>;
}
