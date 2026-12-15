import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { useEffect, useState } from 'react';
import { countWords, entityDisplay } from '@/core/richdoc';
import { getProject } from '@/core/store';

/**
 * How much of the bottom of the window the on-screen keyboard covers, in px.
 * Zero when there is no keyboard or when the browser resizes the page for it.
 */
export function useKeyboardInset(enabled: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!enabled || !vv) {
      setInset(0);
      return;
    }
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
        // Small differences are browser bars, not a keyboard; a pinch-zoomed page is not one either.
        setInset(covered > 80 && vv.scale < 1.05 ? covered : 0);
      });
    };
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', read);
      vv.removeEventListener('scroll', read);
    };
  }, [enabled]);
  return inset;
}

const leafText = (node: PMNode): string => {
  if (node.type.name === 'entityRef') return entityDisplay(getProject().entities[node.attrs.entityId], node.attrs.aliasId, node.attrs.fallback);
  if (node.type.name === 'hardBreak') return ' ';
  return '';
};

/** Words on the page and in the selection. The page total follows typing with a short delay. */
export function useWordCounts(editor: Editor): { total: number; selected: number | null } {
  const [total, setTotal] = useState(() => countWords(editor.state.doc.textBetween(0, editor.state.doc.content.size, ' ', leafText)));
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const recount = () => {
      timer = undefined;
      if (editor.isDestroyed) return;
      const doc = editor.state.doc;
      setTotal(countWords(doc.textBetween(0, doc.content.size, ' ', leafText)));
    };
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged && !timer) timer = setTimeout(recount, 250);
      const { from, to, empty } = editor.state.selection;
      setSelected(empty ? null : countWords(editor.state.doc.textBetween(from, to, ' ', leafText)));
    };
    recount();
    editor.on('transaction', onTransaction);
    return () => {
      if (timer) clearTimeout(timer);
      editor.off('transaction', onTransaction);
    };
  }, [editor]);

  return { total, selected };
}
