import { createBoard, deleteBoard, getProject, openTab, updateBoard, useProject } from '@/core/store';
import type { Id } from '@/core/types';
import { EmptyState, Icon, IconButton, Menu, PanelHeader, confirm, cx, prompt, type MenuItem } from '@/ui';
import { useShallow } from 'zustand/react/shallow';

/** Side panel of the Boards tool: the project's thought boards. */
export default function BoardsPanel() {
  const rows = useProject(
    useShallow((s) =>
      Object.values(s.boards)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name))
        .map((b) => `${b.id}\u0000${b.name}\u0000${b.items.length}`),
    ),
  );
  const activeTabId = useProject((s) => s.activeTabId);

  const add = () => {
    const b = createBoard();
    openTab('board', b.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Boards">
        <IconButton icon="plus" label="New board" onClick={add} />
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {rows.length === 0 ? (
          <EmptyState icon="boards" title="No boards" action={<button type="button" className="text-sm text-accent-strong underline underline-offset-2" onClick={add}>New board</button>}>
            A board is a surface for notes, sketches, images and recordings.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-px">
            {rows.map((row) => {
              const [id, name, count] = row.split('\u0000');
              return <BoardRow key={id} id={id} name={name} count={Number(count)} active={activeTabId === `board:${id}`} />;
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function BoardRow({ id, name, count, active }: { id: Id; name: string; count: number; active: boolean }) {
  const rename = async () => {
    const next = await prompt({ title: 'Rename board', initial: name, confirmLabel: 'Rename' });
    if (next != null && next.trim()) updateBoard(id, (b) => void (b.name = next.trim()));
  };
  const duplicate = () => {
    const src = getProject().boards[id];
    if (!src) return;
    const copy = createBoard(`${src.name} (copy)`);
    updateBoard(copy.id, (b) => {
      b.items = src.items as typeof b.items;
      b.strokes = src.strokes as typeof b.strokes;
      b.connectors = src.connectors as typeof b.connectors;
      b.view = { ...src.view };
      if (src.extensions) b.extensions = src.extensions as typeof b.extensions;
    });
    openTab('board', copy.id);
  };
  const remove = async () => {
    const ok = await confirm({
      title: 'Delete board',
      message: `Delete "${name}" and everything on it? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) deleteBoard(id);
  };
  const items: MenuItem[] = [
    { label: 'Rename', icon: 'edit', onSelect: () => void rename() },
    { label: 'Duplicate', icon: 'copy', onSelect: duplicate },
    { label: 'Delete', icon: 'trash', danger: true, separated: true, onSelect: () => void remove() },
  ];
  return (
    <li
      className={cx(
        'group flex items-center gap-1 rounded-md pr-1 transition-colors',
        active ? 'bg-paper text-ink shadow-raised' : 'text-ink-2 hover:bg-paper-3 hover:text-ink',
      )}
    >
      <button
        type="button"
        onClick={() => openTab('board', id)}
        onDoubleClick={() => void rename()}
        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left text-sm coarse:py-2.5"
      >
        <Icon name="boards" className={active ? 'text-accent' : 'text-ink-3'} />
        <span className="min-w-0 flex-1 truncate">{name || 'Board'}</span>
        <span className="shrink-0 text-xs text-ink-3 tabular-nums" title={`${count} ${count === 1 ? 'item' : 'items'}`}>
          {count}
        </span>
      </button>
      <Menu items={items} align="end">
        {(p) => (
          <IconButton
            {...p}
            icon="more"
            label={`Actions for ${name}`}
            size="sm"
            className="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:aria-expanded:opacity-100"
          />
        )}
      </Menu>
    </li>
  );
}
