import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { buildMatcher, replaceText } from '@/core/richdoc';
import { PROJECT_TYPES } from '@/core/projectTypes';
import { openTab, rewritePages, updateBoard, updateStory, useProject } from '@/core/store';
import { Button, Checkbox, EmptyState, Icon, PanelHeader, TextInput, confirm, toast, useIsTouch, type IconName } from '@/ui';
import { MAX_GROUPS, emptyResult, replaceInBoard, replaceInStory, runSearch, type Group, type SearchScope } from './logic';

const KIND_ICON: Record<Group['kind'], IconName> = { page: 'pages', entity: 'entities', node: 'dialog', board: 'boards' };
const KIND_TAB = { page: 'page', entity: 'entity', node: 'node', board: 'board' } as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function SearchPanel() {
  const type = useProject((s) => s.manifest?.type ?? 'novel');
  const hasStory = useProject((s) => !!s.story);
  const pages = useProject((s) => s.pages);
  const order = useProject((s) => s.manifest?.pageOrder);
  const entities = useProject((s) => s.entities);
  const story = useProject((s) => s.story);
  const boards = useProject((s) => s.boards);
  const touch = useIsTouch();

  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [want, setWant] = useState<SearchScope>({ pages: true, entities: true, story: true, boards: true });

  const tools = PROJECT_TYPES[type].tools;
  const available: SearchScope = { pages: true, entities: tools.includes('entities'), story: hasStory, boards: tools.includes('boards') };
  const scope: SearchScope = {
    pages: want.pages && available.pages,
    entities: want.entities && available.entities,
    story: want.story && available.story,
    boards: want.boards && available.boards,
  };

  // Wait for a pause in typing, then search off a deferred copy of the project.
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 180);
    return () => clearTimeout(t);
  }, [query]);
  const dPages = useDeferredValue(pages);
  const dEntities = useDeferredValue(entities);
  const dStory = useDeferredValue(story);
  const dBoards = useDeferredValue(boards);

  const result = useMemo(
    () => (debounced ? runSearch({ pages: dPages, order: order ?? [], entities: dEntities, story: dStory, boards: dBoards }, debounced, { matchCase, wholeWord }, scope) : emptyResult()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debounced, matchCase, wholeWord, scope.pages, scope.entities, scope.story, scope.boards, dPages, order, dEntities, dStory, dBoards],
  );

  const replaceCount = (scope.pages ? result.replaceable.pages : 0) + (scope.story ? result.replaceable.script : 0) + (scope.boards ? result.replaceable.boards : 0);
  const stale = query !== debounced;

  const replaceAll = async () => {
    const matcher = () => buildMatcher(debounced, { matchCase, wholeWord });
    if (!matcher() || replaceCount === 0) return;
    const parts = [
      scope.pages && result.replaceable.pages ? `${plural(result.replaceable.pages, 'match', 'matches')} in pages` : '',
      scope.story && result.replaceable.script ? `${plural(result.replaceable.script, 'match', 'matches')} in story scripts` : '',
      scope.boards && result.replaceable.boards ? `${plural(result.replaceable.boards, 'match', 'matches')} on boards` : '',
    ].filter(Boolean);
    const ok = await confirm({
      title: `Replace ${plural(replaceCount, 'match', 'matches')}?`,
      message: `“${debounced}” becomes ${replacement ? `“${replacement}”` : 'nothing'}: ${parts.join(', ')}. This cannot be undone.`,
      confirmLabel: 'Replace all',
      danger: true,
    });
    if (!ok) return;
    let n = 0;
    if (scope.pages) {
      const m = matcher()!;
      rewritePages((doc) => {
        const r = replaceText(doc, m, replacement);
        n += r.count;
        return r.count ? r.doc : null;
      });
    }
    if (scope.story && useProject.getState().story) {
      const m = matcher()!;
      updateStory((g) => void (n += replaceInStory(g as any, m, replacement)));
    }
    if (scope.boards) {
      for (const g of result.groups) {
        if (g.kind !== 'board') continue;
        const m = matcher()!;
        updateBoard(g.id, (d) => void (n += replaceInBoard(d as any, m, replacement)));
      }
    }
    toast(`Replaced ${plural(n, 'match', 'matches')}`);
  };

  const scopeBox = (key: keyof SearchScope, label: string) =>
    available[key] && <Checkbox key={key} label={label} checked={want[key]} onChange={(e) => setWant((w) => ({ ...w, [key]: e.target.checked }))} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Search" />

      <div className="shrink-0 space-y-2 border-b border-line p-2">
        <TextInput
          type="search"
          autoFocus={!touch}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find"
          aria-label="Find"
          enterKeyHint="search"
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Checkbox label="Match case" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
          <Checkbox label="Whole word" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-xs text-ink-3">Look in</span>
          {scopeBox('pages', PROJECT_TYPES[type].pageNoun.many)}
          {scopeBox('entities', 'Entities')}
          {scopeBox('story', 'Story scripts')}
          {scopeBox('boards', 'Board notes')}
        </div>
        <div className="flex gap-2">
          <TextInput value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Replace with" aria-label="Replace with" className="min-w-0 flex-1" />
          <Button disabled={replaceCount === 0 || stale} onClick={() => void replaceAll()} title="Replace in pages, story scripts and board notes">
            Replace all
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!debounced ? (
          <EmptyState icon="search" title="Search the project">
            Type to find text in pages, entities, story scripts and board notes.
          </EmptyState>
        ) : result.total === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-3">{stale ? 'Searching…' : `No matches for “${debounced}”.`}</p>
        ) : (
          <>
            <p className="px-3 pt-2 pb-1 text-xs text-ink-3">
              {plural(result.total, 'match', 'matches')} in {plural(result.groups.length, 'place')}
              {replaceCount > 0 && replaceCount !== result.total ? `, ${plural(replaceCount, 'can', 'can')} be replaced here` : ''}
            </p>
            {result.entityMatch && (
              <div className="mx-2 mb-2 rounded-md border border-line bg-paper px-2.5 py-2 text-sm text-ink-2">
                “{result.entityMatch.name}” is an entity. Names are not replaced here: rename the entity and every mention follows.{' '}
                <button type="button" className="font-medium text-accent-strong underline" onClick={() => openTab('entity', result.entityMatch!.id)}>
                  Open it
                </button>
              </div>
            )}
            {result.linked > 0 && !result.entityMatch && (
              <p className="mx-2 mb-2 rounded-md border border-line bg-paper px-2.5 py-2 text-sm text-ink-2">
                {plural(result.linked, 'match', 'matches')} {result.linked === 1 ? 'is' : 'are'} linked entity names. Rename the entity to change {result.linked === 1 ? 'it' : 'them'}.
              </p>
            )}
            <ul>
              {result.groups.map((g) => (
                <li key={g.key} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    onClick={() => openTab(KIND_TAB[g.kind], g.id)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium hover:bg-paper-3/70 coarse:py-2.5"
                  >
                    <Icon name={KIND_ICON[g.kind]} size="1rem" className="shrink-0 text-ink-3" />
                    <span className="min-w-0 flex-1 truncate">{g.title}</span>
                    <span className="shrink-0 text-xs font-normal text-ink-3 tabular-nums">{g.count}</span>
                  </button>
                  {g.hits.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => openTab(KIND_TAB[g.kind], g.id)}
                      className="block w-full px-3 py-1 pl-8 text-left text-[0.8125rem] leading-snug text-ink-2 hover:bg-paper-3/50 coarse:py-1.5"
                    >
                      {h.label && <span className="mr-1.5 text-xs text-ink-3">{h.label}</span>}
                      {h.before}
                      <mark className="rounded-xs bg-accent-soft px-0.5 text-ink">{h.match}</mark>
                      {h.after}
                      {h.linked && <span className="ml-1.5 text-xs text-ink-3">(entity)</span>}
                    </button>
                  ))}
                  {g.count > g.hits.length && <p className="px-3 pb-1 pl-8 text-xs text-ink-3">and {g.count - g.hits.length} more</p>}
                </li>
              ))}
            </ul>
            {result.groups.length >= MAX_GROUPS && <p className="px-3 py-2 text-xs text-ink-3">Showing the first {MAX_GROUPS} places. Narrow the search to see the rest.</p>}
          </>
        )}
      </div>
    </div>
  );
}
