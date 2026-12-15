import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { addMedia, getProject } from '@/core/store';
import type { MediaAsset } from '@/core/types';
import { PX_PER_MM, resolveLayout } from '@/core/units';
import { toast, toastError } from '@/ui';
import { clamp, fileTitle } from '../docUtils';

/** Width for a newly placed image: its natural size, up to the full text width. */
function naturalWidthPct(asset: MediaAsset, pageId: string | null): number {
  const s = getProject();
  if (!asset.width || !s.manifest) return 100;
  const layout = resolveLayout(s.manifest.layout, pageId ? s.pages[pageId]?.layout : undefined);
  const textWidthPx = (layout.widthMm - layout.marginMm.left - layout.marginMm.right) * PX_PER_MM;
  if (textWidthPx <= 0) return 100;
  return clamp(Math.round((asset.width / textWidthPx) * 100), 20, 100);
}

/** The document node for a stored media asset, or null if it is not something a page can hold. */
export function mediaNode(asset: MediaAsset, pageId: string | null) {
  if (asset.kind === 'image') return { type: 'image', attrs: { mediaId: asset.id, alt: '', caption: '', widthPct: naturalWidthPct(asset, pageId), align: 'center' } };
  if (asset.kind === 'audio') return { type: 'audio', attrs: { mediaId: asset.id, title: fileTitle(asset.name) } };
  return null;
}

/** Place stored media at the selection, or at `pos`. */
export function insertMedia(editor: Editor, assets: MediaAsset[], pageId: string | null, pos?: number): boolean {
  const nodes = assets.map((a) => mediaNode(a, pageId)).filter((n) => n !== null);
  if (!nodes.length) return false;
  if (pos != null) return editor.chain().focus().insertContentAt(pos, nodes).run();
  return editor.chain().focus().insertContent(nodes).run();
}

const isMediaFile = (f: File) => f.type.startsWith('image/') || f.type.startsWith('audio/');

async function storeAndInsert(editor: Editor, files: File[], pageId: string | null, pos?: number) {
  try {
    const assets: MediaAsset[] = [];
    for (const file of files) assets.push(await addMedia(file, file.name || (file.type.startsWith('image/') ? 'Pasted image' : 'Audio')));
    if (editor.isDestroyed) return;
    const at = pos != null ? Math.min(pos, editor.state.doc.content.size) : undefined;
    insertMedia(editor, assets, pageId, at);
  } catch (err) {
    toastError(err);
  }
}

/** Accept image and audio files that are pasted or dropped onto the page. */
export const MediaFiles = Extension.create<{ pageId: string | null }>({
  name: 'mediaFiles',

  addOptions() {
    return { pageId: null };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    const pageId = this.options.pageId;
    return [
      new Plugin({
        key: new PluginKey('mediaFiles'),
        props: {
          handlePaste: (_view, event) => {
            const data = event.clipboardData;
            if (!data || !data.files.length) return false;
            // Word and browsers put a picture of the text next to the text itself; prefer the text.
            if (data.getData('text/html') || data.getData('text/plain')) return false;
            const files = [...data.files];
            const media = files.filter(isMediaFile);
            if (!media.length) return false;
            event.preventDefault();
            void storeAndInsert(editor, media, pageId);
            return true;
          },
          handleDrop: (view, event) => {
            const files = [...(event.dataTransfer?.files ?? [])];
            if (!files.length) return false;
            const media = files.filter(isMediaFile);
            event.preventDefault();
            if (!media.length) {
              toast('Only images and audio can be placed on a page.');
              return true;
            }
            const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
            void storeAndInsert(editor, media, pageId, pos);
            return true;
          },
        },
      }),
    ];
  },
});
