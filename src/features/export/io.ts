import { getMediaBlob, getProject } from '@/core/store';
import type { Id } from '@/core/types';
import { dataUrl, type ExportSource, type MediaBytes } from './model';

/**
 * Browser side of exporting: reading the project and its media, saving files,
 * printing. Serialisers stay pure; this file does the I/O around them.
 */

/** The open project as the serialisers read it. */
export function snapshot(): ExportSource {
  const s = getProject();
  if (!s.manifest) throw new Error('No project is open.');
  return { manifest: s.manifest, pages: s.pages, entities: s.entities, story: s.story };
}

// Media bytes never change for a given id, so they can be kept for the session.
const bytesCache = new Map<Id, Promise<Uint8Array | null>>();
const urlCache = new Map<Id, string>();

async function bytesOf(id: Id): Promise<Uint8Array | null> {
  let p = bytesCache.get(id);
  if (!p) {
    p = getMediaBlob(id).then(async (b) => (b ? new Uint8Array(await b.arrayBuffer()) : null));
    bytesCache.set(id, p);
    p.then((v) => v ?? bytesCache.delete(id)).catch(() => bytesCache.delete(id));
  }
  return p;
}

/** Load the bytes of media files. Missing files are skipped. */
export async function loadMedia(src: ExportSource, ids: Id[], onProgress?: (done: number, total: number) => void): Promise<MediaBytes> {
  const out: MediaBytes = {};
  let done = 0;
  for (const id of ids) {
    const asset = src.manifest.media[id];
    if (asset) {
      const bytes = await bytesOf(id);
      if (bytes) out[id] = { asset, bytes };
    }
    onProgress?.(++done, ids.length);
  }
  return out;
}

/** Data URLs for media files, for self-contained HTML. */
export async function loadMediaUrls(src: ExportSource, ids: Id[], onProgress?: (done: number, total: number) => void): Promise<Record<Id, string>> {
  const out: Record<Id, string> = {};
  const media = await loadMedia(src, ids, onProgress);
  for (const [id, { asset, bytes }] of Object.entries(media)) {
    let url = urlCache.get(id);
    if (!url) {
      url = dataUrl(asset.mime, bytes);
      urlCache.set(id, url);
    }
    out[id] = url;
  }
  return out;
}

/**
 * The app's @font-face rules with absolute URLs, so a separate document (the
 * print frame, the preview) can use the bundled fonts.
 */
let fontCssCache: string | null = null;
export function appFontFaceCss(): string {
  if (fontCssCache != null) return fontCssCache;
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // cross-origin sheet
    }
    const base = sheet.href ?? document.baseURI;
    const visit = (rs: CSSRuleList) => {
      for (const r of Array.from(rs)) {
        if (r instanceof CSSFontFaceRule) {
          rules.push(r.cssText.replace(/url\((['"]?)([^'")]+)\1\)/g, (_m, _q, u: string) => (u.startsWith('data:') ? `url("${u}")` : `url("${new URL(u, base).href}")`)));
        } else if ('cssRules' in r && (r as CSSGroupingRule).cssRules) visit((r as CSSGroupingRule).cssRules);
      }
    };
    visit(list);
  }
  fontCssCache = rules.join('\n');
  return fontCssCache;
}

/* ----------------------------- saving ------------------------------ */

export interface SaveType {
  description: string;
  mime: string;
  ext: string;
}

/**
 * Save a file the export builds. Where the browser offers a save dialog it is
 * shown first (while the click still counts as a user action), then the file
 * is built and written. Elsewhere the file is built and downloaded.
 * Resolves false when the user cancels.
 */
export async function saveExport(fileName: string, type: SaveType, build: () => Promise<Blob | string>): Promise<boolean> {
  const toBlob = async () => {
    const v = await build();
    return typeof v === 'string' ? new Blob([v], { type: `${type.mime};charset=utf-8` }) : v;
  };
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    let handle: FileSystemFileHandle;
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: type.description, accept: { [type.mime]: [`.${type.ext}`] } as Record<string, `.${string}`[]> }],
      });
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return false;
      // Some browsers refuse certain types in the picker; fall back to a download.
      downloadBlob(await toBlob(), fileName);
      return true;
    }
    const blob = await toBlob();
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
    return true;
  }
  downloadBlob(await toBlob(), fileName);
  return true;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ----------------------------- printing ---------------------------- */

/**
 * Print an HTML document from a hidden frame. Waits for fonts and images so
 * the first page doesn't print in a fallback face.
 */
export function printHtml(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // Off-screen rather than display:none, which some browsers refuse to print.
    Object.assign(frame.style, { position: 'fixed', left: '-10000px', top: '0', width: '1000px', height: '1000px', border: '0', opacity: '0', pointerEvents: 'none' });
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      setTimeout(() => frame.remove(), 1000);
    };
    frame.onload = async () => {
      try {
        const doc = frame.contentDocument!;
        const win = frame.contentWindow!;
        const imgs = Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise<void>((r) => ((img.onload = () => r()), (img.onerror = () => r())))));
        await Promise.race([Promise.all([doc.fonts?.ready, ...imgs]), new Promise((r) => setTimeout(r, 8000))]);
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        resolve();
        // Phones return from print() at once; keep the frame long enough to print.
        setTimeout(cleanup, 120_000);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
