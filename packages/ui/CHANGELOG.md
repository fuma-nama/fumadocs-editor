## @fumadocs-editor/ui@0.8.1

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

## @fumadocs-editor/ui@0.8.0

### Declare `@types/react` as an optional peer dependency

The published declarations import from `react`, but the package did not
declare `@types/react`, so with a strict layout (pnpm without hoisting,
Bun's isolated linker, Yarn PnP) TypeScript could not find React's types from
the package and its components became `any`. `@types/react` is now an
optional peer, so it resolves to the app's own copy.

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

## @fumadocs-editor/ui@0.7.0

### `sync.onStatus` reports the status a document opens with

`onStatus` only fired when the status differed from the last value the root
held, which starts as `synced`. A document that opened clean was never
reported, and after `path` changed the host kept the previous document's
status (for example `dirty`) for the new one. `onStatus` is now called with
the current status once the document for `path` is open, again after `path`
changes, and then on every change, as before.

### Add behaviour with `extensions`

`MdxEditor.Root` (and `MdxEditor`) take `extensions`: TipTap extensions
for behaviour on top of the document, such as decorations over text,
keyboard shortcuts, plugin state or commands. Like `components`, the list
is fixed for the life of the root. It is applied to every live editor the
root builds, also after a switch back from the MDX tab and in a read-only
editor. Built-in shortcuts and plugins, TipTap's core ones included, win a
tie in `priority`. An extension that adds a node or a mark, or takes a name
or a command already in use, is left out with a console error. See the new
Extensions page.

### Buttons in the format bubble with `bubbleItems`

`bubbleItems` adds host buttons to the format bubble, after the built-in
ones, while text is selected: a label, an icon, an optional shortcut for
the tooltip, `isActive` / `isEnabled`, and `run(editor)`. They share the
bubble's look and focus handling, on touch screens too.

### Write access is reported again after a reconnect

Only the first answer's `writable` reached the host, so a writer who came back
as a reader kept an editable editor whose saves were refused and retried.
`SyncDocument.writable()` now follows every answer, a file document holds its
saves while it is `false`, and `sync.onWritable` in `@fumadocs-editor/ui`
reports it once the document is open, then on every change.

## @fumadocs-editor/ui@0.6.0

### Uploaded images go where they were dropped

`insertImages` read the insert position before awaiting `MediaProvider.upload()`
and used it unchanged afterwards. If the document changed during the upload
(typing, a collaborator, a sync merge), the image landed at a stale offset:
in the wrong place, replacing the wrong text for the slash command, or
failing with `RangeError: Position N out of range` once the document had
shrunk, leaving the uploaded file without an image. The position now follows
every change made while the uploads run. Several dropped images also keep
their order instead of being inserted in reverse.

### Mermaid diagrams render with Pele

`mermaid` code blocks are now drawn by [Pele](https://pele.run) instead of
`mermaid`. Pele has no runtime dependencies and loads each diagram type on
first use. Diagrams update as you type instead of 300 ms after, use the
editor's font (or Pele's `--pele-font` variable when the page sets it), and
follow its light and dark theme. Pele has its own layout and visual style, so
diagrams look different from Mermaid's output.

## @fumadocs-editor/ui@0.5.1

### Images no longer request their raw src

When the image node view is not mounted, the image renders from the
schema's HTML, which used the document's `src` as written. `@tiptap/react`
clears node views when `EditorContent` unmounts (and on React's StrictMode
double effect in development), so each image was requested at its raw,
often relative, `src`. The schema's HTML now uses `media.resolve`, and keeps
the document's `src` in `data-src` so that copying and pasting an image
inside the editor keeps its path.

### Report failed uploads

`MediaProvider` has an optional `onError(error, file)`, called when `upload`
rejects from paste, drop, the slash menu or the image panel, so the host can
show the failure. The slash menu's `/image` text is now replaced only once
the upload succeeds.

## @fumadocs-editor/ui@0.5.0

### Code block tabs

Consecutive fences with a `tab="…"` meta are one tab group, as fumadocs
renders them. The editor draws them as one box with an editable label per
tab: `⌘Enter` in a tab adds the next one, the block menu has **Add tab**,
and the slash menu has **Code tabs**. Clearing a label leaves the group.

The block menu now also edits the raw meta string, so `twoslash`,
`tab-group` and other flags no longer need the source view.

## @fumadocs-editor/ui@0.4.0

### Sync speaks one protocol

Sync is now three layers: a transport that only carries messages, a sync
client that owns the connection (hello, reconnect, subscriptions) and the
synced state, and the server. Files, the tree and collab docs are resources
of one small protocol over one connection, documented for anyone writing a
backend or a transport. There is no client-side storage interface anymore:
a custom backend speaks the protocol.

- `wsTransport({ auth })` becomes `createSyncClient({ auth })`; a custom URL
  goes in `createSyncClient({ transport: wsTransport(url) })`.
- `sync={{ transport }}` and `useWorkspace({ transport })` take `client`
  instead. Without it, the page shares one default client.
- `sync={{ collab }}` becomes `createSyncClient({ collab })`.
- `createFileSession` becomes `client.open(path, { editor })`, returning a
  `SyncDocument`; `document.opened` resolves `{ text, writable }`. The client
  holds one document per path. `SessionStatus` is now `DocumentStatus` and
  `SyncedDocument` is `DocumentEditor`.
- `createCollabSession`, the `@fumadocs-editor/core/collab` entry and the
  `CollabUser` type are removed: `client.open` on a collab client, then
  `document.collab()`; the user type is `SyncUser`.
- `ConnectionStatus` is `connecting`, `online`, `offline` or `denied`.

## @fumadocs-editor/ui@0.3.0

### Edit the sidebar from the file list

The studio's file list now edits `meta.json` and the pages it orders.

### Unknown JSX is edited as source

An element with no registered spec keeps its children editable; its tags show as source while the caret is inside. Names and attributes are edited in place, and a tag whose brackets break is removed together with its partner, so the document always re-parses. The `mdxJsxTextElement` node is gone: inline tags carry the `mdxJsxTag` mark and block tags are `mdxJsxTagBlock` blocks around the element's children.

## @fumadocs-editor/ui@0.2.0

### Compose the editor from parts

`MdxEditor` is now a preset over exported parts: `MdxEditor.Root` owns the
document (parse, sync, collab, the ref) and renders no chrome;
`MdxEditor.Visual`, `MdxEditor.Source`, `MdxEditor.Status` and
`MdxEditor.Tabs` render inside it, in any layout, both surfaces at once if
you want a split view. `useSourceText()`, `useSyncStatus()` and
`useEditorMode()` back chrome of your own, a CodeMirror source pane for
example.

The document is the truth and the source is a projection: visual edits
serialize into the text, text edits parse back into the document, and text
that does not parse leaves the document alone and reports the error.

Under the hood the root is now a plain document store; the parts and hooks
subscribe to it, so a source-only or a split host pays for nothing it does
not render.

## @fumadocs-editor/ui@0.1.1

### Studio starts under every install layout

`pnpx @fumadocs-editor/studio` died on startup with pnpm 11: its global
virtual store links only declared dependencies, and `@tiptap/y-tiptap` imports
`prosemirror-transform` without declaring it. npm, bun and hoisted pnpm
installs hid the bug.

- **`@fumadocs-editor/core`**: the Yjs binding (`@tiptap/y-tiptap` and the
  collaboration extensions) is bundled once, with its ProseMirror imports
  routed to `@tiptap/pm`. New: `createCollabSession(...).extensions(caret?)`
  returns the editor extensions for a session.
- **`@fumadocs-editor/ui`**: takes the collaboration extensions from the
  session; `yjs` and the `@tiptap` collaboration packages are no longer
  dependencies.
- **`@fumadocs-editor/studio`**: the dev server serves the assets of every
  package it loads a module from (fonts referenced by stylesheets) instead of
  guessing an install root, so packages spread across pnpm's global store or
  an npx cache resolve.

## @fumadocs-editor/ui@0.1.0

### Initial release

WYSIWYG editor for Fumadocs MDX.

- **`@fumadocs-editor/ui`**: React editor. Prose, code, tables, MDX
  components in place. Slash menu, selection toolbar, mobile bar. Untouched
  blocks serialize byte-for-byte. Custom components: spec + renderer.
- **`@fumadocs-editor/core`**: parse, incremental serialize, component specs,
  dialects (math, directive admonitions, files fences, heading suffixes). FS
  mirror with CAS autosave and block-level merge, Yjs collab, server auth with
  per-doc scopes.
