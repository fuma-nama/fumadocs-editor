import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSchema, type JSONContent } from "@tiptap/core";
import {
  createSyntax,
  editorExtensions,
  filesFenceSpecs,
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

const kitchenSink = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/kitchen-sink.mdx"),
  "utf-8",
);

function find(node: JSONContent, type: string): JSONContent | undefined {
  if (node.type === type) return node;
  for (const child of node.content ?? []) {
    const found = find(child, type);
    if (found) return found;
  }
  return undefined;
}

/** the switch, a block using its syntax, the node it parses to while on, and the nodes while off */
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
];

describe.each(blocks)("%s: false, %j", (key, block, type, off) => {
  const source = `${block}\n\nAfter.\n`;
  const syntax = createSyntax([], { [key]: false });

  test("on by default", () => {
    expect(parseMdxToDoc(source).doc.content![0].type).toBe(type);
  });

  test("off, it parses as plain Markdown", () => {
    const { doc } = parseMdxToDoc(source, syntax);
    expect(doc.content!.map((node) => node.type)).toEqual([...off, "paragraph"]);
    expect(find(doc, type)).toBeUndefined();
  });

  test("off, the file round-trips byte-for-byte, and normalizing is stable", () => {
    const { doc, snapshot } = parseMdxToDoc(source, syntax);
    expect(serializeDocToMdx(doc, snapshot, syntax)).toBe(source);
    const once = serializeDocToMdx(doc, undefined, syntax);
    expect(serializeDocToMdx(parseMdxToDoc(once, syntax).doc, undefined, syntax)).toBe(once);
  });
});

test("image: false reads `![alt](src)` as `!` and a link", () => {
  const { doc } = parseMdxToDoc("See ![alt](/a.png).\n", createSyntax([], { image: false }));
  expect(doc.content![0].content).toEqual([
    { type: "text", text: "See !" },
    {
      type: "text",
      text: "alt",
      marks: [{ type: "link", attrs: { href: "/a.png", title: null } }],
    },
    { type: "text", text: "." },
  ]);
});

test("codeBlock: false turns off files fences too", () => {
  const syntax = createSyntax(filesFenceSpecs, { codeBlock: false });
  const { doc } = parseMdxToDoc("```files\nsrc\n└── index.ts\n```\n", syntax);
  expect(doc.content!.map((node) => node.type)).toEqual(["paragraph"]);
});

/**
 * A verbatim block inside a container drops the container's markers from its
 * source: serializing the container adds them back, once.
 */
describe("verbatim blocks in containers", () => {
  const syntax = createSyntax([], { directives: true });

  const cases: [string, string, string, string][] = [
    [
      "a block quote",
      "> Note:\n>\n> :::unknown\n> body\n>\n>   indented\n> :::\n",
      ":::unknown\nbody\n\n  indented\n:::",
      "> Edited\n>\n> :::unknown\n> body\n>\n>   indented\n> :::\n",
    ],
    [
      "a list item",
      "- Install:\n\n  :::unknown\n  body\n  :::\n",
      ":::unknown\nbody\n:::",
      "- Edited\n\n  :::unknown\n  body\n  :::\n",
    ],
    [
      "a quote in a list item",
      "1. Run:\n   > :::unknown\n   > body\n   > :::\n",
      ":::unknown\nbody\n:::",
      "1. Edited\n   > :::unknown\n   > body\n   > :::\n",
    ],
    [
      "a list item in a quote",
      "> - Run:\n>\n>   :::unknown\n>   body\n>   :::\n",
      ":::unknown\nbody\n:::",
      "> - Edited\n>\n>   :::unknown\n>   body\n>   :::\n",
    ],
  ];

  describe.each(cases)("in %s", (_, source, value, edited) => {
    test("the verbatim value has no container markers", () => {
      const { doc } = parseMdxToDoc(source, syntax);
      expect(find(doc, "verbatim")!.attrs!.value).toBe(value);
    });

    test("editing the container writes the markers once", () => {
      const { doc, snapshot } = parseMdxToDoc(source, syntax);
      const copy = structuredClone(doc);
      find(copy, "paragraph")!.content = [{ type: "text", text: "Edited" }];
      const out = serializeDocToMdx(copy, snapshot, syntax);
      expect(out).toBe(edited);
      expect(find(parseMdxToDoc(out, syntax).doc, "verbatim")!.attrs!.value).toBe(value);
    });
  });
});

describe("schema", () => {
  test("a block switched off is left out, with the nodes only it uses", () => {
    const schema = getSchema(editorExtensions({ syntax: ALL_OFF }));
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
      expect(schema.nodes[name], name).toBeUndefined();
    }
  });

  test("taskList: false keeps the other lists", () => {
    const { nodes } = getSchema(editorExtensions({ syntax: { taskList: false } }));
    expect(nodes.taskList).toBeUndefined();
    expect(nodes.bulletList).toBeDefined();
    expect(nodes.orderedList).toBeDefined();
  });

  test("a document parsed with every block off fits the narrowed schema", () => {
    const schema = getSchema(editorExtensions({ syntax: ALL_OFF }));
    const syntax = createSyntax([], ALL_OFF);
    const { doc, snapshot } = parseMdxToDoc(kitchenSink, syntax);
    expect(() => schema.nodeFromJSON(doc).check()).not.toThrow();
    expect(serializeDocToMdx(doc, snapshot, syntax)).toBe(kitchenSink);
  });
});
