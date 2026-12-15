import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePrefs } from '@/core/prefs';
import { getProject, selectTool, setPanelOpen, useProject } from '@/core/store';
import { Button, useIsMobile } from '@/ui';
import { TOURS, type TourStep } from './tours';

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const PAD = 4;
const GAP = 12;
const MARGIN = 8;

const findTarget = (name?: string): HTMLElement | null => (name ? document.querySelector<HTMLElement>(`[data-tour="${name}"]`) : null);

function measure(el: HTMLElement): Box | null {
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** Bring the workspace into the state a step needs. */
function prepare(step: TourStep, mobile: boolean) {
  const s = getProject();
  if (step.tool) {
    if (s.activeTool !== step.tool) selectTool(step.tool);
    else if (!s.panelOpen) setPanelOpen(true);
  } else if (step.panel && !s.panelOpen) {
    setPanelOpen(true);
  } else if (mobile && s.panelOpen && step.target !== 'panel' && !step.target?.startsWith('tool-')) {
    // The phone drawer would hide what the step points at.
    setPanelOpen(false);
  }
}

export default function Tour() {
  const type = useProject((s) => s.manifest?.type);
  const status = useProject((s) => s.status);
  const tipsDismissed = usePrefs((s) => s.tipsDismissed);
  const seen = usePrefs((s) => (type ? !!s.toursSeen[type] : true));
  const due = status === 'ready' && !!type && !tipsDismissed && !seen;
  if (!due || !type) return null;
  return <Run key={type} type={type} />;
}

function Run({ type }: { type: NonNullable<ReturnType<typeof getProject>['manifest']>['type'] }) {
  const steps = TOURS[type];
  const mobile = useIsMobile();
  const markTourSeen = usePrefs((s) => s.markTourSeen);
  const setTipsDismissed = usePrefs((s) => s.setTipsDismissed);

  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [ready, setReady] = useState(false);
  const dir = useRef<1 | -1>(1);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

  const step = steps[index];
  const last = index === steps.length - 1;

  const finish = useCallback(() => markTourSeen(type), [markTourSeen, type]);
  const go = useCallback(
    (d: 1 | -1) => {
      dir.current = d;
      const next = index + d;
      if (next >= steps.length) finish();
      else if (next >= 0) setIndex(next);
    },
    [index, steps.length, finish],
  );

  // Prepare the workspace, then wait for the target to appear (panels load lazily).
  useEffect(() => {
    setReady(false);
    setBox(null);
    prepare(step, mobile);
    if (!step.target) {
      setReady(true);
      return;
    }
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const el = findTarget(step.target);
      const b = el && measure(el);
      if (el && b) {
        el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        setBox(measure(el));
        setReady(true);
      } else if (++tries < 12) {
        timer = setTimeout(look, 60);
      } else if (dir.current === -1 && index === 0) {
        setReady(true);
      } else {
        // The target is not on screen in this layout: skip the step.
        go(dir.current);
      }
    };
    timer = setTimeout(look, 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Keep the outline on the target as the layout changes.
  useEffect(() => {
    if (!ready || !step.target) return;
    const update = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = findTarget(step.target);
      const b = el ? measure(el) : null;
      setBox((old) => (sameBox(old, b) ? old : b));
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    const poll = setInterval(update, 300);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      clearInterval(poll);
    };
  }, [ready, step.target]);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setCardSize((o) => (o.width === r.width && o.height === r.height ? o : { width: r.width, height: r.height }));
  });

  // Move focus to the card whenever the step changes.
  useEffect(() => {
    if (ready) cardRef.current?.focus();
  }, [ready, index]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      finish();
      return;
    }
    if (e.key === 'Tab') {
      const items = Array.from(cardRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []);
      if (!items.length) return;
      const first = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === cardRef.current)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && active === lastEl) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  // Escape also works when focus has wandered off the card.
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && finish();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [finish]);

  const spot = box && { left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 };
  const cardStyle = placeCard(spot, cardSize, viewport, mobile);

  return createPortal(
    <div className="fixed inset-0 z-[70]" style={{ visibility: ready ? 'visible' : 'hidden' }}>
      {/* Stops clicks reaching the app while the tour is showing. */}
      <div className="absolute inset-0" style={spot ? undefined : { background: 'rgb(0 0 0 / 0.3)' }} />
      {spot && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg border-2 border-accent transition-all duration-150"
          style={{ ...spot, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.3)' }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        style={cardStyle}
        className="absolute flex w-[min(22rem,calc(100vw-1rem))] flex-col gap-2 rounded-xl border border-line-strong bg-paper p-3.5 text-ink shadow-pop outline-none"
      >
        <div className="flex items-baseline gap-2">
          <h2 id="tour-title" className="min-w-0 flex-1 text-base font-semibold">
            {step.title}
          </h2>
          <span className="shrink-0 text-xs text-ink-3">
            {index + 1} of {steps.length}
          </span>
        </div>
        <p id="tour-body" className="text-sm leading-relaxed text-ink-2">
          {step.body}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={finish}>
            Skip tour
          </Button>
          <div className="flex-1" />
          <Button size="sm" disabled={index === 0} onClick={() => go(-1)}>
            Back
          </Button>
          <Button size="sm" variant="primary" onClick={() => go(1)}>
            {last ? 'Done' : 'Next'}
          </Button>
        </div>
        <button
          type="button"
          onClick={() => {
            setTipsDismissed(true);
            finish();
          }}
          className="self-start text-xs text-ink-3 underline underline-offset-2 hover:text-ink coarse:py-1.5"
        >
          Don't show tips again
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Place the card beside the target on desktop, or above/below it on a phone. */
function placeCard(spot: Box | null, card: { width: number; height: number }, vp: { w: number; h: number }, mobile: boolean): React.CSSProperties {
  const w = card.width || 352;
  const h = card.height || 180;
  const clampX = (x: number) => Math.max(MARGIN, Math.min(x, vp.w - w - MARGIN));
  const clampY = (y: number) => Math.max(MARGIN, Math.min(y, vp.h - h - MARGIN));

  if (!spot) return { left: clampX((vp.w - w) / 2), top: clampY((vp.h - h) / 2) };

  if (mobile) {
    const cy = spot.top + spot.height / 2;
    const inset = 'env(safe-area-inset-bottom)';
    // Whichever edge is away from the target.
    if (cy < vp.h / 2) return { left: clampX((vp.w - w) / 2), bottom: `calc(${MARGIN}px + ${inset})` };
    return { left: clampX((vp.w - w) / 2), top: MARGIN };
  }

  const right = spot.left + spot.width + GAP;
  const below = spot.top + spot.height + GAP;
  if (right + w + MARGIN <= vp.w) return { left: right, top: clampY(spot.top) };
  if (spot.left - GAP - w >= MARGIN) return { left: spot.left - GAP - w, top: clampY(spot.top) };
  if (below + h + MARGIN <= vp.h) return { left: clampX(spot.left), top: below };
  if (spot.top - GAP - h >= MARGIN) return { left: clampX(spot.left), top: spot.top - GAP - h };
  // The target fills the window: sit inside its bottom right corner.
  return { left: clampX(spot.left + spot.width - w - GAP), top: clampY(spot.top + spot.height - h - GAP) };
}
