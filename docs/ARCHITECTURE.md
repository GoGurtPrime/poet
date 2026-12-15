# Architecture

Poet is a client-only React app (Vite, TypeScript, Tailwind v4), installable as
a PWA. There is no server. A project is a folder of files (see `FORMAT.md`).

## Layout of the source

```
src/
  core/        data model, storage, the project store. No UI.
    types.ts        every record in a project
    store.ts        open project + workspace state, and every function that changes it
    project.ts      factories, load/save, file paths
    storage.ts      folder (File System Access) and browser (IndexedDB) backends, recent list
    richdoc.ts      read/rewrite rich text without an editor
    units.ts        page sizes, mm/pt, paperStyle()
    fonts.ts        bundled typefaces
    projectTypes.ts what each project type offers
    prefs.ts        per-browser preferences (tips, UI scale)
  ui/          shared controls and icons
  app/         shell: rail, panel, tabs, phone layout; registry of feature entry points
  features/    one folder per feature; each owns its files
```

## How features plug in

`src/app/registry.tsx` lazy-loads fixed entry points, all default exports:

| file | props | shown |
| --- | --- | --- |
| `features/home/Home.tsx` | – | when no project is open |
| `features/tour/Tour.tsx` | – | mounted in the workspace; shows itself when due |
| `features/pages/PagesPanel.tsx` | – | panel of the Pages tool |
| `features/editor/PageView.tsx` | `pageId` | tab kind `page` |
| `features/entities/EntitiesPanel.tsx` | – | panel of the Entities tool |
| `features/entities/EntityView.tsx` | `entityId` | tab kind `entity` |
| `features/boards/BoardsPanel.tsx` | – | panel of the Boards tool |
| `features/boards/BoardView.tsx` | `boardId` | tab kind `board` |
| `features/story/StoryPanel.tsx` | – | panel of the Story tool |
| `features/story/StoryView.tsx` | – | tab kind `story` |
| `features/story/NodeView.tsx` | `nodeId` | tab kind `node` |
| `features/search/SearchPanel.tsx` | – | panel of the Search tool |
| `features/export/ExportPanel.tsx` | – | panel of the Export tool |
| `features/export/ExportView.tsx` | – | tab kind `export` |
| `features/settings/SettingsView.tsx` | – | tab kind `settings` |

A panel fills a 18rem column (or the phone drawer); a view fills the main area.
Both are flex children: use `flex min-h-0 flex-1 flex-col` at the root and
scroll inside.

## State

Read with `useProject(selector)`; change only through the functions exported
by `core/store.ts` (`createPage`, `updateEntity`, `updateBoard`, `updateStory`,
`addMedia`, `openTab`, ...). They mark what changed and autosave ~0.7 s later,
one file per page/board. State is immutable (immer): never mutate what you
read; inside `updateX(id, draft => { ... })` callbacks mutate the draft.

Select narrowly (`useProject(s => s.pages[id]?.title)`) so typing in one place
does not re-render the rest. Don't return new objects/arrays from a selector
without `useShallow`.

Page content changed from outside an editor goes through `rewritePages`, which
bumps `pageRevs[id]`; the editor reloads when that number changes.

## Units and scaling

- App chrome: rem only, through Tailwind's scale. `prefs.uiScale` sets the root
  font size, so everything scales together.
- Page content: mm and pt, through the `--mm` / `--pt` variables that
  `paperStyle(layout, zoom)` sets on a `.paper` element. Write
  `calc(var(--pt) * 12)`, never px, inside a sheet. Zoom changes the variables.
- Boards and the story map are zoomable canvases with their own unitless
  coordinates; their chrome is still rem.

## Look

Paper and ink. Tokens are in `src/index.css`: surfaces `paper`…`paper-4`,
lines `line` / `line-strong`, text `ink` / `ink-2` / `ink-3`, emphasis
`accent` (soft red) with `accent-strong` / `accent-soft`, and `brown`, `ochre`,
`sage`, `slate`, `plum`. Serif for the interface (`font-serif`, the default).
Corners are small and rounded (`rounded-md` controls, `rounded-lg` cards,
`rounded-xl` dialogs). Thin borders; shadows only for sheets and popovers
(`shadow-sheet`, `shadow-pop`, `shadow-raised`).

## Phone layout

Below 768px the shell switches to a top bar, one view, and a bottom tool bar;
the panel becomes a drawer. Views must work at 360px wide:

- Use pointer events, not mouse events. Dragging surfaces set `touch-action`.
- Toolbars scroll horizontally or collapse into a menu; nothing overflows the
  viewport.
- Hit areas grow on touch through the `coarse:` variant (the shared controls
  already do this). No behaviour may depend on hover or right-click alone.
- Inspectors that sit beside a canvas on desktop become bottom sheets.
- `useIsMobile()` and `useIsTouch()` are in `@/ui`.

## Writing in the interface

Plain and direct, like a desktop tool. Name things for what they are. No
slogans, no exclamation marks, no selling. Sentence case everywhere.
