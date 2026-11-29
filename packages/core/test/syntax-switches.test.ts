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
import { componentTypeName } from "../src/components/structure";

const ALL_OFF: SyntaxOptions = {
  frontmatter: false,
  heading: false,
  blockquote: false,
  bulletList: false,
  orderedList: false,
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

/** the switch, a block it turns off, and the node that block parses to while on */
const blocks: [keyof SyntaxOptions, string, string][] = [
  ["frontmatter", "---\ntitle: Hello\n---", "frontmatter"],
  ["heading", "## Title [#custom-id]", "heading"],
  ["blockquote", "> quoted\n> text", "blockquote"],
  ["bulletList", "- one\n- two", "bulletList"],
  ["orderedList", "3. three\n4. four", "orderedList"],
  ["taskList", "- [ ] todo\n- [x] done", "taskList"],
  ["codeBlock", '```ts title="a.ts"\nconst a = 1;\n```', "codeBlock"],
  ["horizontalRule", "***", "horizontalRule"],
  ["table", "| a | b |\n| - | :-: |\n| 1 | 2 |", "table"],
];

describe.each(blocks)("%s: false", (key, block, type) => {
  const source = `${block}\n\nAfter.\n`;
  const off = createSyntax([], { [key]: false });

  test("on by default", () => {
    const { doc } = parseMdxToDoc(source);
    expect(doc.content![0].type).toBe(type);
  });

  test("the block is kept verbatim", () => {
    const { doc } = parseMdxToDoc(source, off);
    expect(doc.content![0]).toEqual({ type: "verbatim", attrs: { value: block } });
    expect(doc.content![1].type).toBe("paragraph");
  });

  test("it round-trips byte-for-byte, with or without a snapshot", () => {
    const { doc, snapshot } = parseMdxToDoc(source, off);
    expect(serializeDocToMdx(doc, snapshot, off)).toBe(source);
    expect(serializeDocToMdx(doc, undefined, off)).toBe(source);
  });
});

describe("image: false", () => {
  const off = createSyntax([], { image: false });
  const source = 'See ![the logo](/logo.png "Logo") and [![badge](/b.svg)](/ci).\n';

  test("images are kept inline as source", () => {
    const { doc } = parseMdxToDoc(source, off);
    const paragraph = doc.content![0];
    expect(find(paragraph, "image")).toBeUndefined();
    const verbatim = paragraph.content!.filter((node) => node.type === "verbatimInline");
    expect(verbatim.map((node) => node.attrs!.value)).toEqual([
      '![the logo](/logo.png "Logo")',
      "![badge](/b.svg)",
    ]);
    // the linked image keeps its link
    expect(verbatim[1].marks).toEqual([{ type: "link", attrs: { href: "/ci", title: null } }]);
  });

  test("an edited paragraph writes the images back as they were", () => {
    const { doc, snapshot } = parseMdxToDoc(source, off);
    const edited = structuredClone(doc);
    edited.content![0].content![0] = { type: "text", text: "Look at " };
    expect(serializeDocToMdx(edited, snapshot, off)).toBe(
      'Look at ![the logo](/logo.png "Logo") and [![badge](/b.svg)](/ci).\n',
    );
  });
});

describe("list switches are independent", () => {
  test("taskList: false leaves bullet lists modeled", () => {
    const { doc } = parseMdxToDoc("- a\n\n* [ ] b\n", createSyntax([], { taskList: false }));
    expect(doc.content!.map((node) => node.type)).toEqual(["bulletList", "verbatim"]);
  });

  test("bulletList: false leaves task and numbered lists modeled", () => {
    const { doc } = parseMdxToDoc(
      "- a\n\n* [ ] b\n\n1. c\n",
      createSyntax([], { bulletList: false }),
    );
    expect(doc.content!.map((node) => node.type)).toEqual(["verbatim", "taskList", "orderedList"]);
  });
});

test("a files fence still follows filesFenceSpecs with codeBlock: false", () => {
  const syntax = createSyntax(filesFenceSpecs, { codeBlock: false });
  const { doc } = parseMdxToDoc("```files\nsrc\n└── index.ts\n```\n\n```ts\nx\n```\n", syntax);
  expect(doc.content!.map((node) => node.type)).toEqual([
    componentTypeName(filesFenceSpecs[0]),
    "verbatim",
  ]);
});

/**
 * A verbatim block inside a container drops the container's markers from its
 * source: serializing the container adds them back, once.
 */
describe("verbatim blocks in containers", () => {
  const syntax = createSyntax([], { codeBlock: false });

  function editFirstText(doc: JSONContent, text: string): JSONContent {
    const edited = structuredClone(doc);
    const paragraph = find(edited, "paragraph")!;
    paragraph.content = [{ type: "text", text }];
    return edited;
  }

  const cases: [string, string, string, string][] = [
    [
      "a block quote",
      "> Note:\n>\n> ```js\n> const a = 1;\n>\n>   indented();\n> ```\n",
      "```js\nconst a = 1;\n\n  indented();\n```",
      "> Edited\n>\n> ```js\n> const a = 1;\n>\n>   indented();\n> ```\n",
    ],
    [
      "a list item",
      "- Install:\n\n  ```sh\n  npm i\n  ```\n",
      "```sh\nnpm i\n```",
      "- Edited\n\n  ```sh\n  npm i\n  ```\n",
    ],
    [
      "a quote in a list item",
      "1. Run:\n   > ```sh\n   > npm i\n   >   --save\n   > ```\n",
      "```sh\nnpm i\n  --save\n```",
      "1. Edited\n   > ```sh\n   > npm i\n   >   --save\n   > ```\n",
    ],
    [
      "a list item in a quote",
      "> - Run:\n>\n>   ```sh\n>   npm i\n>   ```\n",
      "```sh\nnpm i\n```",
      "> - Edited\n>\n>   ```sh\n>   npm i\n>   ```\n",
    ],
  ];

  describe.each(cases)("in %s", (_, source, value, edited) => {
    test("the verbatim value has no container markers", () => {
      const { doc } = parseMdxToDoc(source, syntax);
      expect(find(doc, "verbatim")!.attrs!.value).toBe(value);
    });

    test("editing the container writes the markers once", () => {
      const { doc, snapshot } = parseMdxToDoc(source, syntax);
      const out = serializeDocToMdx(editFirstText(doc, "Edited"), snapshot, syntax);
      expect(out).toBe(edited);
      expect(find(parseMdxToDoc(out, syntax).doc, "verbatim")!.attrs!.value).toBe(value);
    });
  });

  test("an unknown directive in a quote", () => {
    const directives = createSyntax([], { directives: true });
    const source = "> :::unknown\n> body line\n> :::\n";
    const { doc } = parseMdxToDoc(source, directives);
    expect(find(doc, "verbatim")!.attrs!.value).toBe(":::unknown\nbody line\n:::");
    expect(serializeDocToMdx(doc, undefined, directives)).toBe(source);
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
    expect(schema.nodes.verbatim).toBeDefined();
    expect(schema.nodes.verbatimInline).toBeDefined();
  });

  test("the list item stays while one list type is on", () => {
    const { nodes } = getSchema(editorExtensions({ syntax: { bulletList: false } }));
    expect(nodes.bulletList).toBeUndefined();
    expect(nodes.orderedList).toBeDefined();
    expect(nodes.listItem).toBeDefined();
  });

  test("a document parsed with every block off fits the narrowed schema", () => {
    const schema = getSchema(editorExtensions({ syntax: ALL_OFF }));
    const syntax = createSyntax([], ALL_OFF);
    const { doc, snapshot } = parseMdxToDoc(kitchenSink, syntax);
    expect(() => schema.nodeFromJSON(doc).check()).not.toThrow();
    expect(serializeDocToMdx(doc, snapshot, syntax)).toBe(kitchenSink);
  });
});
