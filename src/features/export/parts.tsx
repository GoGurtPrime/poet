import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PX_PER_MM } from '@/core/units';
import { cx, toastError } from '@/ui';

/** A titled group of options. */
export function Section({ title, children, className, aside }: { title: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={cx('rounded-lg border border-line bg-paper', className)}>
      <header className="flex items-center gap-2 border-b border-line px-3.5 py-2">
        <h3 className="flex-1 text-[0.8125rem] font-semibold tracking-wide text-ink-2 uppercase">{title}</h3>
        {aside}
      </header>
      <div className="space-y-3 px-3.5 py-3">{children}</div>
    </section>
  );
}

/** A line of plain explanation. */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-sm text-ink-3', className)}>{children}</p>;
}

/**
 * Run an async export step with a busy label. Errors go to a toast. Only one
 * step runs at a time.
 */
export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (label: string, fn: (progress: (text: string) => void) => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(label);
    try {
      // Let the busy state paint before heavy synchronous work starts.
      await new Promise((r) => setTimeout(r, 30));
      await fn((text) => setBusy(text));
    } catch (err) {
      toastError(err);
    } finally {
      running.current = false;
      setBusy(null);
    }
  }, []);
  return { busy, run };
}

/** Busy indicator line. */
export function BusyLine({ busy }: { busy: string | null }) {
  if (!busy) return null;
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-ink-2">
      <span className="inline-block size-3.5 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden="true" />
      {busy}
    </p>
  );
}

/**
 * Show an HTML document (laid out in real mm) scaled to the available width.
 * The frame is sandboxed without scripts.
 */
export function ScaledFrame({ html, widthMm, heightMm, title, maxScale = 1 }: { html: string; widthMm: number; heightMm: number; title: string; maxScale?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    setAvail(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const w = widthMm * PX_PER_MM;
  const h = heightMm * PX_PER_MM;
  const scale = avail ? Math.min(maxScale, avail / w) : 0;

  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: scale ? h * scale : 0 }}>
      {scale > 0 && (
        <iframe
          title={title}
          sandbox="allow-same-origin"
          srcDoc={html}
          tabIndex={-1}
          className="pointer-events-none block origin-top-left border-0"
          style={{ width: w, height: h, transform: `scale(${scale})`, marginLeft: Math.max(0, (avail - w * scale) / 2) }}
        />
      )}
    </div>
  );
}
