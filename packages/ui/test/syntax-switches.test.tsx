import { afterEach, expect, test, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Editor } from "@tiptap/core";
import { MdxEditor, type MdxEditorProps } from "../src/editor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled();
  });

/** render, then let the parse stack load and the idle fallback mount the live editor */
async function mount(props: MdxEditorProps): Promise<Editor> {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(createElement(MdxEditor, props)));
  await settle();
  act(() => void vi.advanceTimersByTime(250));
  await settle();
  act(() => void vi.advanceTimersByTime(50));
  await settle();
  let editor: Editor | undefined;
  for (const el of host.querySelectorAll<HTMLElement & { editor?: Editor }>(".ProseMirror")) {
    if (el.editor) editor = el.editor;
  }
  return editor!;
}

/** type `/` at the end of the first paragraph; the open slash menu's items */
async function openSlashMenu(editor: Editor): Promise<HTMLButtonElement[]> {
  const end = editor.state.doc.firstChild!.nodeSize - 1;
  await act(async () => {
    editor.chain().setTextSelection(end).insertContent(" /").run();
    await vi.advanceTimersByTimeAsync(50);
  });
  return [...editor.view.dom.parentElement!.querySelectorAll<HTMLButtonElement>("[data-index]")];
}

const source = "Intro.\n\n```js\nconst a = 1;\n```\n\n## Title\n";

test("a block switched off is plain text and missing from the schema", async () => {
  const editor = await mount({
    defaultValue: source,
    syntax: { codeBlock: false, heading: false },
  });
  expect(editor.schema.nodes.codeBlock).toBeUndefined();
  expect(editor.schema.nodes.heading).toBeUndefined();
  expect(editor.getJSON().content!.map((node) => node.type)).toEqual([
    "paragraph",
    "paragraph",
    "paragraph",
  ]);
  expect(editor.state.doc.lastChild!.textContent).toBe("## Title");
});

test("the slash menu leaves out what the schema lacks", async () => {
  const on = await mount({ defaultValue: source });
  const all = (await openSlashMenu(on)).map((button) => button.textContent);
  expect(all).toEqual(expect.arrayContaining(["Heading 1", "Code block", "Code tabs", "Table"]));
  expect(all).toContain("Frontmatter");
  act(() => root?.unmount());

  const editor = await mount({
    defaultValue: source,
    syntax: { codeBlock: false, heading: false, table: false, frontmatter: false },
  });
  const titles = (await openSlashMenu(editor)).map((button) => button.textContent);
  for (const gone of [
    "Heading 1",
    "Heading 2",
    "Code block",
    "Code tabs",
    "Table",
    "Frontmatter",
  ]) {
    expect(titles).not.toContain(gone);
  }
  expect(titles).toEqual(expect.arrayContaining(["Bullet list", "Quote", "Divider", "Steps"]));
});

test("a component seed with a switched-off node still inserts", async () => {
  const editor = await mount({ defaultValue: "Intro.\n", syntax: { heading: false } });
  const steps = (await openSlashMenu(editor)).find((button) => button.textContent === "Steps")!;
  act(() => steps.click());
  const inserted = editor.state.doc.child(1);
  expect(inserted.type.name).toBe("Steps");
  // the seed's "Step one" heading lands as a paragraph
  const region = inserted.firstChild!.firstChild!;
  expect(region.firstChild!.type.name).toBe("paragraph");
  expect(region.textContent).toBe("Step one");
});
