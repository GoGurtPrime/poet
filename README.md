# Poet

A writing tool for structured text: novels, branching stories, plain pages and
notes. It runs in the browser, works offline, and can be installed as an app.
Projects are ordinary folders of files on your computer, or can be kept in the
browser's own storage.

## Project types

- **Novel** – chapters and nested scenes in an outline you can reorder.
  Characters, places and other named things are entities: the text refers to
  them, so renaming one renames every mention. Footnotes, thought boards, and
  export as a book with covers.
- **Branching story** – for stories with decisions and several endings, such as
  a game. You set the number of endings; the story map draws one lane per
  ending, all starting together and diverging. Scenes hold dialogue, narration
  and choices; conditions and variables decide which paths are open. You can
  play a story through to check it.
- **Pages** – an ordered set of pages with the typography and layout tools.
- **Scratch pad** – boards for notes, drawings, images and audio recordings,
  with pages for longer notes.

Every page in every project type has the same editor: fonts, sizes in points,
spacing, alignment, columns, images, audio notes (recorded or uploaded),
footnotes and page layout in real paper sizes.

## Demo project

The start screen offers a demo, *The Bell of Nine Tides*: a branching story
with four endings, about thirty story nodes, a cast of characters, places and
factions, in-world books and letters, illustrations and three thought boards.
It is built from `src/features/demo/` the first time it is opened and then
kept in the browser like any other project.

## Export

Book for print or PDF, EPUB, Word, Markdown, plain text and a project archive.
Branching stories also export a game script as JSON and a dialogue sheet as
CSV. See `docs/FORMAT.md` for the project format and how other tools can read
it or attach their own data to it.

## Browsers

Opening and saving projects as folders needs a Chromium-based desktop browser
(Chrome, Edge, Brave, Arc). In Firefox, Safari and on phones, projects are kept
in the browser's storage; export a project archive to back one up or move it.

## Development

```
npm install
npm run dev
```

- `docs/ARCHITECTURE.md` – how the source is organised
- `docs/FORMAT.md` – the project file format
- `docs/DEPLOY.md` – deploying to GitHub Pages or any static host
