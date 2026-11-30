---
packages:
  "@fumadocs-editor/core": patch
  "@fumadocs-editor/ui": patch
---

### Switched-off syntax isn't parsed

A `syntax` switch that is off now turns its syntax off in the parser, like
`$` with `math` off: with `heading: false`, `## Title` is a paragraph that
reads "## Title", where the previous release showed a read-only source
block. With `codeBlock` off, the code inside a fence is parsed as MDX, so a
fence that holds JSX, `{}` expressions or `import` lines makes the file fail
to parse.

### `list` replaces `bulletList` and `orderedList`

One switch turns off bullet, numbered and task lists: the parser reads them
with one construct.
