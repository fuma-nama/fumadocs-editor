---
packages:
  "@fumadocs-editor/core": minor
  "@fumadocs-editor/ui": minor
---

### Turn Markdown blocks off with `syntax`

`syntax` takes a switch for each Markdown block the editor models:
`frontmatter`, `heading`, `blockquote`, `bulletList`, `orderedList`,
`taskList`, `codeBlock`, `horizontalRule`, `table` and `image`. Each
defaults to `true`. A block that is switched off is kept verbatim, so the
file still round-trips, and the editor can't make a new one: it leaves the
slash menu and the block type picker, and neither a Markdown shortcut nor
a paste creates it. In an editor of your own, pass the same options to
`editorExtensions({ syntax })`.

### Fixes

- Editing a quote added an extra `>` to each line of a verbatim block inside it, such as an unknown directive.
- With `headingSuffixes: false`, the block type picker no longer offers heading anchor and TOC settings, which were saved as plain text.
