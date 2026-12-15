import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { addMedia, useMediaUrl, useProject } from '@/core/store';
import type { Id, MediaAsset } from '@/core/types';
import { Button, Dialog, Icon, IconButton, TextInput, cx } from '@/ui';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

/** m:ss (h:mm:ss from one hour). */
export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Read the duration of an audio blob. Null when the browser cannot tell. */
function measureDuration(blob: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('audio');
    let settled = false;
    const finish = (v: number | null) => {
      if (settled) return;
      settled = true;
      a.removeAttribute('src');
      a.load();
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), 4000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration)) {
        clearTimeout(timer);
        finish(a.duration);
      } else {
        // MediaRecorder files report Infinity until seeked to the end.
        a.currentTime = 1e9;
      }
    };
    a.ontimeupdate = () => {
      if (Number.isFinite(a.duration)) {
        clearTimeout(timer);
        finish(a.duration);
      }
    };
    a.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    a.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* pickMedia                                                           */
/* ------------------------------------------------------------------ */

export function pickMedia(kind: 'image' | 'audio'): Promise<MediaAsset | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'image' ? 'image/*' : 'audio/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      window.removeEventListener('focus', onFocus);
      clearTimeout(focusTimer);
      input.remove();
    };
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };
    // Fallback for browsers without the 'cancel' event: when the window regains
    // focus and no file arrived shortly after, treat it as cancelled.
    function onFocus() {
      clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        if (!input.files?.length) settle(() => resolve(null));
      }, 1200);
    }
    input.addEventListener('cancel', () => settle(() => resolve(null)));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return settle(() => resolve(null));
      clearTimeout(focusTimer);
      window.removeEventListener('focus', onFocus);
      void (async () => {
        try {
          const extra: Partial<Pick<MediaAsset, 'durationSec'>> = {};
          if (kind === 'audio') {
            const d = await measureDuration(file);
            if (d != null) extra.durationSec = d;
          }
          const asset = await addMedia(file, file.name, extra);
          settle(() => resolve(asset));
        } catch (e) {
          settle(() => reject(e));
        }
      })();
    });
    window.addEventListener('focus', onFocus);
    input.click();
  });
}

/* ------------------------------------------------------------------ */
/* recorder                                                            */
/* ------------------------------------------------------------------ */

export function recordAudio(): Promise<MediaAsset | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (asset: MediaAsset | null) => {
      resolve(asset);
      // Unmount after the current render so the dialog can clean up.
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 0);
    };
    root.render(<RecorderDialog onDone={done} />);
  });
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/ogg'];

function pickRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return undefined;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
}

function defaultName(): string {
  return `Recording ${new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
}

type Phase = 'asking' | 'unavailable' | 'ready' | 'recording' | 'paused' | 'review';

function RecorderDialog({ onDone }: { onDone(asset: MediaAsset | null): void }) {
  const [phase, setPhase] = useState<Phase>('asking');
  const [problem, setProblem] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [name, setName] = useState(defaultName);
  const [result, setResult] = useState<{ blob: Blob; url: string; duration: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const raf = useRef(0);
  const clock = useRef({ acc: 0, since: 0 }); // accumulated ms and start of the running segment
  const alive = useRef(true);
  const finished = useRef(false);
  const canPause = typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.prototype.pause === 'function';

  const releaseAudio = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (ctx.current && ctx.current.state !== 'closed') void ctx.current.close().catch(() => {});
    ctx.current = null;
  }, []);

  const runningMs = () => clock.current.acc + (clock.current.since ? performance.now() - clock.current.since : 0);

  // Ask for the microphone on open.
  const acquire = useCallback(async () => {
    setPhase('asking');
    setProblem('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setProblem('This browser cannot record audio. You can upload an audio file instead.');
      setPhase('unavailable');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      setPhase('ready');
    } catch (e) {
      if (!alive.current) return;
      const n = (e as DOMException)?.name;
      setProblem(
        n === 'NotAllowedError' || n === 'SecurityError'
          ? 'Microphone access was refused. Allow it in the browser’s site settings and try again.'
          : n === 'NotFoundError'
            ? 'No microphone was found on this device.'
            : 'The microphone could not be opened.',
      );
      setPhase('unavailable');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void acquire();
    return () => {
      alive.current = false;
      if (recorder.current && recorder.current.state !== 'inactive') {
        recorder.current.onstop = null;
        try {
          recorder.current.stop();
        } catch {
          /* already stopped */
        }
      }
      releaseAudio();
    };
  }, [acquire, releaseAudio]);

  // Revoke the preview URL when replaced or closed.
  useEffect(() => {
    const url = result?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [result]);

  // Elapsed time ticker.
  useEffect(() => {
    if (phase !== 'recording') return;
    const t = setInterval(() => setElapsed(runningMs()), 200);
    return () => clearInterval(t);
  }, [phase]);

  // Level meter: a scrolling bar history drawn in the accent colour.
  useEffect(() => {
    if (phase !== 'recording' && phase !== 'paused') return;
    const cv = canvas.current;
    const s = stream.current;
    if (!cv || !s) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    let analyser: AnalyserNode | null = null;
    try {
      const ac = ctx.current ?? new AC();
      ctx.current = ac;
      void ac.resume().catch(() => {});
      analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      ac.createMediaStreamSource(s).connect(analyser);
    } catch {
      analyser = null;
    }
    const g = cv.getContext('2d');
    const data = new Uint8Array(analyser?.fftSize ?? 0);
    const levels: number[] = [];
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() || '#a33';
    const draw = () => {
      raf.current = requestAnimationFrame(draw);
      if (!g) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (phase === 'recording' && analyser) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        levels.push(Math.min(1, Math.sqrt(sum / data.length) * 3.2));
      }
      const barW = 0.1875 * rem;
      const gap = 0.125 * rem;
      const n = Math.floor(w / (barW + gap));
      while (levels.length > n) levels.shift();
      g.fillStyle = accent;
      for (let i = 0; i < levels.length; i++) {
        const bh = Math.max(0.125 * rem, levels[i] * h);
        const x = w - (levels.length - i) * (barW + gap);
        g.globalAlpha = phase === 'paused' ? 0.35 : 1;
        g.fillRect(x, (h - bh) / 2, barW, bh);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf.current);
  }, [phase]);

  const start = () => {
    const s = stream.current;
    if (!s) return;
    try {
      const mime = pickRecorderMime();
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      clock.current = { acc: 0, since: performance.now() };
      setElapsed(0);
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
      rec.onstop = () => {
        if (!alive.current) return;
        const type = rec.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks.current, { type });
        const duration = clock.current.acc / 1000;
        releaseAudio();
        setResult({ blob, url: URL.createObjectURL(blob), duration });
        setElapsed(clock.current.acc);
        setPhase('review');
      };
      rec.start(250);
      recorder.current = rec;
      setPhase('recording');
    } catch {
      setProblem('Recording could not be started on this device.');
      setPhase('unavailable');
    }
  };

  const stop = () => {
    const rec = recorder.current;
    if (!rec || rec.state === 'inactive') return;
    clock.current.acc = runningMs();
    clock.current.since = 0;
    rec.stop();
  };

  const togglePause = () => {
    const rec = recorder.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      clock.current.acc = runningMs();
      clock.current.since = 0;
      rec.pause();
      setElapsed(clock.current.acc);
      setPhase('paused');
    } else if (rec.state === 'paused') {
      clock.current.since = performance.now();
      rec.resume();
      setPhase('recording');
    }
  };

  const close = (asset: MediaAsset | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(asset);
  };

  const cancel = () => close(null);

  const use = async () => {
    if (!result) return;
    setSaving(true);
    setSaveError('');
    try {
      const ext = result.blob.type.includes('mp4') ? 'm4a' : result.blob.type.includes('ogg') ? 'ogg' : 'webm';
      const title = name.trim() || defaultName();
      const asset = await addMedia(result.blob, `${title}.${ext}`, { durationSec: result.duration });
      close(asset);
    } catch (e) {
      setSaving(false);
      setSaveError(e instanceof Error ? e.message : 'The recording could not be saved.');
    }
  };

  const again = () => {
    setResult(null);
    setElapsed(0);
    void acquire();
  };

  const active = phase === 'recording' || phase === 'paused';

  return (
    <Dialog
      open
      onClose={cancel}
      title="Record audio"
      width="26rem"
      footer={
        phase === 'unavailable' ? (
          <Button onClick={cancel}>Close</Button>
        ) : phase === 'review' ? (
          <>
            <Button variant="ghost" onClick={cancel} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={again} disabled={saving}>
              Record again
            </Button>
            <Button variant="primary" onClick={() => void use()} disabled={saving}>
              Use recording
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        )
      }
    >
      {phase === 'asking' && <p className="py-6 text-center text-sm text-ink-2">Waiting for microphone access…</p>}

      {phase === 'unavailable' && <p className="py-2 text-sm text-ink-2">{problem}</p>}

      {(phase === 'ready' || active) && (
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="font-mono text-2xl tabular-nums text-ink">{formatDuration(elapsed / 1000)}</div>
          <canvas ref={canvas} className="h-12 w-full rounded-md border border-line bg-paper-2" aria-hidden />
          <div className="flex items-center gap-4">
            {canPause && active && (
              <IconButton icon={phase === 'paused' ? 'play' : 'pause'} label={phase === 'paused' ? 'Resume' : 'Pause'} onClick={togglePause} className="size-11! border-line-strong!" />
            )}
            <button
              type="button"
              onClick={active ? stop : start}
              aria-label={active ? 'Stop recording' : 'Start recording'}
              className="inline-flex size-16 items-center justify-center rounded-full border border-accent-strong bg-accent text-paper transition-colors hover:bg-accent-strong"
            >
              <Icon name={active ? 'stop' : 'mic'} size="1.5rem" />
            </button>
            {canPause && active && <span className="size-11" aria-hidden />}
          </div>
          <p className="text-xs text-ink-3">{phase === 'ready' ? 'Press the button to start.' : phase === 'paused' ? 'Paused.' : 'Recording.'}</p>
        </div>
      )}

      {phase === 'review' && result && (
        <div className="flex flex-col gap-3">
          <audio src={result.url} controls className="w-full" />
          <label className="block">
            <span className="mb-1 block text-[0.8125rem] font-medium text-ink-2">Name</span>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <p className="text-xs text-ink-3">Length {formatDuration(result.duration)}</p>
          {saveError && <p className="text-sm text-accent-strong">{saveError}</p>}
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* AudioPlayer                                                         */
/* ------------------------------------------------------------------ */

let currentlyPlaying: HTMLAudioElement | null = null;

const stopProp = (e: { stopPropagation(): void }) => e.stopPropagation();

export function AudioPlayer({ mediaId, title, className }: { mediaId: Id; title?: string; className?: string }) {
  const asset = useProject((s) => s.manifest?.media[mediaId]);
  const url = useMediaUrl(asset ? mediaId : null);
  const audio = useRef<HTMLAudioElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [reported, setReported] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const total = reported != null && Number.isFinite(reported) && reported > 0 ? reported : (asset?.durationSec ?? 0);

  useEffect(() => {
    return () => {
      if (currentlyPlaying === audio.current) currentlyPlaying = null;
    };
  }, []);

  if (!asset || failed) {
    return (
      <div
        contentEditable={false}
        onPointerDown={stopProp}
        onMouseDown={stopProp}
        className={cx('flex h-9 min-w-56 items-center gap-2 rounded-md border border-line bg-paper-2 px-2.5 text-sm text-ink-3 select-none', className)}
      >
        <Icon name="audio" />
        <span>Audio missing</span>
      </div>
    );
  }

  const toggle = () => {
    const a = audio.current;
    if (!a || !url) return;
    if (a.paused) {
      if (currentlyPlaying && currentlyPlaying !== a) currentlyPlaying.pause();
      currentlyPlaying = a;
      void a.play().catch(() => setPlaying(false));
    } else a.pause();
  };

  const seekTo = (sec: number) => {
    const a = audio.current;
    if (!a || !total) return;
    const t = Math.max(0, Math.min(total, sec));
    a.currentTime = t;
    setTime(t);
  };

  const seekFromPointer = (e: PointerEvent) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    seekTo(((e.clientX - r.left) / r.width) * total);
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 15 : 5;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seekTo(time + step);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seekTo(time - step);
    else if (e.key === 'Home') seekTo(0);
    else if (e.key === 'End') seekTo(total);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const label = title || asset.name;
  const pct = total > 0 ? Math.min(100, (time / total) * 100) : 0;

  return (
    <div
      contentEditable={false}
      onPointerDown={stopProp}
      onMouseDown={stopProp}
      className={cx('flex min-w-56 items-center gap-2 rounded-md border border-line-strong bg-paper px-1.5 py-1 select-none', className)}
    >
      <audio
        ref={audio}
        src={url ?? undefined}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
          if (audio.current) audio.current.currentTime = 0;
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setReported(e.currentTarget.duration)}
        onDurationChange={(e) => setReported(e.currentTarget.duration)}
        onError={() => url && setFailed(true)}
      />
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={!url}
        onPointerDown={stopProp}
        onMouseDown={(e) => {
          stopProp(e);
          e.preventDefault(); // keep editor focus and selection
        }}
        onClick={toggle}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-accent-strong bg-accent text-paper transition-colors hover:bg-accent-strong disabled:opacity-45 coarse:size-9"
      >
        <Icon name={playing ? 'pause' : 'play'} size="0.875rem" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[0.8125rem] leading-tight font-medium text-ink" title={label}>
          {label}
        </span>
        <div className="flex items-center gap-2">
          <div
            ref={track}
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(total)}
            aria-valuenow={Math.round(time)}
            aria-valuetext={`${formatDuration(time)} of ${formatDuration(total)}`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              seekFromPointer(e);
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && seekFromPointer(e)}
            onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
            onMouseDown={stopProp}
            style={{ touchAction: 'none' }}
            className="group relative flex h-4 min-w-0 flex-1 cursor-pointer items-center outline-none coarse:h-6"
          >
            <div className="h-1 w-full overflow-hidden rounded-full bg-paper-4">
              <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
            <div
              className="absolute size-2.5 -translate-x-1/2 rounded-full border border-accent-strong bg-paper group-focus-visible:ring-2 group-focus-visible:ring-accent/30"
              style={{ left: `${pct}%` }}
            />
          </div>
          <span className="shrink-0 text-[0.6875rem] tabular-nums text-ink-3">
            {formatDuration(time)} / {formatDuration(total)}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MediaImage                                                          */
/* ------------------------------------------------------------------ */

export function MediaImage({
  mediaId,
  alt,
  className,
  style,
  draggable,
}: {
  mediaId: Id | null | undefined;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  draggable?: boolean;
}) {
  const asset = useProject((s) => (mediaId ? s.manifest?.media[mediaId] : undefined));
  const url = useMediaUrl(asset ? mediaId : null);
  const [broken, setBroken] = useState(false);

  useEffect(() => setBroken(false), [url]);

  if (!asset || broken) {
    return (
      <div
        role="img"
        aria-label={alt || 'Image missing'}
        style={style}
        className={cx('flex min-h-12 min-w-12 items-center justify-center rounded-sm border border-line bg-paper-2 text-ink-3', className)}
      >
        <Icon name="image" size="1.25rem" />
      </div>
    );
  }
  if (!url) {
    const ratio = asset.width && asset.height ? `${asset.width} / ${asset.height}` : undefined;
    return <div aria-hidden style={{ aspectRatio: ratio, ...style }} className={cx('bg-paper-3', className)} />;
  }
  return <img src={url} alt={alt ?? ''} className={className} style={style} draggable={draggable} onError={() => setBroken(true)} />;
}
