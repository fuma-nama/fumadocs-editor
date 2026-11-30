## @fumadocs-editor/core@0.6.1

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

## @fumadocs-editor/core@0.6.0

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

## @fumadocs-editor/core@0.5.0

### Edited loose lists stay loose

A list that was not touched kept its source, but once anything inside it
changed, the whole list was written tight: the blank lines between its items
(and between the blocks of an item) were dropped. The list and item nodes
now keep mdast's `spread` as an attribute, so an edited list is written back
the way it was parsed. Lists made in the editor are still tight, and a new
item in a loose list is loose like its neighbours.

### A document opened while the client is offline settles `opened`

`opened` settled when the client went offline or was denied after the
document was opened, but not when it was already offline: the status
listener only hears changes, and a failed reconnect keeps the status at
`offline`. Such a document stayed loading until the client came back online,
which may be never. `opened` now rejects at once when the client is already
offline or denied, so the editor falls back to its own content, and a later
answer still merges in after a reconnect.

### Manage sync connections, and hear what they change

- `SyncServer.connections()` lists the open connections, with the `request`,
  `payload` and `user` that `authenticate` saw. `close()` ends one: the client
  reconnects and `authenticate` decides again.
- `SyncServer.onChange` reports every file a connection changes, once stored:
  saves, file tree commands, and collab edits at their debounced write.
- The `setup` option is called with the server once it exists, in
  `createSyncServer`, the Vite plugin and Studio alike. What it returns runs,
  and is awaited, when the server closes. Studio's `server` config now takes
  every sync server option.

### Keep the synced files anywhere with `storage`

Every file the sync server reads or writes now goes through one `SyncStorage`:
list, read, write, delete and an optional `watch`. `root` is shorthand for
`storage: fsStorage(root)`. Pass your own to use a database or a bucket, or
wrap `fsStorage`. `read` may stream, so a large file never sits in memory:
assets stream, titles come from the first 4 KB, and a file changed outside the
server is read only while an editor has it open.

### Storage fixes

- An outside change back to the text the server last wrote was ignored.
- Reads could see a file the server was halfway through writing.
- A collab save that failed was never retried.
- `meta.json` was rewritten outside the per-file lock, so a save could be lost.
- Deleting a page while someone opened it could bring it back.
- Two uploads of one name in the same millisecond replaced one another.
- `.env` and other dot or `node_modules` paths could be read and written
  through the file resource and the asset endpoint. They are now refused.
- Errors no longer show the server's paths.

### Write access is reported again after a reconnect

Only the first answer's `writable` reached the host, so a writer who came back
as a reader kept an editable editor whose saves were refused and retried.
`SyncDocument.writable()` now follows every answer, a file document holds its
saves while it is `false`, and `sync.onWritable` in `@fumadocs-editor/ui`
reports it once the document is open, then on every change.

## @fumadocs-editor/core@0.4.2

### `mkdir` checks write access to the folder's `meta.json`

The tree `mkdir` command creates both `<dir>/meta.json` and `<dir>/index.mdx`,
but only checked `SyncScope.write` on `index.mdx`. A scope that allowed
`index.mdx` and denied `meta.json` could still create `meta.json` this way.
`mkdir` now requires write access to both paths before it creates anything.

## @fumadocs-editor/core@0.4.1

### Blocks after a nested list stay in their list item

An edited list is written tight, so a paragraph or other block after a
nested list inside a list item lost its blank line and re-parsed as part
of the nested list's last item. The serializer now keeps one blank line
between a nested list and the next block in the same item.

## @fumadocs-editor/core@0.4.0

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

## @fumadocs-editor/core@0.3.0

### Edit the sidebar from the file list

The studio's file list now edits `meta.json` and the pages it orders.

### Unknown JSX is edited as source

An element with no registered spec keeps its children editable; its tags show as source while the caret is inside. Names and attributes are edited in place, and a tag whose brackets break is removed together with its partner, so the document always re-parses. The `mdxJsxTextElement` node is gone: inline tags carry the `mdxJsxTag` mark and block tags are `mdxJsxTagBlock` blocks around the element's children.

## @fumadocs-editor/core@0.2.0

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

## @fumadocs-editor/core@0.1.0

### Initial release

WYSIWYG editor for Fumadocs MDX.

- **`@fumadocs-editor/ui`**: React editor. Prose, code, tables, MDX
  components in place. Slash menu, selection toolbar, mobile bar. Untouched
  blocks serialize byte-for-byte. Custom components: spec + renderer.
- **`@fumadocs-editor/core`**: parse, incremental serialize, component specs,
  dialects (math, directive admonitions, files fences, heading suffixes). FS
  mirror with CAS autosave and block-level merge, Yjs collab, server auth with
  per-doc scopes.
