import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildBookHtml, buildBookPreview, buildCoverPreview, DEFAULT_BOOK_OPTIONS } from './book';
import { buildDocx, DEFAULT_DOCX_OPTIONS, hexColor } from './docx';
import { buildEpub, DEFAULT_EPUB_OPTIONS } from './epub';
import { assertWellFormed, makeMedia, makeSource, PNG_1PX } from './fixtures';
import { noteCollector, renderBlocks, type HtmlContext } from './html';
import { chaptersOf, dataUrl, esc, safeColor, safeFileName, usedMediaIds } from './model';
import { availableFormats } from './state';
import { buildDialogueCsv, buildGameScript, buildScriptHtml, csvCell, describeCondition, orderedNodes } from './story';
import { buildMarkdown, buildMarkdownZip, buildPlainText, DEFAULT_TEXT_OPTIONS } from './text';

const now = new Date('2026-02-03T04:05:06.789Z');
const unzip = async (b: Blob) => JSZip.loadAsync(await b.arrayBuffer());

describe('model', () => {
  it('groups pages into chapters and skips excluded pages', () => {
    const ch = chaptersOf(makeSource());
    expect(ch.map((c) => c.page.id)).toEqual(['pg_1', 'pg_3']);
    expect(ch[0].sections.map((p) => p.id)).toEqual(['pg_2']);
    expect(ch.map((c) => c.number)).toEqual([1, 2]);
  });

  it('makes leading sections a chapter of their own', () => {
    const src = makeSource();
    src.manifest.pageOrder = ['pg_2', 'pg_1'];
    expect(chaptersOf(src).map((c) => c.page.id)).toEqual(['pg_2', 'pg_1']);
  });

  it('makes safe file names', () => {
    expect(safeFileName('My: Book?', 'pdf')).toBe('My Book.pdf');
    expect(safeFileName('  ...  ', 'txt')).toBe('Untitled.txt');
    expect(safeFileName('a/b\\c*d', 'zip')).toBe('abcd.zip');
  });

  it('escapes and validates', () => {
    expect(esc('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    expect(esc('a\u0001b')).toBe('ab');
    expect(safeColor('#fff')).toBe('#fff');
    expect(safeColor('rgb(1, 2, 3)')).toBe('rgb(1, 2, 3)');
    expect(safeColor('red;background:url(x)')).toBeNull();
    expect(dataUrl('image/png', new Uint8Array([1, 2, 3]))).toBe('data:image/png;base64,AQID');
  });

  it('lists media used by exported pages and the cover', () => {
    expect(usedMediaIds(makeSource()).sort()).toEqual(['md_img', 'md_snd']);
  });
});

describe('html', () => {
  const ctx = (notes = noteCollector('t-')): HtmlContext => {
    const src = makeSource();
    return { entities: src.entities, media: src.manifest.media, mediaSrc: (id) => `m/${id}`, addNote: notes.add, indentCss: '1em', audio: 'player' };
  };

  it('renders marks, entity names and footnotes in order', () => {
    const notes = noteCollector('t-');
    const html = renderBlocks(makeSource().pages.pg_1.content.content, ctx(notes));
    expect(html).toContain('<strong>dark</strong>');
    expect(html).toContain('<a href="https://example.com/?a=1&amp;b=2"><em>stormy</em></a>');
    expect(html).toContain('Ada met Ada Lovelace at the inn.');
    expect(html).toContain('href="#t-note-1"');
    expect(notes.notes).toHaveLength(1);
    expect(notes.notes[0].text).toBe('A note with <tags> & "quotes".');
    expect(html).toContain('text-align:center;line-height:2;margin-left:3em;text-indent:0;margin-top:6pt');
    expect(html).toContain('font-variant:small-caps');
    expect(html).toContain('font-size:14pt');
    expect(html).toContain('letter-spacing:0.1em');
    expect(html).toContain('<h2 class="h">A heading</h2>');
    expect(html).toContain('<ol start="3">');
    expect(html).toContain('<img src="m/md_img" alt="A dot" width="1" height="1"/>');
    expect(html).toContain('float:right');
    expect(html).toContain('<figcaption>Figure 1</figcaption>');
    expect(html).toContain('<audio controls="controls"');
    expect(html).toContain('<div class="page-break"></div>');
    expect(html).toContain('repeat(2,');
    expect(html).toContain('<sub>2</sub>');
    expect(html).toContain('<sup>2</sup>');
    expect(html).toContain('<mark style="background-color:#ffff00">');
    expect(html).toContain('<s> gone</s>');
    expect(html).toContain('<u> under</u>');
    expect(html).toContain('<br/>');
    assertWellFormed(`<div>${html}</div>`);
  });

  it('drops unsafe links', () => {
    const html = renderBlocks([{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }], ctx());
    expect(html).not.toContain('javascript');
  });
});

describe('book', () => {
  it('builds a complete printable book', () => {
    const src = makeSource();
    const html = buildBookHtml(src, DEFAULT_BOOK_OPTIONS, { mode: 'print', mediaSrc: { md_img: 'data:image/png;base64,AAA' } });
    expect(html).toContain('@page { size: 148mm 210mm; margin: 20mm 18mm 22mm 18mm;');
    expect(html).toContain('counter(page)');
    expect(html).toContain('break-before: right');
    expect(html).toContain('class="cover cover-front has-image"');
    expect(html).toContain('background-color:#223344');
    expect(html).toContain('class="cover cover-back"');
    expect(html).toContain('<p>First para.</p><p>Second para.</p>');
    expect(html).toContain('class="front title-page"');
    expect(html).toContain('All rights reserved.');
    expect(html).toContain('<h2 class="toc-head">Contents</h2>');
    expect(html).toContain('The &lt;Beginning&gt; &amp; more');
    expect(html).toContain('<p class="chapter-label">Chapter 1</p>');
    // A generic title shows once, as the label.
    expect(html).toContain('<h1 class="chapter-title">Chapter 2</h1>');
    expect(html).toContain('⁂');
    expect(html).not.toContain('DO NOT EXPORT');
    expect(html).toContain('class="chapter-notes"');
    expect(html).toContain('id="c1-note-2"'); // second note of chapter 1
    expect(html).toContain('id="c2-note-1"'); // numbering restarts
    // Page-level overrides: type on the page, size through a named page.
    expect(html).toContain('font-size:14pt');
    expect(html).toMatch(/@page p-pg_3 \{ size: 200mm 210mm;/);
    expect(html).toContain('page:p-pg_3');
    assertWellFormed(html);
  });

  it('honours options', () => {
    const src = makeSource();
    const html = buildBookHtml(
      src,
      { ...DEFAULT_BOOK_OPTIONS, covers: false, titlePage: false, copyright: false, contents: false, pageNumbers: false, rightHandChapters: false, footnotes: 'book', sections: 'titles', numberChapters: false },
      { mode: 'file', mediaSrc: { md_snd: 'data:audio/mpeg;base64,AQID' } },
    );
    expect(html).not.toContain('class="cover cover-front');
    expect(html).not.toContain('class="front title-page"');
    expect(html).not.toContain('<h2 class="toc-head">');
    expect(html).not.toContain('counter(page)');
    expect(html).not.toContain('<p class="chapter-label">');
    expect(html).toContain('<h2 class="section-title">Scene two</h2>');
    expect(html).toContain('id="notes"');
    expect(html).toContain('id="bn-note-3"'); // numbered through the book
    expect(html).toContain('<audio'); // file mode keeps players
    assertWellFormed(html);
  });

  it('builds a paged preview and a cover preview', () => {
    const src = makeSource();
    const pv = buildBookPreview(src, DEFAULT_BOOK_OPTIONS, { mode: 'preview', mediaSrc: {} });
    expect(pv.pages).toBeGreaterThan(4);
    expect(pv.widthMm).toBeCloseTo(2 * 148 + 12);
    expect(pv.html).toContain('class="spread"');
    assertWellFormed(pv.html);
    const cv = buildCoverPreview(src, { mediaSrc: {} });
    expect(cv.html).toContain('cover-back');
    expect(cv.html).toContain('cover-front');
  });
});

describe('epub', () => {
  it('writes a valid package', async () => {
    const src = makeSource();
    const blob = await buildEpub(src, DEFAULT_EPUB_OPTIONS, makeMedia(src), now);
    const raw = new Uint8Array(await blob.arrayBuffer());
    // First local file header: "mimetype", stored (method 0), content right after.
    expect(raw[8] | (raw[9] << 8)).toBe(0);
    expect(new TextDecoder().decode(raw.slice(30, 38))).toBe('mimetype');
    expect(new TextDecoder().decode(raw.slice(38, 58))).toBe('application/epub+zip');

    const zip = await unzip(blob);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    const container = await zip.file('META-INF/container.xml')!.async('string');
    expect(container).toContain('OEBPS/content.opf');
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    assertWellFormed(opf);
    expect(opf).toContain('<dc:title>My: Book?</dc:title>');
    expect(opf).toContain('<meta property="dcterms:modified">2026-02-03T04:05:06Z</meta>');
    expect(opf).toContain('properties="nav"');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('media-type="audio/mpeg"');
    expect(opf).toMatch(/<itemref idref="cover"\/>[\s\S]*<itemref idref="ch1"\/>[\s\S]*<itemref idref="ch2"\/>/);
    // Every manifest item exists in the package.
    for (const [, href] of opf.matchAll(/href="([^"]+)"/g)) expect(zip.file(`OEBPS/${href}`), href).toBeTruthy();

    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    assertWellFormed(nav);
    expect(nav).toContain('epub:type="toc"');
    const ch1 = await zip.file('OEBPS/chapter-001.xhtml')!.async('string');
    assertWellFormed(ch1);
    expect(ch1).toContain('epub:type="noteref"');
    expect(ch1).toContain('epub:type="footnote"');
    expect(ch1).toContain('src="media/md_img.png"');
    expect(ch1).not.toContain('DO NOT EXPORT');
    expect(zip.file('OEBPS/chapter-003.xhtml')).toBeNull();
    assertWellFormed(await zip.file('OEBPS/cover.xhtml')!.async('string'));
  });
});

describe('markdown and text', () => {
  it('writes markdown', () => {
    const md = buildMarkdown(makeSource(), DEFAULT_TEXT_OPTIONS);
    expect(md.startsWith('---\ntitle: "My: Book?"')).toBe(true);
    expect(md).toContain('# The \\<Beginning\\> & more');
    expect(md).toContain('It was **dark** and [*stormy*](https://example.com/?a=1&b=2).');
    expect(md).toContain('Ada met Ada Lovelace at the inn.[^1]');
    expect(md).toContain('[^1]: A note with \\<tags\\> & "quotes".');
    expect(md).toContain('## A heading');
    expect(md).toContain('- one\n- two');
    expect(md).toContain('3. three');
    expect(md).toContain('> Quoted');
    expect(md).toContain('*[Image: Figure 1]*');
    expect(md).toContain('[^2]'); // unique across the file
    expect(md).toContain('~~gone~~');
    expect(md).not.toContain('DO NOT EXPORT');
  });

  it('writes a markdown zip with media', async () => {
    const src = makeSource();
    const zip = await unzip(await buildMarkdownZip(src, DEFAULT_TEXT_OPTIONS, makeMedia(src)));
    const names = Object.keys(zip.files);
    expect(names).toContain('README.md');
    expect(names.some((n) => /^01-the-beginning-more\.md$/.test(n))).toBe(true);
    const ch = await zip.file(names.find((n) => n.startsWith('01-'))!)!.async('string');
    const img = /!\[A dot\]\((media\/[^)]+)\)/.exec(ch)?.[1];
    expect(img).toBeTruthy();
    expect(zip.file(img!)).toBeTruthy();
  });

  it('writes plain text', () => {
    const txt = buildPlainText(makeSource(), DEFAULT_TEXT_OPTIONS);
    expect(txt).toContain('MY: BOOK?');
    expect(txt).toContain('It was dark and stormy.');
    expect(txt).toContain('at the inn.[1]');
    expect(txt).toContain('[1] A note with <tags> & "quotes".');
    expect(txt).toContain('[1] Third note'); // restarts per chapter
    expect(txt).not.toContain('**');
  });
});

describe('docx', () => {
  it('writes a Word package', async () => {
    const src = makeSource();
    const zip = await unzip(await buildDocx(src, DEFAULT_DOCX_OPTIONS, makeMedia(src), now));
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/footnotes.xml', 'word/settings.xml', 'word/footer1.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml', 'word/media/image1.png']) {
      expect(zip.file(part), part).toBeTruthy();
    }
    const doc = await zip.file('word/document.xml')!.async('string');
    for (const part of ['word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/footnotes.xml', 'word/_rels/document.xml.rels', '[Content_Types].xml']) assertWellFormed(await zip.file(part)!.async('string'));
    expect(doc).toContain('<w:pStyle w:val="Heading1"/>');
    expect(doc).toContain('<w:b/>');
    expect(doc).toContain('<w:footnoteReference w:id="1"/>');
    expect(doc).toContain('<w:jc w:val="center"/>');
    expect(doc).toContain('<w:br w:type="page"/>');
    expect(doc).toContain('<w:numId w:val="1"/>');
    expect(doc).toContain('w:hyperlink r:id=');
    expect(doc).toContain('<w:smallCaps/>');
    expect(doc).toContain('<w:color w:val="FF0000"/>');
    expect(doc).toContain('<w:vertAlign w:val="subscript"/>');
    expect(doc).toContain('>Ada Lovelace<');
    expect(doc).toContain('<a:blip r:embed=');
    expect(doc).not.toContain('DO NOT EXPORT');
    const notes = await zip.file('word/footnotes.xml')!.async('string');
    expect(notes).toContain('A note with &lt;tags&gt; &amp; &quot;quotes&quot;.');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(rels).toContain('TargetMode="External"');
    expect(rels).toContain('https://example.com/?a=1&amp;b=2');
  });

  it('converts colours', () => {
    expect(hexColor('#abc')).toBe('AABBCC');
    expect(hexColor('rgb(255, 0, 16)')).toBe('FF0010');
    expect(hexColor('red')).toBeNull();
  });
});

describe('story', () => {
  it('writes the game script', () => {
    const src = makeSource();
    const gs = buildGameScript(src, now);
    expect(gs.format).toBe('poet-game-script');
    expect(gs.version).toBe(1);
    expect(gs.startNodeId).toBe('nd_start');
    expect(gs.entities).toContainEqual({ id: 'en_ada', kind: 'character', name: 'Ada Lovelace' });
    const start = gs.nodes[0];
    expect(start.location).toEqual({ id: 'en_inn', name: 'The Inn' });
    expect(start.extensions).toEqual({ 'studio.vo': { take: 3 } });
    expect(start.exits).toEqual(['ed_1', 'ed_2']);
    expect(start.script[0]).toMatchObject({ id: 'ln_1', type: 'line', speakerId: 'en_ada', speaker: 'Ada Lovelace', direction: 'whispering' });
    expect(start.script[1]).toMatchObject({ speakerId: null, speaker: 'Guard #2' });
    const choice = start.script.find((b) => b.type === 'choice')!;
    expect(choice).toMatchObject({ extensions: { 'game.ui': { style: 'wheel' } } });
    if (choice.type === 'choice') {
      expect(choice.options[0]).toMatchObject({ edgeId: 'ed_1', targetNodeId: 'nd_a', effects: [{ variableId: 'v_gold', op: 'add', value: 5 }] });
      expect(choice.options[1].condition).toMatchObject({ op: 'all' });
    }
    expect(start.script.find((b) => b.type === 'page')).toMatchObject({ pageId: 'pg_2', title: 'Scene two', text: 'Second scene.' });
    expect(gs.edges[1]).toMatchObject({ extensions: { 'game.camera': 'pan' }, toTitle: 'Bad end' });
    expect(JSON.parse(JSON.stringify(gs))).toEqual(gs);
  });

  it('writes dialogue CSV', () => {
    const csv = buildDialogueCsv(makeSource());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('line id,type,node id,node title,speaker,direction,text');
    expect(lines[1]).toBe('ln_1,line,nd_start,Opening,Ada Lovelace,whispering,"Hello, ""world"", again"');
    expect(csv).toContain('ln_2,line,nd_start,Opening,Guard #2,,"Halt!\nWho goes there?"');
    expect(csv).toContain('op_2,option,nd_start,Opening,,,Go right');
    expect(csvCell(' x')).toBe('" x"');
  });

  it('writes a readable script', () => {
    const src = makeSource();
    const html = buildScriptHtml(src);
    expect(html).toContain('OPENING');
    expect(html).toContain('ADA LOVELACE');
    expect(html).toContain('(whispering)');
    expect(html).toContain('href="#n-nd_a"');
    expect(html).toContain('[if hasKey]');
    expect(html).toContain('gold &gt;= 3 and not hasKey');
    expect(html).toContain('gold += 5');
    expect(html).toContain('closes Bad');
    expect(html).toContain('Second scene.');
    assertWellFormed(html);
    expect(describeCondition({ op: '!=', variableId: 'v_gold', value: 2 }, src.story!)).toBe('gold != 2');
    expect(orderedNodes(src.story!).map((n) => n.id)).toEqual(['nd_start', 'nd_a', 'nd_b']);
  });
});

describe('formats', () => {
  it('offers formats that fit the project', () => {
    const ids = (t: Parameters<typeof availableFormats>[0], s: boolean) => availableFormats(t, s).map((f) => f.id);
    expect(ids('novel', false)).toEqual(['book', 'cover', 'epub', 'docx', 'markdown', 'text', 'archive']);
    expect(ids('branching', true).slice(0, 3)).toEqual(['game-json', 'dialogue-csv', 'script']);
    expect(ids('pages', false)).not.toContain('game-json');
    expect(ids('scratch', false)).toContain('archive');
  });
});

describe('fixture', () => {
  it('is a real png', () => {
    expect(PNG_1PX[1]).toBe(0x50);
  });
});
