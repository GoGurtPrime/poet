// Placeholder with the agreed signatures. Replaced by the media feature.
import type { CSSProperties } from 'react';
import type { Id, MediaAsset } from '@/core/types';

/** Open the system file chooser, store the chosen file in the project, return its record. Null if cancelled. */
export async function pickMedia(_kind: 'image' | 'audio'): Promise<MediaAsset | null> {
  return null;
}

/** Open the recorder dialog. Resolves with the stored recording, or null if cancelled. */
export async function recordAudio(): Promise<MediaAsset | null> {
  return null;
}

export function AudioPlayer(_props: { mediaId: Id; title?: string; className?: string }) {
  return null;
}

export function MediaImage(_props: { mediaId: Id | null | undefined; alt?: string; className?: string; style?: CSSProperties; draggable?: boolean }) {
  return null;
}
