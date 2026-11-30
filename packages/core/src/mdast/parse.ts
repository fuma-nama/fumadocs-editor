import type { Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { mdxFromMarkdown } from "mdast-util-mdx";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { mdxjs } from "micromark-extension-mdxjs";
import { gfm } from "micromark-extension-gfm";
import { frontmatter } from "micromark-extension-frontmatter";
import { directive, directiveFromMarkdown } from "../syntax/directives/parse";
import { math, mathFromMarkdown } from "../syntax/math/parse";
import type { SyntaxOptions } from "../components/spec";

/** the micromark constructs each block switch turns off */
const CONSTRUCTS = {
  heading: ["headingAtx", "setextUnderline"],
  blockquote: ["blockQuote"],
  list: ["list"],
  taskList: ["tasklistCheck"],
  codeBlock: ["codeFenced"],
  horizontalRule: ["thematicBreak"],
  table: ["table"],
  image: ["labelStartImage"],
} satisfies Partial<Record<keyof SyntaxOptions, string[]>>;

/**
 * Parse MDX source into mdast with MDX, GFM and YAML frontmatter syntax,
 * plus whatever dialects `options` enables, minus the blocks it switches off.
 */
export function parseMdx(source: string, options: SyntaxOptions = {}): Root {
  const yaml = options.frontmatter !== false;
  const extensions = [mdxjs(), gfm(), ...(yaml ? [frontmatter(["yaml"])] : [])];
  const mdastExtensions = [
    mdxFromMarkdown(),
    gfmFromMarkdown(),
    ...(yaml ? [frontmatterFromMarkdown(["yaml"])] : []),
  ];
  if (options.directives) {
    extensions.push(directive());
    mdastExtensions.push(directiveFromMarkdown());
  }
  if (options.math) {
    extensions.push(math());
    mdastExtensions.push(mathFromMarkdown());
  }
  const disabled = Object.entries(CONSTRUCTS).flatMap(([key, names]) =>
    options[key as keyof typeof CONSTRUCTS] === false ? names : [],
  );
  if (disabled.length > 0) extensions.push({ disable: { null: disabled } });
  return fromMarkdown(source, { extensions, mdastExtensions });
}
