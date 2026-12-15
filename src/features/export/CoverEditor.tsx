import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { updateManifest, useProject } from '@/core/store';
import type { Cover, Id } from '@/core/types';
import { pickMedia } from '@/features/media';
import { Button, Field, TextArea, TextInput, toastError } from '@/ui';
import { buildCoverPreview, type BookPreview } from './book';
import { appFontFaceCss, loadMediaUrls, snapshot } from './io';
import { ScaledFrame, Section } from './parts';

function setCover<K extends keyof Cover>(key: K, value: Cover[K]) {
  updateManifest((m) => {
    m.cover[key] = value as never;
  });
}

const HEX = /^#[0-9a-f]{6}$/i;

function ColorField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <Field label={label}>
      <span className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={HEX.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          className="h-8.5 w-11 shrink-0 cursor-pointer rounded-md border border-line-strong bg-paper p-0.5 coarse:h-10"
        />
        <TextInput
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() && text !== value && onChange(text.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="font-mono"
        />
      </span>
    </Field>
  );
}

/** Edit the cover fields of the manifest, with a live front and back preview. */
export default function CoverEditor() {
  const cover = useProject((s) => s.manifest?.cover);
  const { name, author, layout, media } = useProject(
    useShallow((s) => ({ name: s.manifest?.name ?? '', author: s.manifest?.author ?? '', layout: s.manifest?.layout, media: s.manifest?.media })),
  );
  const [preview, setPreview] = useState<BookPreview | null>(null);

  const imageId: Id | null = cover?.imageMediaId && media?.[cover.imageMediaId] ? cover.imageMediaId : null;

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const src = snapshot();
        const urls = imageId ? await loadMediaUrls(src, [imageId]) : {};
        if (live) setPreview(buildCoverPreview(src, { mediaSrc: urls, fontFaceCss: appFontFaceCss() }));
      } catch (err) {
        if (live) toastError(err);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [cover, layout, name, author, imageId]);

  if (!cover) return null;

  const chooseImage = async () => {
    try {
      const asset = await pickMedia('image');
      if (asset) setCover('imageMediaId', asset.id);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Section title="Text">
          <Field label="Title">
            <TextInput value={cover.title} placeholder={name} onChange={(e) => setCover('title', e.target.value)} />
          </Field>
          <Field label="Subtitle">
            <TextInput value={cover.subtitle} onChange={(e) => setCover('subtitle', e.target.value)} />
          </Field>
          <Field label="Author">
            <TextInput value={cover.author} placeholder={author} onChange={(e) => setCover('author', e.target.value)} />
          </Field>
          <Field label="Back cover text" hint="Leave a blank line between paragraphs.">
            <TextArea rows={6} value={cover.blurb} onChange={(e) => setCover('blurb', e.target.value)} />
          </Field>
        </Section>
        <Section title="Image and colours">
          <div className="flex flex-wrap items-center gap-2">
            <Button icon="image" onClick={chooseImage}>
              {imageId ? 'Replace image' : 'Choose image'}
            </Button>
            {imageId && (
              <Button variant="ghost" onClick={() => setCover('imageMediaId', null)}>
                Remove image
              </Button>
            )}
          </div>
          {imageId && <p className="truncate text-xs text-ink-3">{media?.[imageId]?.name}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ColorField label="Background" value={cover.background} onChange={(v) => setCover('background', v)} />
            <ColorField label="Text" value={cover.foreground} onChange={(v) => setCover('foreground', v)} />
          </div>
        </Section>
      </div>
      <div className="min-w-0">
        <p className="mb-2 text-[0.8125rem] font-medium text-ink-2">Back and front</p>
        <div className="rounded-lg border border-line bg-paper-3/60 p-2">
          {preview ? (
            <ScaledFrame title="Cover preview" html={preview.html} widthMm={preview.widthMm} heightMm={preview.heightMm} />
          ) : (
            <div className="aspect-[3/2] w-full" />
          )}
        </div>
        {layout && (
          <p className="mt-2 text-xs text-ink-3">
            Drawn at the book's page size, {Math.round(layout.widthMm)} × {Math.round(layout.heightMm)} mm.
          </p>
        )}
      </div>
    </div>
  );
}
