# Project format

A Poet project is a folder of JSON files plus a `media/` folder. The same tree
is kept in IndexedDB for projects that live in the browser. Format version: 1.

```
MyProject/
  poet.json            manifest: name, type, layout, page order, media index, cover
  entities.json        array of Entity
  story.json           StoryGraph (branching projects)
  pages/<id>.json      one Page per file
  boards/<id>.json     one Board per file
  media/<id>.<ext>     images and audio, named by MediaAsset id
```

The TypeScript definitions in `src/core/types.ts` are the reference for every
record. Three rules hold throughout:

1. **Ids, not names.** Records refer to each other by `id`. A character's name
   is stored once, on the entity; text that mentions the character holds a
   reference to the id.
2. **`extensions` is preserved.** Any record may carry an `extensions` object
   keyed by namespace (`"game.subtitles"`, `"studio.vo"`, ...). Poet never
   reads or drops it. Outside tools and future features put their data there.
3. **Physical units.** Page geometry is in millimetres and type in points.

## Rich text

Page content is a ProseMirror/TipTap JSON document. The vocabulary below is
fixed; exporters and outside tools can rely on it. Attributes not listed are
not written. A `null` attribute means "inherit from the page layout".

### Block nodes

| type | attrs | content |
| --- | --- | --- |
| `doc` | | blocks |
| `paragraph` | `textAlign`: `left`·`center`·`right`·`justify`·null; `lineHeight`: number·null; `indent`: integer 0–8 (block indent steps of 1.5em); `firstLine`: `indent`·`none`·null; `spaceBeforePt`, `spaceAfterPt`: number·null | inline |
| `heading` | `level`: 1–4; `textAlign` | inline |
| `blockquote` | | blocks |
| `bulletList`, `orderedList` | `orderedList.start`: integer | `listItem`+ |
| `listItem` | | blocks |
| `horizontalRule` | | |
| `pageBreak` | | |
| `image` | `mediaId`; `alt`; `caption`; `widthPct`: 10–100 (of the text width); `align`: `left`·`center`·`right`·`float-left`·`float-right` | |
| `audio` | `mediaId`; `title` | |
| `columns` | `count`: 2·3 | `column`+ |
| `column` | | blocks |

### Inline nodes

| type | attrs |
| --- | --- |
| `text` | (`text`, `marks`) |
| `hardBreak` | |
| `footnote` | `id`; `text` (plain text of the note). Numbered in document order when shown. |
| `entityRef` | `entityId`; `aliasId`: id of one of the entity's aliases, or null for its name; `fallback`: the text shown when inserted, used only if the entity no longer exists |

### Marks

`bold`, `italic`, `underline`, `strike`, `superscript`, `subscript`,
`link` (`href`), `highlight` (`color`), and `textStyle` with:

| attr | meaning |
| --- | --- |
| `fontFamily` | id from `src/core/fonts.ts`, or null |
| `fontSizePt` | number, or null |
| `color` | CSS colour, or null |
| `letterSpacingEm` | number, or null |
| `smallCaps` | true, or null |

## Branching stories

`story.json` holds endings (the lanes), nodes, edges and variables. A node's
`script` is an ordered list of structured blocks rather than rich text:
dialogue lines, narration, directions, choices and embedded pages.

Every script block, and every choice option, has an `id` that is never reused.
A dialogue line's id is the key a game would use to look up its subtitle,
voice-over file or translation. A line refers to its speaker by entity id.
Conditions and effects are plain data over the story's variables, so a game
runtime can evaluate them without Poet.

The **Game script (JSON)** export writes this structure with entity names
resolved, which is the intended hand-off to an engine. Engine-specific data
(timings, audio cues, camera notes) belongs in `extensions` on the line, node
or edge it describes.
