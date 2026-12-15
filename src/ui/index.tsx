import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Icon, type IconName } from './icons';

export { Icon, Svg, type IconName, type IconProps } from './icons';

/**
 * Shared interface parts. Features should build from these so controls look
 * and behave the same everywhere. All sizes are rem; touch devices get larger
 * hit areas through the `coarse:` variant.
 */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/* ----------------------------- media query ------------------------ */

function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** True below 768px wide: the phone layout (bottom bar, drawer, one pane). */
export const useIsMobile = () => useMedia('(max-width: 767.98px)');
/** True when the main pointer is a finger. */
export const useIsTouch = () => useMedia('(pointer: coarse)');

/* ----------------------------- buttons ---------------------------- */

type Variant = 'default' | 'primary' | 'ghost' | 'danger';

const variants: Record<Variant, string> = {
  default: 'bg-paper border border-line-strong text-ink shadow-raised hover:bg-paper-2 active:bg-paper-3',
  primary: 'bg-accent border border-accent-strong text-paper hover:bg-accent-strong active:bg-accent-strong',
  ghost: 'border border-transparent text-ink-2 hover:bg-paper-3 hover:text-ink active:bg-paper-4',
  danger: 'bg-paper border border-accent/60 text-accent-strong hover:bg-accent-soft',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  icon?: IconName;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'md', icon, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors select-none disabled:opacity-45 disabled:pointer-events-none',
        size === 'sm' ? 'h-7 px-2 text-[0.8125rem] coarse:h-9 coarse:px-3' : 'h-8.5 px-3 text-sm coarse:h-10 coarse:px-4',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconName;
  /** Required: names the button for screen readers and the tooltip. */
  label: string;
  active?: boolean;
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, active, size = 'md', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-md border border-transparent transition-colors select-none disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'size-6.5 coarse:size-9' : 'size-8 coarse:size-10',
        active ? 'bg-accent-soft text-accent-strong border-accent/25' : 'text-ink-2 hover:bg-paper-3 hover:text-ink active:bg-paper-4',
        className,
      )}
      {...rest}
    >
      {icon ? <Icon name={icon} /> : children}
    </button>
  );
});

/* ----------------------------- form controls ---------------------- */

const inputBase =
  'w-full rounded-md border border-line-strong bg-paper px-2.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputBase, 'h-8.5 coarse:h-10 coarse:text-base', className)} {...rest} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(inputBase, 'py-1.5 leading-snug coarse:text-base', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(inputBase, 'h-8.5 pr-7 coarse:h-10 coarse:text-base', className)} {...rest}>
      {children}
    </select>
  );
});

export function Checkbox({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cx('inline-flex items-center gap-2 text-sm select-none', className)}>
      <input type="checkbox" className="size-4 rounded-xs accent-accent coarse:size-5" {...rest} />
      <span>{label}</span>
    </label>
  );
}

/** A labelled form row. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[0.8125rem] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange(v: T): void;
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cx('inline-flex rounded-md border border-line-strong bg-paper-3 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex h-7 items-center gap-1 rounded-sm px-2.5 text-[0.8125rem] font-medium transition-colors coarse:h-9 coarse:px-3',
            o.value === value ? 'bg-paper text-ink shadow-raised' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ----------------------------- dialog ----------------------------- */

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = '30rem',
}: {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Max width on desktop. On phones the dialog is a bottom sheet. */
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[autofocus], input, textarea, select, button:not([data-close])');
    (first ?? el)?.focus();
    return () => prev?.focus?.();
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-0 md:items-center md:p-6"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        style={{ maxWidth: `min(100%, ${width})` }}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-xl border border-line-strong bg-paper shadow-pop outline-none md:rounded-xl"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <h2 id={titleId} className="flex-1 text-base font-semibold">
            {title}
          </h2>
          <IconButton icon="close" label="Close" size="sm" data-close onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper-2 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:rounded-b-xl">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/* ----------------------------- menu ------------------------------- */

export interface MenuItem {
  label: ReactNode;
  icon?: IconName;
  onSelect(): void;
  danger?: boolean;
  disabled?: boolean;
  /** Draw a divider above this item. */
  separated?: boolean;
  checked?: boolean;
}

/** A popover anchored to an element. Closes on outside press or Escape. */
export function Popover({
  anchor,
  open,
  onClose,
  children,
  align = 'start',
  className,
}: {
  anchor: HTMLElement | null;
  open: boolean;
  onClose(): void;
  children: ReactNode;
  align?: 'start' | 'end';
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchor || !ref.current) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const p = ref.current!.getBoundingClientRect();
      const m = 6;
      // The visual viewport excludes the on-screen keyboard on phones.
      const vv = window.visualViewport;
      const viewTop = vv?.offsetTop ?? 0;
      const viewBottom = viewTop + (vv?.height ?? window.innerHeight);
      let left = align === 'end' ? a.right - p.width : a.left;
      left = Math.max(m, Math.min(left, window.innerWidth - p.width - m));
      let top = a.bottom + 4;
      if (top + p.height > viewBottom - m) top = Math.max(viewTop + m, a.top - p.height - 4);
      setPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [open, anchor, align]);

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
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className={cx('fixed z-50 max-h-[70dvh] max-w-[calc(100vw-0.75rem)] overflow-auto rounded-lg border border-line-strong bg-paper shadow-pop', className)}
    >
      {children}
    </div>,
    document.body,
  );
}

export function MenuList({ items, onDone }: { items: MenuItem[]; onDone?(): void }) {
  return (
    <div role="menu" className="min-w-44 p-1">
      {items.map((it, i) => (
        <div key={i}>
          {it.separated && <div className="my-1 border-t border-line" />}
          <button
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              onDone?.();
              it.onSelect();
            }}
            className={cx(
              'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm disabled:opacity-40 coarse:py-2.5',
              it.danger ? 'text-accent-strong hover:bg-accent-soft' : 'text-ink hover:bg-paper-3',
            )}
          >
            {it.icon ? <Icon name={it.icon} className="text-ink-3" /> : it.checked !== undefined ? <span className="w-[1.25em]">{it.checked && <Icon name="check" />}</span> : null}
            <span className="flex-1">{it.label}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

/** A button that opens a menu. `trigger` receives props to spread on a button. */
export function Menu({
  items,
  align,
  children,
}: {
  items: MenuItem[];
  align?: 'start' | 'end';
  children(props: { ref: (el: HTMLButtonElement | null) => void; onClick(): void; 'aria-expanded': boolean }): ReactNode;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      {children({ ref: setAnchor, onClick: () => setOpen((o) => !o), 'aria-expanded': open })}
      <Popover anchor={anchor} open={open} onClose={close} align={align}>
        <MenuList items={items} onDone={close} />
      </Popover>
    </>
  );
}

/* ----------------------------- panel parts ------------------------ */

/** Heading row of a side panel, with room for actions on the right. */
export function PanelHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line pr-1.5 pl-3 coarse:h-12">
      <h2 className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold tracking-wide text-ink-2 uppercase">{title}</h2>
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {icon && <Icon name={icon} size="1.75rem" className="text-ink-3" />}
      <p className="font-medium text-ink-2">{title}</p>
      {children && <p className="max-w-xs text-sm text-ink-3">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/* ----------------------------- confirm / prompt / toast ----------- */

interface Ask {
  id: number;
  kind: 'confirm' | 'prompt';
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  initial?: string;
  placeholder?: string;
  resolve(value: any): void;
}
interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
}
const useOverlay = create<{ asks: Ask[]; toasts: Toast[] }>(() => ({ asks: [], toasts: [] }));
let seq = 1;

/** Ask a yes/no question. Resolves true when confirmed. */
export function confirm(opts: { title: string; message?: ReactNode; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => useOverlay.setState((s) => ({ asks: [...s.asks, { id: seq++, kind: 'confirm', ...opts, resolve }] })));
}

/** Ask for a line of text. Resolves null when cancelled. */
export function prompt(opts: { title: string; message?: ReactNode; initial?: string; placeholder?: string; confirmLabel?: string }): Promise<string | null> {
  return new Promise((resolve) => useOverlay.setState((s) => ({ asks: [...s.asks, { id: seq++, kind: 'prompt', ...opts, resolve }] })));
}

/** Show a short message at the bottom of the screen. */
export function toast(text: string, tone: Toast['tone'] = 'info') {
  const id = seq++;
  useOverlay.setState((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
  setTimeout(() => useOverlay.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'error' ? 7000 : 3500);
}

/** Report a caught error to the user. */
export function toastError(err: unknown) {
  toast(err instanceof Error ? err.message : String(err), 'error');
}

function AskDialog({ ask }: { ask: Ask }) {
  const [value, setValue] = useState(ask.initial ?? '');
  const done = (result: any) => {
    useOverlay.setState((s) => ({ asks: s.asks.filter((a) => a.id !== ask.id) }));
    ask.resolve(result);
  };
  const cancel = () => done(ask.kind === 'confirm' ? false : null);
  const ok = () => done(ask.kind === 'confirm' ? true : value);
  return (
    <Dialog
      open
      onClose={cancel}
      title={ask.title}
      width="26rem"
      footer={
        <>
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          <Button variant={ask.danger ? 'danger' : 'primary'} onClick={ok}>
            {ask.confirmLabel ?? 'OK'}
          </Button>
        </>
      }
    >
      {ask.message && <div className="text-sm text-ink-2">{ask.message}</div>}
      {ask.kind === 'prompt' && (
        <form
          className={ask.message ? 'mt-3' : ''}
          onSubmit={(e) => {
            e.preventDefault();
            ok();
          }}
        >
          <TextInput autoFocus value={value} placeholder={ask.placeholder} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />
        </form>
      )}
    </Dialog>
  );
}

/** Mounted once at the app root. */
export function OverlayHost() {
  const { asks, toasts } = useOverlay();
  return (
    <>
      {asks.map((a) => (
        <AskDialog key={a.id} ask={a} />
      ))}
      {toasts.length > 0 &&
        createPortal(
          <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" role="status">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={cx(
                  'pointer-events-auto max-w-md rounded-lg border px-3.5 py-2 text-sm shadow-pop',
                  t.tone === 'error' ? 'border-accent/50 bg-accent-soft text-accent-strong' : 'border-line-strong bg-ink text-paper',
                )}
              >
                {t.text}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
