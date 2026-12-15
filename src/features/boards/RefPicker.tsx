import { useMemo, useState } from 'react';
import { useProject } from '@/core/store';
import type { ProjectRef } from '@/core/types';
import { Dialog, Icon, TextInput } from '@/ui';
import { refCandidates } from './refs';

/** Choose a page, entity, board or story node to link to. */
export function RefPicker({ open, boardId, onClose, onPick }: { open: boolean; boardId: string; onClose(): void; onPick(ref: ProjectRef): void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Link to project item" width="28rem">
      {open && <PickerBody boardId={boardId} onPick={onPick} />}
    </Dialog>
  );
}

function PickerBody({ boardId, onPick }: { boardId: string; onPick(ref: ProjectRef): void }) {
  const [q, setQ] = useState('');
  // Read once when opened; the list does not need to follow edits made elsewhere meanwhile.
  const all = useMemo(() => refCandidates(useProject.getState(), boardId), [boardId]);
  const query = q.trim().toLowerCase();
  const shown = query ? all.filter((c) => c.title.toLowerCase().includes(query) || c.kindLabel.toLowerCase().includes(query)) : all;

  return (
    <div className="flex flex-col gap-2">
      <TextInput
        autoFocus
        value={q}
        placeholder="Search pages, entities, boards…"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && shown[0]) onPick(shown[0].ref);
        }}
      />
      <ul className="-mx-1 flex max-h-[50dvh] min-h-24 flex-col overflow-y-auto">
        {shown.length === 0 && <li className="px-2 py-6 text-center text-sm text-ink-3">{all.length ? 'Nothing matches.' : 'The project has nothing to link to yet.'}</li>}
        {shown.map((c) => (
          <li key={`${c.ref.kind}:${c.ref.id}`}>
            <button
              type="button"
              onClick={() => onPick(c.ref)}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper-3 coarse:py-2.5"
            >
              <Icon name={c.icon} className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 truncate">{c.title}</span>
              <span className="shrink-0 text-xs text-ink-3">{c.kindLabel}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
