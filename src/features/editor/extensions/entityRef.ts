import { Node, mergeAttributes } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Suggestion } from '@tiptap/suggestion';
import { entityDisplay } from '@/core/richdoc';
import { createEntity, getProject, useProject } from '@/core/store';
import type { EditorBridge, EntityItem } from '../bridge';
import { buildEntityItems } from '../entityItems';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    entityRef: {
      /** Replace the selection (or `range`) with a reference to an entity. */
      insertEntityRef: (attrs: { entityId: string; aliasId?: string | null; fallback?: string }, range?: { from: number; to: number }) => ReturnType;
    };
  }
}

/** Fill a reference's element from the store: current name, colour, missing state. */
function paint(dom: HTMLElement) {
  const entity = getProject().entities[dom.dataset.entityId ?? ''];
  const text = entityDisplay(entity, dom.dataset.aliasId || null, dom.dataset.fallback ?? '');
  if (dom.textContent !== text) dom.textContent = text;
  dom.classList.toggle('is-missing', !entity);
  if (entity?.color) dom.style.setProperty('--entity-color', entity.color);
  else dom.style.removeProperty('--entity-color');
}

/** Insert what was picked from an entity list, creating the entity first if asked. */
export function resolveEntityItem(item: EntityItem): { entityId: string; aliasId: string | null; fallback: string } {
  if (item.type === 'create') {
    const entity = createEntity(item.kind, item.name);
    return { entityId: entity.id, aliasId: null, fallback: entity.name };
  }
  return { entityId: item.entityId, aliasId: item.aliasId, fallback: item.label };
}

const suggestKey = new PluginKey('entitySuggest');

/**
 * A reference to an entity. Shows the entity's current name (or one of its
 * aliases) straight from the store, so a rename shows everywhere at once.
 */
export const EntityRef = Node.create<{ bridge: EditorBridge | null }>({
  name: 'entityRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { bridge: null };
  },

  addAttributes() {
    return {
      entityId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-entity-id'),
        renderHTML: (attrs) => ({ 'data-entity-id': attrs.entityId }),
      },
      aliasId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-alias-id') || null,
        renderHTML: (attrs) => (attrs.aliasId ? { 'data-alias-id': attrs.aliasId } : {}),
      },
      fallback: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-fallback') ?? el.textContent ?? '',
        renderHTML: (attrs) => ({ 'data-fallback': attrs.fallback ?? '' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-entity-id]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    // The text makes a copy readable when pasted into another program.
    const text = entityDisplay(getProject().entities[node.attrs.entityId], node.attrs.aliasId, node.attrs.fallback);
    return ['span', mergeAttributes(HTMLAttributes, { class: 'entity-ref' }), text];
  },

  renderText({ node }) {
    return entityDisplay(getProject().entities[node.attrs.entityId], node.attrs.aliasId, node.attrs.fallback);
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'entity-ref';
      dom.contentEditable = 'false';
      const apply = (n: PMNode) => {
        dom.dataset.entityId = n.attrs.entityId ?? '';
        dom.dataset.aliasId = n.attrs.aliasId ?? '';
        dom.dataset.fallback = n.attrs.fallback ?? '';
        paint(dom);
      };
      apply(node);
      return {
        dom,
        ignoreMutation: () => true,
        update: (n) => {
          if (n.type !== node.type) return false;
          apply(n);
          return true;
        },
      };
    };
  },

  addCommands() {
    return {
      insertEntityRef:
        (attrs, range) =>
        ({ state, commands }) => {
          const at = range ?? { from: state.selection.from, to: state.selection.to };
          return commands.insertContentAt(at, { type: this.name, attrs: { entityId: attrs.entityId, aliasId: attrs.aliasId ?? null, fallback: attrs.fallback ?? '' } });
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      // Enter on a selected reference opens its menu.
      Enter: () => {
        const sel = this.editor.state.selection;
        if (!(sel instanceof NodeSelection) || sel.node.type !== this.type || !this.options.bridge) return false;
        const el = this.editor.view.nodeDOM(sel.from);
        if (!(el instanceof HTMLElement)) return false;
        this.options.bridge.onEntityClick(sel.from, el);
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    const type = this.type;
    const editor = this.editor;

    const plugins = [
      new Plugin({
        key: new PluginKey('entityRef'),
        props: {
          handleClickOn: (view, _pos, node, nodePos, _event, direct) => {
            if (!direct || node.type !== type) return false;
            const el = view.nodeDOM(nodePos);
            if (el instanceof HTMLElement) bridge?.onEntityClick(nodePos, el);
            return false;
          },
        },
        // Keep every reference on screen in step with the store.
        view: (view) => {
          const unsubscribe = useProject.subscribe((s, prev) => {
            if (s.entities === prev.entities) return;
            view.dom.querySelectorAll<HTMLElement>('span.entity-ref').forEach(paint);
          });
          return { destroy: unsubscribe };
        },
      }),
    ];

    if (!bridge) return plugins;

    plugins.push(
      Suggestion<EntityItem, EntityItem>({
        editor,
        pluginKey: suggestKey,
        char: '@',
        allowSpaces: true,
        allow: () => bridge.entitiesEnabled,
        items: ({ query }) => {
          // A name is a few words at most; past that the "@" was just an "@".
          if (query.length > 48 || /^\s/.test(query) || /\s{2,}$/.test(query) || query.trim().split(/\s+/).length > 4) return [];
          const items = buildEntityItems(query, getProject().entities);
          // Once there is a space, stay open only while a real entity still matches,
          // so Enter in ordinary prose never creates one by accident.
          if (/\s/.test(query) && !items.some((i) => i.type === 'entity')) return [];
          return items;
        },
        command: ({ editor: ed, range, props }) => {
          const attrs = resolveEntityItem(props);
          ed.chain().focus().insertEntityRef(attrs, range).run();
        },
        render: () => ({
          onStart: (props) => {
            bridge.pickSuggestion = (item) => props.command(item);
            bridge.suggest.set({ open: props.items.length > 0, query: props.query, items: props.items, index: 0, rect: props.clientRect ?? null });
          },
          onUpdate: (props) => {
            bridge.pickSuggestion = (item) => props.command(item);
            const prev = bridge.suggest.get();
            bridge.suggest.set({
              open: props.items.length > 0,
              query: props.query,
              items: props.items,
              index: Math.min(prev.query === props.query ? prev.index : 0, Math.max(0, props.items.length - 1)),
              rect: props.clientRect ?? null,
            });
          },
          onKeyDown: ({ event }) => {
            const s = bridge.suggest.get();
            if (!s.open || !s.items.length) return false;
            if (event.key === 'ArrowDown') {
              bridge.suggest.set({ index: (s.index + 1) % s.items.length });
              return true;
            }
            if (event.key === 'ArrowUp') {
              bridge.suggest.set({ index: (s.index - 1 + s.items.length) % s.items.length });
              return true;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              bridge.pickSuggestion?.(s.items[s.index]);
              return true;
            }
            return false;
          },
          onExit: () => {
            bridge.pickSuggestion = null;
            bridge.suggest.set({ open: false, items: [], index: 0, rect: null });
          },
        }),
      }),
    );
    return plugins;
  },
});
