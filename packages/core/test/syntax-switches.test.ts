import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSchema, type JSONContent } from "@tiptap/core";
import {
  createSyntax,
  editorExtensions,
  parseMdxToDoc,
  serializeDocToMdx,
  type SyntaxOptions,
} from "../src";

const ALL_OFF: SyntaxOptions = {
  frontmatter: false,
  heading: false,
  blockquote: false,
  list: false,
  taskList: false,
  codeBlock: false,
  horizontalRule: false,
  table: false,
  image: false,
};

function find(node: JSONContent, type: string): JSONContent | undefined {
  if (node.type === type) return node;
  for (const child of node.content ?? []) {
    const found = find(child, type);
    if (found) return found;
  }
  return undefined;
}

/** the switch, a block using its syntax, its node while on, and the nodes it parses to while off */
const blocks: [keyof SyntaxOptions, string, string, string[]][] = [
  ["frontmatter", "---\ntitle: Hello\n---", "frontmatter", ["horizontalRule", "heading"]],
  ["heading", "## Title [#custom-id]", "heading", ["paragraph"]],
  ["blockquote", "> quoted\n> text", "blockquote", ["paragraph"]],
  ["list", "- one\n- two", "bulletList", ["paragraph"]],
  ["list", "3. three\n4. four", "orderedList", ["paragraph"]],
  ["list", "- [ ] todo", "taskList", ["paragraph"]],
  ["taskList", "- [ ] todo\n- [x] done", "taskList", ["bulletList"]],
  ["codeBlock", '```ts title="a.ts"\nconst a = 1;\n```', "codeBlock", ["paragraph"]],
  ["horizontalRule", "***", "horizontalRule", ["paragraph"]],
  ["table", "| a | b |\n| - | :-: |\n| 1 | 2 |", "table", ["paragraph"]],
  ["image", "![alt](/a.png)", "paragraph", ["paragraph"]],
];

test.each(blocks)("%s: false parses %j as plain text", (key, block, type, off) => {
  const source = `${block}\n\nAfter.\n`;
  const syntax = createSyntax([], { [key]: false });
  expect(parseMdxToDoc(source).doc.content![0].type).toBe(type);

  const { doc, snapshot } = parseMdxToDoc(source, syntax);
  expect(doc.content!.map((node) => node.type)).toEqual([...off, "paragraph"]);
  expect(find(doc, key === "image" ? "image" : type)).toBeUndefined();
  // unedited, the file round-trips; edited, it is written stably
  expect(serializeDocToMdx(doc, snapshot, syntax)).toBe(source);
  const once = serializeDocToMdx(doc, undefined, syntax);
  expect(serializeDocToMdx(parseMdxToDoc(once, syntax).doc, undefined, syntax)).toBe(once);
});

/**
 * A verbatim block inside a container drops the container's markers from its
 * source: serializing the container adds them back, once.
 */
describe("verbatim blocks in quotes", () => {
  const syntax = createSyntax([], { directives: true });

  const cases: [string, string, string][] = [
    [
      "> Note:\n>\n> :::unknown\n> body\n>\n>   indented\n> :::\n",
      ":::unknown\nbody\n\n  indented\n:::",
      "> Edited\n>\n> :::unknown\n> body\n>\n>   indented\n> :::\n",
    ],
    [
      "1. Run:\n   > :::unknown\n   > body\n   > :::\n",
      ":::unknown\nbody\n:::",
      "1. Edited\n   > :::unknown\n   > body\n   > :::\n",
    ],
    [
      "> - Run:\n>\n>   :::unknown\n>   body\n>   :::\n",
      ":::unknown\nbody\n:::",
      "> - Edited\n>\n>   :::unknown\n>   body\n>   :::\n",
    ],
  ];

  test.each(cases)("%j", (source, value, edited) => {
    const { doc, snapshot } = parseMdxToDoc(source, syntax);
    expect(find(doc, "verbatim")!.attrs!.value).toBe(value);
    const copy = structuredClone(doc);
    find(copy, "paragraph")!.content = [{ type: "text", text: "Edited" }];
    expect(serializeDocToMdx(copy, snapshot, syntax)).toBe(edited);
  });
});

describe("schema", () => {
  test("a switched-off block is left out, with the nodes only it uses", () => {
    const { nodes } = getSchema(editorExtensions({ syntax: ALL_OFF }));
    for (const name of [
      "frontmatter",
      "heading",
      "blockquote",
      "bulletList",
      "orderedList",
      "listItem",
      "taskList",
      "taskItem",
      "codeBlock",
      "horizontalRule",
      "table",
      "tableRow",
      "tableHeader",
      "tableCell",
      "image",
    ]) {
      expect(nodes[name], name).toBeUndefined();
    }
  });

  test("taskList: false keeps the other lists", () => {
    const { nodes } = getSchema(editorExtensions({ syntax: { taskList: false } }));
    expect(nodes.taskList).toBeUndefined();
    expect(nodes.bulletList).toBeDefined();
  });

  test("a document parsed with every switch off fits the narrowed schema", () => {
    const source = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/kitchen-sink.mdx"),
      "utf-8",
    );
    const schema = getSchema(editorExtensions({ syntax: ALL_OFF }));
    const syntax = createSyntax([], ALL_OFF);
    const { doc, snapshot } = parseMdxToDoc(source, syntax);
    expect(() => schema.nodeFromJSON(doc).check()).not.toThrow();
    expect(serializeDocToMdx(doc, snapshot, syntax)).toBe(source);
  });
});
