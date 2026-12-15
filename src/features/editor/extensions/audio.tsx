import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { useProject } from '@/core/store';
import { AudioPlayer } from '@/features/media';

/** An audio file or recording placed in the page. Plays with the shared player. */
export const PoetAudio = Node.create({
  name: 'audio',
  group: 'block',
  atom: true,
  selectable: true,
  // Not draggable: a drag would fight with the player's own controls. Cut and paste moves it.
  draggable: false,

  addAttributes() {
    return {
      mediaId: { default: null, parseHTML: (el) => el.getAttribute('data-media-id'), renderHTML: (a) => ({ 'data-media-id': a.mediaId }) },
      title: { default: '', parseHTML: (el) => el.getAttribute('data-title') ?? '', renderHTML: (a) => (a.title ? { 'data-title': a.title } : {}) },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-media-id][data-poet-audio]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-poet-audio': '', class: 'poet-audio' }), node.attrs.title || 'Audio'];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AudioView, { className: 'poet-audio' });
  },
});

function AudioView({ node, selected }: ReactNodeViewProps) {
  const mediaId = node.attrs.mediaId as string | null;
  const title = (node.attrs.title as string) || '';
  const known = useProject((s) => (mediaId ? !!s.manifest?.media[mediaId] : false));
  return (
    <NodeViewWrapper className={`audio-inner${selected ? ' is-selected' : ''}`}>
      {known && mediaId ? <AudioPlayer mediaId={mediaId} title={title || undefined} /> : <div className="media-missing">Audio not found in this project</div>}
    </NodeViewWrapper>
  );
}
