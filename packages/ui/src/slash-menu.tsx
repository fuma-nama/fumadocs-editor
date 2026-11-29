"use client";
import * as stylex from "@stylexjs/stylex";
import { tokens } from "./styles/tokens.stylex";
import { consts } from "./styles/consts.stylex";
// side-effect imports: register the extension packages' command typings
import "@tiptap/starter-kit";
import "@tiptap/extension-list";
import { Extension, type Editor, type JSONContent, type Range } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { ReactRenderer } from "@tiptap/react";
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Radical,
  ScrollText,
  Sigma,
  SquareCode,
  SquareDashedBottomCode,
  TextQuote,
  ImageIcon,
  Table2,
} from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { INLINE_REGION_NODE, componentTypeName } from "@fumadocs-editor/core/extensions";
import type { UiComponentSpec } from "./components/spec";
import {
  FRONTMATTER_NODE,
  childOnlyNames,
  focusAt,
  insertableChildren,
  listEntryDepth,
} from "./components/keymap";
import "@tiptap/extension-table";
import { chrome } from "./styles/shared";
import { insertImages } from "./components/image-view";
import { addCodeTab } from "./components/code-block";
import type { EditorProviders } from "./components/media";

const muted = tokens.mutedForeground;

const styles = stylex.create({
  popup: { position: "absolute", maxHeight: "18rem", width: "13rem", overflowY: "auto" },
  empty: {
    margin: 0,
    paddingInline: "0.5rem",
    paddingBlock: "0.375rem",
    fontSize: 13,
    color: muted,
  },
  group: {
    margin: 0,
    paddingInline: "0.5rem",
    paddingTop: "0.375rem",
    paddingBottom: "0.125rem",
    fontSize: 11.5,
    fontWeight: 500,
    color: muted,
  },
  item: { width: "100%" },
  title: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  mono: {
    fontFamily: consts.mono,
    fontSize: 12,
  },
});

export interface SlashItem {
  title: string;
  group: string;
  icon?: ReactNode;
  mono?: boolean;
  /** the node type the item makes: left out while the schema lacks it (`codeBlock: false`) */
  node?: string;
  run: (editor: Editor, range: Range) => void;
}

const block = (
  title: string,
  node: string | undefined,
  icon: ReactNode,
  run: (editor: Editor, range: Range) => void,
): SlashItem => ({ title, group: "Blocks", node, icon, run });

const BLOCKS: SlashItem[] = [
  block("Heading 1", "heading", <Heading1 size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run(),
  ),
  block("Heading 2", "heading", <Heading2 size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run(),
  ),
  block("Heading 3", "heading", <Heading3 size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run(),
  ),
  block("Bullet list", "bulletList", <List size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).toggleBulletList().run(),
  ),
  block("Numbered list", "orderedList", <ListOrdered size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).toggleOrderedList().run(),
  ),
  block("Task list", "taskList", <ListTodo size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).toggleTaskList().run(),
  ),
  block("Quote", "blockquote", <TextQuote size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).toggleBlockquote().run(),
  ),
  block("Code block", "codeBlock", <SquareCode size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).toggleCodeBlock().run(),
  ),
  block("Code tabs", "codeBlock", <SquareDashedBottomCode size={15} />, (e, r) => {
    e.chain().focus().deleteRange(r).toggleCodeBlock().run();
    addCodeTab(e, e.state.selection.$from.before());
  }),
  block("Divider", "horizontalRule", <Minus size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).setHorizontalRule().run(),
  ),
  block("Table", "table", <Table2 size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  ),
];

const MATH_ITEMS: SlashItem[] = [
  block("Math block", "mathBlock", <Sigma size={15} />, (e, r) =>
    e.chain().focus().deleteRange(r).setNode("mathBlock").run(),
  ),
  block("Inline math", "mathInline", <Radical size={15} />, (e, r) =>
    e
      .chain()
      .focus()
      .deleteRange(r)
      .insertContentAt(r.from, { type: "mathInline" })
      .setTextSelection(r.from + 1)
      .run(),
  ),
];

const FRONTMATTER_SEED = "title: ";

const FRONTMATTER: SlashItem = {
  title: "Frontmatter",
  group: "Document",
  node: FRONTMATTER_NODE,
  icon: <ScrollText size={15} />,
  run: (e, r) =>
    e
      .chain()
      .focus()
      .deleteRange(r)
      .insertContentAt(0, {
        type: FRONTMATTER_NODE,
        content: [{ type: "text", text: FRONTMATTER_SEED }],
      })
      .setTextSelection(1 + FRONTMATTER_SEED.length)
      .run(),
};

/** document-level items: a frontmatter block, while the document has none */
export function documentItems(editor: Editor): SlashItem[] {
  const { schema, doc } = editor.state;
  return schema.nodes[FRONTMATTER_NODE] && doc.firstChild?.type.name !== FRONTMATTER_NODE
    ? [FRONTMATTER]
    : [];
}

function imageItem(providers: EditorProviders): SlashItem {
  return block("Image", "image", <ImageIcon size={15} />, (e, r) => {
    const { media } = providers;
    if (media) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = () => {
        const file = input.files?.[0];
        e.commands.focus();
        // the command text is replaced by the image, but only on successful upload
        if (file) void insertImages(e, media, [file], r);
        else e.commands.deleteRange(r);
      };
      input.click();
      return;
    }
    e.chain()
      .focus()
      .deleteRange(r)
      .insertContentAt(r.from, { type: "image", attrs: { src: "" } })
      .run();
    e.commands.setNodeSelection(r.from);
  });
}

/** a component's seed with the nodes the syntax switched off (Steps' heading) as paragraphs */
function fitToSchema(node: JSONContent, schema: Schema): JSONContent {
  if (node.type === "text") return node;
  const content = node.content?.map((child) => fitToSchema(child, schema));
  return schema.nodes[node.type!] ? { ...node, content } : { type: "paragraph", content };
}

function componentItems(specs: Map<string, UiComponentSpec>): SlashItem[] {
  const childOnly = childOnlyNames(specs.values());
  const items: SlashItem[] = [];
  for (const spec of specs.values()) {
    if (!spec.insert || childOnly.has(componentTypeName(spec))) continue;
    items.push({
      title: spec.label ?? spec.name,
      group: "Components",
      icon: spec.icon,
      run: (editor, range) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertContentAt(range.from, fitToSchema(spec.insert!(specs), editor.schema))
          .run();
        focusAt(editor, range.from + 1);
      },
    });
  }
  return items;
}

export interface PopupProps {
  items: SlashItem[];
  selected: number;
  rect: { left: number; top: number; bottom: number } | null;
  onSelect: (index: number) => void;
}

export function SlashPopup({ items, selected, rect, onSelect }: PopupProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const base = el?.offsetParent?.getBoundingClientRect();
    if (!el || !base || !rect) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top =
      rect.bottom + 4 + height > window.innerHeight - 8
        ? Math.max(8, rect.top - height - 4)
        : rect.bottom + 4;
    el.style.left = `${left - base.left}px`;
    el.style.top = `${top - base.top}px`;
  }, [rect, items.length]);
  useLayoutEffect(() => {
    ref.current?.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <div ref={ref} {...stylex.props(chrome.popup, styles.popup)}>
      {items.length === 0 && <p {...stylex.props(styles.empty)}>No results</p>}
      {items.map((item, index) => (
        <div key={item.title}>
          {(index === 0 || items[index - 1].group !== item.group) && (
            <p {...stylex.props(styles.group)}>{item.group}</p>
          )}
          <button
            type="button"
            data-index={index}
            {...stylex.props(chrome.button, chrome.item, styles.item)}
            data-highlighted={index === selected || undefined}
            // preserve the editor selection; select on mouseup like a menu item
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(index)}
          >
            <span {...stylex.props(chrome.itemIcon)}>{item.icon}</span>
            <span {...stylex.props(styles.title, item.mono && styles.mono)}>{item.title}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

export function suggestionRender(): {
  onStart: (props: SuggestionProps<SlashItem, SlashItem>) => void;
  onUpdate: (props: SuggestionProps<SlashItem, SlashItem>) => void;
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
  onExit: () => void;
} {
  let renderer: ReactRenderer<unknown, PopupProps> | null = null;
  let selected = 0;
  let hidden = false;
  let current: SuggestionProps<SlashItem, SlashItem> | null = null;

  const popupProps = (): PopupProps => ({
    items: current?.items ?? [],
    selected,
    rect: current?.clientRect?.() ?? null,
    onSelect: (index) => {
      const item = current?.items[index];
      if (item) current?.command(item);
    },
  });

  return {
    onStart(props) {
      current = props;
      selected = 0;
      hidden = false;
      renderer = new ReactRenderer(SlashPopup, {
        editor: props.editor,
        props: popupProps(),
      });
      // the frame around the editor: positioned, and in the theme scope
      props.editor.view.dom.parentElement!.appendChild(renderer.element);
    },
    onUpdate(props) {
      current = props;
      if (selected >= props.items.length) selected = 0;
      renderer?.updateProps(popupProps());
    },
    onKeyDown({ event }) {
      if (!current || hidden) return false;
      const count = current.items.length;
      if (event.key === "Escape") {
        hidden = true;
        renderer?.element.setAttribute("hidden", "");
        return true;
      }
      if (count === 0) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        selected = (selected + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
        renderer?.updateProps(popupProps());
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        current.command(current.items[selected]);
        return true;
      }
      return false;
    },
    onExit() {
      renderer?.element.remove();
      renderer?.destroy();
      renderer = null;
      current = null;
    },
  };
}

export function insertItems(
  specs: Map<string, UiComponentSpec>,
  providers: EditorProviders,
  math?: boolean,
): SlashItem[] {
  return [...BLOCKS, ...(math ? MATH_ITEMS : []), imageItem(providers), ...componentItems(specs)];
}

export function entryItems(
  editor: Editor,
  specs: Map<string, UiComponentSpec>,
): SlashItem[] | null {
  const { $from } = editor.state.selection;
  if ($from.parent.type.name !== INLINE_REGION_NODE) return null;
  const depth = listEntryDepth($from, specs);
  if (depth === -1) return null;
  const containerSpec = specs.get($from.node(depth - 1).type.name)!;
  const children = insertableChildren(containerSpec, specs);
  if (children.length === 0) return null;
  return children.map((spec) => ({
    title: spec.label ?? spec.name,
    group: containerSpec.label ?? containerSpec.name,
    icon: spec.icon,
    run: (current) => {
      const { $from: $at } = current.state.selection;
      const at = listEntryDepth($at, specs);
      if (at === -1) return;
      const start = $at.before(at);
      const end = start + $at.node(at).nodeSize;
      current.chain().focus().insertContentAt({ from: start, to: end }, spec.insert!(specs)).run();
      focusAt(current, start + 1);
    },
  }));
}

export function slashMenu(
  specMap: Map<string, UiComponentSpec>,
  providers: EditorProviders,
  math?: boolean,
): Extension {
  return Extension.create({
    name: "fdeSlashMenu",
    addProseMirrorPlugins() {
      const { schema } = this.editor;
      const all = insertItems(specMap, providers, math).filter(
        (item) => !item.node || schema.nodes[item.node],
      );
      return [
        Suggestion<SlashItem, SlashItem>({
          pluginKey: new PluginKey("fdeSlash"),
          editor: this.editor,
          char: "/",
          allow: ({ state, range }) => {
            const $pos = state.doc.resolve(range.from);
            if ($pos.parent.type.name === "paragraph") return true;
            return (
              $pos.parent.type.name === INLINE_REGION_NODE &&
              $pos.parentOffset === 0 &&
              range.to - range.from === $pos.parent.content.size &&
              listEntryDepth($pos, specMap) !== -1
            );
          },
          items: ({ editor, query }) => {
            const pool = entryItems(editor, specMap) ?? all.concat(documentItems(editor));
            const q = query.toLowerCase();
            return q ? pool.filter((item) => item.title.toLowerCase().includes(q)) : pool;
          },
          command: ({ editor, range, props }) => props.run(editor, range),
          render: suggestionRender,
        }),
      ];
    },
  });
}
