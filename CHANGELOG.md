# Changelog

## [Unreleased]

### Added
- **YAML import.** Documents, collections and whole databases can be imported from `.yaml`/`.yml` files, as well as JSON and NDJSON
- **JSON | YAML in the document editors.** Add, edit and view a document in either format; switching tab converts the text, and `ObjectId(…)`/`ISODate(…)` work in both. In YAML the Changes panel has no line numbers

## [1.14.0] - 2026-12-07

### Added
- **Your own sounds.** Appearance settings → Sounds: replace the connect, disconnect, refresh, success or error sound with an mp3, wav or ogg file (max 5 MB), test it, or reset it to the default. The file is copied into the app's settings folder, so moving the original does not break it
- **Retro theme.** A fifth theme, from the gamepad button in the sidebar or "Theme: retro" in the command palette: neon 8-bit palette on near-black purple, square corners, monospace UI, and its own 8-bit sounds for connect, disconnect, refresh, success and error (a sound you chose yourself still wins)

## [1.13.1] - 2026-11-17

### Fixed
- **Script output uses the whole pane.** When a query terminal script only prints (no result), its output now fills the area below the editor instead of stopping at 40% of it

## [1.13.0] - 2026-11-17

### Added
- **Shell on a database.** Right-click a database → Open shell: a query terminal where `db` is that database, with no collection to pick first, for scripts that touch several collections
- **Format in the query terminal.** The Format button (or Shift+Alt+F) reformats the script. Shift+Alt+F also formats an aggregation stage body
- **Copy query results.** The query terminal's Copy button puts the result on the clipboard as JSON, with `ObjectId(…)`/`ISODate(…)` as the editors write them

## [1.12.3] - 2026-11-17

### Changed
- **Exported `.uri` files match the common format more closely**: each line carries `3t.uriVersion=3`, and certificate paths are written with plain `/` instead of `%2F`

## [1.12.2] - 2026-11-17

### Fixed
- **Connection export keeps everything.** A `.uri` export now carries the client certificate's key password, the per-connection icon colors and the folder colors too, and Import restores them (folders it creates get their color back; folders that already exist keep theirs). The export toast warns when the file holds a certificate password, as it already did for URI passwords

## [1.12.1] - 2026-11-17

### Changed
- **Collections open on double click.** A single click in the sidebar only selects the collection (F2, Del, Ctrl+C, Ctrl+D still act on it), so browsing the tree no longer opens a tab per click. Enter and the context menu's Open still open it
- **Duplicate suggests `Copy_<name>`** instead of `<name>_copy`

## [1.12.0] - 2026-11-16

### Added
- **Edit a user's roles.** In Manage users, the pencil next to a user opens their current roles: add some, remove others, then Save. Before anything is written the app lists what will be granted and what revoked. The password is not touched, so there is no longer any need to drop and recreate the user
- **Roles on any database.** Each role is a role name plus its database, so `readAnyDatabase@admin` or `read@another_db` can be given from any database. Picking an admin-only built-in (`readAnyDatabase`, `clusterMonitor`, `root`…) moves it to `admin` on its own. The picker also offers the database's custom roles
- **A new user can have several roles**, with the same editor
- **Role and database pickers you can type into.** In the role editor, both the role and its database open a list (the server's databases, the open one and `admin` first) that filters as you type; arrows move, Enter picks, Esc closes just the list. The index field picker works the same way now

### Changed
- **The About cube spins twice as fast when clicked** (up to 16× instead of 8×)

## [1.11.0] - 2026-11-03

### Added
- **JSON view.** Next to Table and Tree, the documents of the page as one read-only JSON array. The view you pick is remembered
- **Edit a value in place.** Double-click a cell in the table, or a value in the tree, to edit just that field: type the value, pick its type (String, Number, Boolean, Date, ObjectId, Null, Object, Array), Enter saves, Esc cancels. Only that field is written (`$set`), so hidden fields and other people's changes to other fields are left alone. Objects and arrays open in a dialog
- **Right-click a field** for Edit value, Set to null, Rename field, Remove field, Add field, Copy value, Copy field path and Filter on this value, followed by the usual document actions
- **Tree view as a Key / Value / Type grid**, with the document's position in the result and a type for every value
- **Colours per type in the JSON.** In the JSON view, the document viewer and editor, keys, strings, numbers, booleans, null, ObjectIds and dates each have their own colour, in every theme (all readable at 4.5:1 or better). Dates in the tree and table get their own colour too, separate from ObjectIds
- **The About cube spins faster when clicked**, for a few seconds, then slows back down to its usual speed
- **Keyboard in the table:** click a cell, move with the arrows, Enter or F2 to edit it

### Changed
- **Bigger collection tabs.** Documents, Query, Aggregation, Schema, Indexes and Stats are larger, with bigger icons that follow the text size setting, and the active one is highlighted
- In the table, double-clicking a cell edits that value; double-click the `_id` cell (or Ctrl+J) to open the whole document
- In the tree, double-clicking a value now edits it (on a writable connection). To filter on a field use its funnel button or drag it into the query panel, as before
- "Add field" opens a small dialog (name, type, value) instead of the document editor

### Removed
- **Reopening the last session on startup.** The app no longer reconnects the connections that were open at the last close, nor reopens their tabs: every start is clean. The "Reopen last session on startup" setting is gone

### Fixed
- **The query terminal accepts shell syntax.** `db.ENTI.updateMany(…)` failed with "Cannot read properties of undefined", because only `db.collection("ENTI")` worked and only a single expression. Now `db.<collection>` works, along with several statements, `const`/`let`, `print`/`printjson`, `ObjectId("…")`/`ISODate("…")`, `count`/`insert`/`update`/`remove` and `find(filter, projection)`. Calls are awaited for you, so `r.modifiedCount` is the number and not a Promise. What `print` writes is shown above the result. `db.collection("…")` still works
- **Switching theme updated the editors one switch late.** The editors picked their colours before the new theme was applied
- **MongoDB connections are closed when the app quits.** They used to be dropped with the process; now each one is closed properly first (waiting at most 2 seconds, so an unreachable server cannot keep the app from closing)
- **A fast double-click could act on the wrong document.** Selecting a row showed the selection bar above the list and pushed it down, so the second click landed on the row above. The selection bar now floats over the bottom of the list, centred on it and on one line

## [1.10.0] - 2026-10-26

### Added
- **Export connections.** The connection manager has an "Export" button (every connection), "Export folder…" on a folder's right-click menu (the folder and its subfolders) and "Export to file…" on a connection's. The file is in Studio 3T's `.uri` format, the same one Import reads, so it can be imported back here or into Studio 3T with names, folders, colors and TLS settings. The file contains the connections' passwords
- **Copy a connection's URI.** "Copy URI" on a connection's right-click menu in the connection manager

## [1.9.2] - 2026-10-23

### Fixed
- **A very long filter value no longer takes over the screen.** A condition with a value thousands of characters long made the status bar grow until it covered the query panel and nothing could be clicked. The status bar and the query preview now cut long values with "…", and clicking either one opens the filter and sort in full (the modal is now called "Filter & sort (JSON)" and wraps long lines)

## [1.9.1] - 2026-10-21

### Added
- **Double-click a field in a document to filter on it.** In the tree view, double-clicking a field adds a condition on that field and value to the query panel, like the funnel button — dragging still works

## [1.9.0] - 2026-10-21

### Added
- **Choose whether the last session comes back on startup.** Settings → Appearance has a "Reopen last session on startup" option (on by default). When on, the app reconnects every connection that was connected when you closed it — now including connections with no open tab, which used to be forgotten — and reopens its tabs; when off, it starts disconnected
- **The document editor's list of changes shows the changed line.** Each entry in "Changes" shows its line number and the line as it reads in the editor (`"city": "Milan",`); clicking the number jumps to that line

### Changed
- **Text filters start at "contains".** A new condition on a text field in the query panel now uses "contains" instead of "equals"; "equals" is still in the list
- **Filtering an array by "contains" matches part of any element** (case doesn't matter), and a new "has element" operator matches a whole element exactly. Dragging or filtering an array element from the tree now filters on the array field (`tags`, `items.name`) instead of a fixed position (`tags.0`)

### Fixed
- **Checkboxes in Settings are aligned with their text** instead of being stretched across the row

### Security
- **Electron updated to 45** (from 42), with the newer Chromium and its security fixes

## [1.8.3] - 2026-10-13

### Changed
- **Connections inside a folder are listed alphabetically** in the connection manager (case doesn't matter, `prod2` comes before `prod10`)
- **Find in a document's Edit / View window jumps to the first match while you type**, and shows which match is selected out of how many (`3 / 12`) as you move with the arrows or Enter. Before, the first Enter skipped straight to the second match

### Fixed
- **JSON errors in the document editor no longer overflow the window.** The full message is now shown, wrapped, between the toolbar and the JSON (Edit and Add document); the toolbar keeps a short "Invalid" badge, with the message on hover

## [1.8.2] - 2026-10-13

### Security
- **Electron updated to 42.11.12** (from 42.3.0), with its security fixes, and the build toolchain's vulnerable dependencies updated (`tar`, `undici`, `axios`, `@xmldom/xmldom`, `js-yaml`, `vite`…). No change in how the app works

## [1.8.1] - 2026-10-13

### Added
- **Edit the sort as JSON too.** The filter's JSON window used to show the sort only as a read-only hint; it now has a second editor for it (`{"createdAt": -1, "name": 1}`), and Apply puts both the filter and the sort back into the query panel

### Fixed
- **Folder contents are indented in the connection manager.** Connections inside a folder started almost at the same column as the folder itself; they now sit under the folder icon, with a guide line

## [1.8.0] - 2026-10-12

### Added
- **Edit the filter as JSON.** A JSON button in the query panel (and the "expand" link on the query preview) opens the filter indented, with `ObjectId("…")` and `ISODate("…")`, to read, copy or change. Apply puts it back into the panel as conditions; what the builder cannot show as conditions (`$elemMatch`, `$expr`, nested logic…) is kept as a "Custom JSON filter" card — only that part: in `{"status": "open", "tags": {"$elemMatch": …}}` the `status` still becomes a normal condition — and conditions added afterwards are ANDed with it
- **Resizable query panel**: drag its left edge to widen it, double-click the edge to go back to the default; the width is remembered
- **Sort in the query panel.** The Query panel (Filter) has a Sort section: add one or more fields, pick ascending or descending for each, move them up or down to decide which one sorts first, remove them. It is the same sort the column headers set, so the two always agree, and it applies straight away. Saved and recent queries remember it
- **Filter from the tree view.** A field in a document now shows it can be dragged (grab cursor, highlight, a tooltip), and dragging it opens the filter panel and lights up where to drop it — before, the panel had to be open already or there was nowhere to drop. A funnel icon on hover adds `field = value` in one click, nested fields included
- **What an ObjectId says about itself, on hover**: creation date (local and UTC), timestamp, machine, PID and counter, in the tree, the collapsed document header and the table. On ids from current drivers machine and PID are a random per-process value, and the tooltip says so
- **Search collections across every database of a connection.** The sidebar search box ("Search databases and collections…") used to find a collection only in databases you had already expanded; typing a term now fetches the collection lists of all the others in the background, and opens the databases that hold a match, showing just the matching collections

### Changed
- **The query panel is open by default** when you open a collection
- **Reset clears the sort too**, not just the filter conditions, now that the sort lives in the query panel
- **Collections are indented under their database** in the sidebar tree, with their icon lined up under the database name, so the two levels no longer start at the same column
- **Bigger Test Connection log**, in both the new and the edit connection window: taller, resizable by dragging its corner, and scrolled into view as soon as a test starts

### Fixed
- **Connections imported from Studio 3T with `sslInvalidHostNameAllowed=true` now connect.** The MongoDB Node driver refused the whole connection string ("option sslinvalidhostnameallowed is not supported") before even trying the server; the option is now translated to its Node equivalent, `tlsAllowInvalidHostnames`. Works for already-saved connections too, no re-import needed
- **Test Connection no longer gets stuck on "Testing…".** A connection string the driver could not parse made the test hang forever without a word; the error now shows up in the log and the button comes back
- **Dates stay dates when you edit a document.** They were shown as plain strings (`"2022-04-26T16:18:05.988Z"`) and saved back that way, so every save turned a date field into a string. They now show as `ISODate("…")`, like in Studio 3T and the shell, and are saved as real dates — `ISODate("2022-04-26T16:18:05.988+0000")` pasted from Studio 3T works too. Same for copy/paste of documents and JSON export (`{"$date": …}`); CSV still writes the plain ISO string. Documents already saved with an earlier version keep the string: this fix does not convert them back
- **Filtering on a date field returns results.** A date condition from the query builder reached the server as an empty object and matched nothing

## [1.7.2] - 2026-10-07

### Added
- **A success sound when Test Connection works**, to pair with the error sound on a failed test. Off together with the other sounds in Appearance (`Ctrl+,`)
- **Double-click the Edit window's title bar to maximize it**, and again to restore — like a native window

## [1.7.1] - 2026-10-07

### Added
- **Expand all / Collapse all in the document Edit and View windows.** Collapse folds the whole document down to one line, root included
- **The View window can fold too** — it now uses the same editor as Edit, read-only, with find matches highlighted and Enter / Shift+Enter to step through them

### Fixed
- **The fold controls in the document editor showed up as empty squares.** They are now a boxed − on an open section and a boxed + on a closed one, in the theme's colours
- **The Edit window's header no longer runs out of the window** when it isn't maximized: on a narrow window the actions move to a second row instead of pushing past the edge

## [1.7.0] - 2026-10-07

### Added
- **Sounds on connect, disconnect, tree refresh and connection errors** — a failed test, a timeout, a server that drops and won't come back. Can be turned off in Appearance (`Ctrl+,`)
- **Text size setting** in Appearance — 80%, 100% or 120% — scales the text across the whole app
- **An easter egg.** Hint: some things keep turning even when nobody's looking — give them a nudge

### Changed
- **Bigger text by default.** The new 100% is 20% larger than the previous fixed size
- **Collections in the sidebar tree use the same font size as databases**, instead of a size smaller

## [1.6.6] - 2026-09-03

### Fixed
- **The AppImage's sandbox crash from the GNOME dash/search, this time confirmed at the source.** 1.6.5's `ELECTRON_DISABLE_SANDBOX` env var (set from JS) turned out not to reliably reach whatever handles the sandbox transition for that launch path — same FATAL, reproduced again. The two switches that actually fix it, `--no-sandbox --disable-namespace-sandbox`, only work when they're on the process's *real* command line from the start, which a JS-side `app.commandLine.appendSwitch()` call doesn't guarantee. They're no longer forced in app code at all — a plain launch (double-click, terminal, the app's own self-relaunch after an update) needs no override and keeps the full sandbox, verified. Only `INSTALL_LINUX.md`'s desktop-entry instructions carry the two switches now, in the one place they're actually needed: the `Exec=` line GNOME's dash/search runs. `build.appImage.executableArgs` also sets them as the AppImage's own internal default, for any desktop-integration tool that reads that instead

## [1.6.5] - 2026-09-03

### Fixed
- **The AppImage's sandbox crash, for the launch path that actually mattered.** 1.6.4 fixed direct/terminal launches but not GNOME's dash/search: that path runs the app in a systemd scope that transitions into a restricted AppArmor profile denying `CAP_SYS_ADMIN`, breaking Chromium's namespace-sandbox fallback too, so it fell through to requiring the (unusable, read-only-mounted) SUID helper and aborted — the exact FATAL from 1.6.1, just via a different launcher than the one already tested. Switched from the `app.commandLine` no-sandbox switch (which caused 1.6.3/1.6.4's shared-memory bugs) to the `ELECTRON_DISABLE_SANDBOX` environment variable, which Electron reads before any of Chromium's sandbox or shared-memory-broker setup runs — verified with no AppArmor `userns_create` attempt at all, launched exactly as GNOME launches it (desktop entry, "Application launched by gnome-shell" scope)

### Changed
- **The changelog and update-notes viewers render markdown now** instead of dumping raw `### heading` / `- bullet` / `**bold**` text with the asterisks and hashes showing

## [1.6.4] - 2026-09-03

### Fixed
- **The AppImage's white screen on launch, for real this time.** 1.6.3's `--disable-dev-shm-usage` only moved the symptom (from `/dev/shm` to `/tmp`) — the GPU process still spun forever failing to create shared memory, and disabling GPU acceleration just moved the same failure to the renderer instead, which crashed outright. The actual cause was forcing `--no-sandbox` in the first place (added in 1.6.1 for a different, real bug): with the sandbox off, Chromium's child processes self-manage shared memory via a POSIX `shm_open()` path that fails on this kind of host. Current Electron/Chromium's own sandbox init already falls back to an unprivileged user-namespace sandbox when the SUID helper isn't usable — verified working even from the AppImage's real read-only, `nosuid`-mounted squashfs, launched the same way GNOME launches it (desktop entry, systemd scope). The forced `--no-sandbox` is removed; Chromium's own detection is trusted to disable sandboxing only where it truly can't run

## [1.6.3] - 2026-09-03

### Fixed
- **A pinned AppImage launcher would stop working after an update**, failing with "Program … not found". electron-builder's default AppImage name bakes in the version (`BoxyNoSql-1.6.0.AppImage`), and electron-updater's self-updater only overwrites the running file in place when its name has no version — with a versioned name, it instead deleted the old file and wrote the new one under a new filename, orphaning any taskbar/dash pin that pointed at the old path. The AppImage now always builds as `BoxyNoSql.AppImage`, so updates overwrite the same file and a pin survives them
- **The AppImage build could crash on launch with a white screen**, Chromium aborting fatally on shared memory ("Creating shared memory in /dev/shm/… failed") even when `/dev/shm` had normal permissions. A side effect of running with the sandbox off (see 1.6.1) — `--disable-dev-shm-usage` keeps Chromium's anonymous shared memory off `/dev/shm` entirely, same workaround long used for Chrome in containers/CI

## [1.6.2] - 2026-09-03

### Fixed
- **`fast-uri` forced past six SSRF/host-confusion advisories** (GHSA-f65p-4m7j-42xc and five related). Transitive via `electron-store` → `conf` → `ajv`/`ajv-formats`, and the only open Dependabot alert whose dependency actually ships in the packaged app — everything else flagged lives in the electron-builder/vite build toolchain and isn't distributed. Overridden to `^4.1.3`, the first fixed line

## [1.6.1] - 2026-09-03

### Added
- **See what changed after an update.** The first launch after an auto-update shows a "what's new" popup scoped to the versions since you last opened it; a "Changelog" button in About opens the full history on demand. Reads `CHANGELOG.md` itself — this file — so there's nothing else to keep in sync

### Fixed
- **The AppImage build wouldn't start on Ubuntu 24.04+** (`FATAL: sandbox/linux/suid/client/setuid_sandbox_host.cc`). The SUID sandbox helper ships inside the squashfs and remounts at a fresh `/tmp/.mount_XXXXXX` path on every launch, so — unlike the `.deb`, whose postinst fixes its ownership once at install time — it can never be corrected; Chromium aborts rather than run unsandboxed, and Ubuntu 24.04's AppArmor also blocks the unprivileged-userns fallback outright. The sandbox is now disabled specifically on the AppImage build (detected via `process.env.APPIMAGE`, including on the app's own self-relaunch after an update) — the `.deb` and Windows builds are unaffected

## [1.6.0] - 2026-09-03

### Added
- **Fold/collapse in the add/edit document JSON editor.** The hand-rolled textarea+`<pre>` editor is now Monaco, same as the query terminal and aggregation stage bodies, so a document with nested objects can be collapsed instead of scrolled past. Ctrl+F still opens the modal's own find bar (remapped from Monaco's default find widget) and Ctrl+Enter/Alt+Enter still save
- **Remove a connection from the welcome screen's recents** without touching the connection itself — right-click a card, or the now-always-visible ✕ (0.6 opacity, full on hover/focus). The recents list has no history log of its own (it is derived live from each connection's `lastConnectedAt`), so this records the timestamp that was on screen when dismissed; a later real connect bumps `lastConnectedAt` past that mark and the card comes back on its own

### Fixed
- **`ObjectId("…")`/`ISODate("…")` red-squiggled as invalid JSON** in both the new document editor and the aggregation stage editor. Both share one process-wide `jsonDefaults` diagnostics setting; it validated strict JSON, which the app's own shell-style extended dialect is not. The app already shows its own dialect-aware validity status next to the editor, so Monaco's diagnostics were only ever redundant or wrong — turned off in both places together, so one editor mounting can't silently re-enable it for the other
- **Folding never worked in any Monaco editor in the app**, document or stage body: `folding`/`showFoldingControls` were silent no-ops because Monaco's minimal `editor.api` entry point doesn't register the folding contribution without an explicit import

## [1.5.1] - 2026-08-09

### Fixed
- **Smaller installers, and local builds no longer pack the previous one inside themselves.** `build.files` was `dist/**/*`, and a local `dist/` still held the output of a 1.0.0 build from when electron-builder wrote there — a whole `linux-unpacked` tree and a 297 MB `.deb` — so every *local* build swept them into its own `app.asar` (AppImage 837 MB, `app.asar` 1.2 GB). CI was never affected: it builds from a clean checkout. The file list is explicit now (`dist/main`, `dist/renderer`, `package.json`), which also stops a stale build directory from ever being packaged again, and `node_modules/monaco-editor` is excluded since Vite already bundles Monaco and its workers into `dist/renderer`. That last part is what shrinks the *published* artifacts: AppImage 143.6 MB → 126.4 MB, `.deb` 112 MB → 98 MB (≈12%); a local build now matches CI at 126 MB instead of 837 MB

## [1.5.0] - 2026-08-09

### Added
- **Several connections open at once** — `databases`, `expandedDbs` and `collections` are per connection, so the sidebar shows one database tree per connected server instead of swapping between them
- **Cross-connection copy** of a collection or a whole database (data + indexes), streamed through the main process in batches, so source and target can be different servers
- **Connection health and auto-reconnect** — a connection-loss-shaped error retries `connect-db` once and replays the call before giving up, and the sidebar shows "Reconnecting…" / "Connection lost"
- **Pinned collections** — the ones you actually work on stay above the tree, per connection
- **Reopen the last session** — the tabs that were open at exit come back, reconnecting whichever connections they need
- **Sort and field visibility in the document list** — click a column header to sort (ascending → descending → off, shift-click for a second key), or use the toolbar "Fields" popover, which is also the only sort UI in tree view. Hidden fields are remembered per collection. Both are applied server-side: sorting only the current page would order 20 documents out of the whole collection. Opening a document for edit/view re-reads it whole, so saving with fields hidden cannot drop them
- **Query history and saved queries** (`utils/queryHistory.ts` + `QueryHistoryMenu`) — every filter, query and pipeline you run is kept per collection, re-running an identical one bumps it instead of duplicating, and the good ones can be named and reused across restarts. Shared by the documents filter, the query terminal and the aggregation builder
- **Export what you are looking at** — JSON / NDJSON / CSV through a native save dialog: the current filtered and sorted view (with only the visible fields), the whole collection, or a query/aggregation result. Documents stream from the cursor straight to the file, so a 50k-document export never becomes 50k objects in the renderer; CSV takes a second pass to build a header covering every field
- **Typed confirmation on destructive actions** — drop and clear ask you to retype the database or collection name and show how many documents are about to go (counts come from collection metadata, so the dialog opens instantly even on a 50k collection)
- **A real editor for aggregation stages** — Monaco per stage with completions for stage and expression operators and for the collection's own fields (`field` and `$field`), stage templates, reorder, per-stage JSON errors, and **a document counter per stage** after each run (`$out`/`$merge` and everything after them are not re-run just to be counted)
- **Read-only connections** — a per-connection flag that refuses every write in the main process, not just in the UI: 18 write handlers check it, and the query terminal gets a proxied `db` whose write methods throw. Copying *from* a read-only connection is allowed, copying *to* one is not
- **Toasts** — non-blocking status messages. Copying a database or collection now says what went on the clipboard and from which connection
- **Node tooltips in the sidebar** — a connection shows its folder path inline, and every connection/database/collection carries a tooltip with connection, folder, server and path, so two connections holding a `testdb` are no longer indistinguishable. The server line shows `user@host`, never the password
- **Bulk field edit** — set, rename or unset a field across the selected documents, with the update document shown before it runs
- **Schema explorer** — a Schema tab that samples the collection and lists every field with its types, how many of the sampled documents have it and a few example values
- **Command palette (`Ctrl+P`)** — fuzzy jump to any connection, database, collection or action without walking the tree
- **Explain plan** — an Explain button in the documents, query and aggregation views runs `explain('executionStats')` on whatever is currently in them and shows the winning plan stage by stage, the index it used (or the collection scan it did not avoid), documents and index keys examined, timings, and a verdict when far more is read than returned — the raw output is one click below, and copyable. The documents view explains the same filter, sort and projection the list itself runs, so the answer is about the query you are actually looking at. Explaining is a read and works on read-only connections; a query-terminal explain evals against the read-only proxy whatever the connection's flag, so an `insertOne` left in the editor cannot run, and a `$out`/`$merge` pipeline is refused instead of being half-executed
- **Large pages without the freeze** — both document views are windowed (`utils/virtualList.ts` + `components/VirtualRows.tsx`): only the rows near the viewport are in the DOM, with fillers standing in for the rest so the scrollbar still spans the page. A 5000-document page went from ~30k DOM nodes (table) / ~70k (tree) to a couple of hundred. Row heights are measured rather than assumed, because a tree row grows when its document is expanded and a fixed-height virtualizer would misplace everything under it; pages of 200 rows or fewer are left exactly as they were. Selection is unaffected — it was always keyed by the index into the page, not by what is mounted, so select-all, shift-ranges, the bulk bar count and bulk copy/delete still cover documents that are nowhere in the DOM
- `npm run check` — typecheck main + renderer and run the tests in one command
- **Lint** — ESLint 9 (flat config, `typescript-eslint` + `eslint-plugin-react-hooks`) covering both `src/main` and `src/renderer`, wired into `npm run check` via a new `npm run lint`

### Changed
- **Escape cancels everywhere.** Handlers now form a stack, so a confirmation opened on top of a modal takes one Escape and closes only itself, and a modal that is busy writing swallows the key instead of letting it through. Escape also closes the document editor (through the same "discard changes?" path as its Cancel button), the add/view modals, the query preview and the popovers
- **`Alt+Enter` runs** in the documents, query and aggregation views — including from inside a Monaco editor and from inside a filter field. `Ctrl+Enter` still works in the editors
- **Copy/paste of a database or collection asks first**, naming both ends (`From:` / `To:`), and afterwards refreshes the whole target connection — refreshing only the target database left a copied database invisible until a manual refresh

### Fixed
- **Window-level shortcuts fired in every open tab.** `MainContent` keeps every tab ever opened mounted, so `Ctrl+D`, `Delete` and the clipboard shortcuts were bound once per documents tab; views now bind them only while they are the tab on screen
- **An emptied Limit field fetched the whole collection.** `Number('')` is `0`, and `limit: 0` means "no limit" to MongoDB; the field now clamps to 1

## [1.4.2] - 2026-07-29

### Added
- **Keyboard shortcuts cheat sheet (F1)** — overlay listing every shortcut registered across the app, also reachable from a sidebar icon
- **Guided first run**: the welcome screen offers "Add a connection" and a one-click `mongodb://localhost:27017` quick connect when no connection is saved yet; once connections exist, it lists the last 10 used (with folder and color) for one-click reconnect when nothing is currently connected
- **CSV/TSV import** with a column-to-field mapping step (type auto-detected per column: string/number/boolean/date/ObjectId), from the database context menu (new collection) and the collection context menu (append), alongside the existing JSON/NDJSON import

### Changed
- Connection manager: "Duplicate" renamed to "Clone", now also available as a dedicated row icon (not just the context menu); added an X button to close the window

## [1.4.0] - 2026-07-29

### Added
- **Connection string breakdown**: the connection form now parses the URI into individual fields (scheme, hosts, replicaSet, directConnection, appName, compressors, auth, options) alongside the raw string, kept in sync both ways
- **Duplicate connection** — the connection manager's right-click menu gained a "Duplicate" action, cloning the connection with a `(copy)` suffix instead of requiring the URI to be re-entered by hand
- Line numbers in the query/aggregation Monaco editor

### Fixed
- Tab bar contrast in the active/inactive tab labels

## [1.3.0] - 2026-07-28

### Added
- **Update check on startup** (`src/main/updater.ts` + `utils/updates.ts` + `UpdateModal`): 3 s after launch the app asks GitHub whether a newer version exists and, if so, shows the version, the release notes and a download button — silently doing nothing when it is already current or offline. Two backends, picked by `canAutoInstall()`: **electron-updater** where it can replace the running build (Windows NSIS, Linux AppImage — both read the `latest-*.yml` the release workflow publishes), which downloads with a progress bar and installs on restart (or on the next quit); and the plain **GitHub releases API** everywhere else — a `.deb` install or an unpackaged dev run — which only notifies and opens the download page. `.deb` is deliberately excluded from self-updating: it would need `pkexec dpkg -i` and a password prompt
- About gained **Check for updates** (reports "you're up to date" and errors too, and reconsiders a skipped version) and a **Check on startup** toggle; "Skip this version" is remembered in `localStorage`
- **Tree refresh** — a collection another client creates or drops was invisible until you reconnected, since nothing polls MongoDB. The sidebar toolbar gained a Refresh button (`F5` / `Ctrl+R`) that re-lists the databases plus the collections of every *expanded* database and evicts databases that vanished; the database context menu gained "Refresh collections" for one database
- **Right-click menu in text fields**: Electron ships no default context menu, so cut/copy/paste with the mouse was simply unavailable. `enableEditContextMenu()` in `main.ts` pops a native undo/redo/cut/copy/paste/select-all menu, but only when `params.isEditable` — elsewhere the renderer draws its own menus and the two would stack

### Fixed
- **Global shortcuts stole keys from text fields.** `DocumentsView` binds its shortcuts on `window` and did not check where the event came from, so `Ctrl+V` (always) and `Ctrl+C` / `Delete` / `Backspace` (with documents selected) fired while you were typing — which is why `Delete` inside the Edit or Add-document editor tried to delete the *document* instead of a character, and why pasting text into a filter box did not work. Every window-level handler (`DocumentsView` and `App.tsx`) now bails out first via `isTypingTarget()` (`utils/dom.ts`), and `Escape` still closes the open editor from inside its textarea

### Changed
- `vitest.config.ts` moved to `test.projects` (**main** in `node`, **renderer** in `jsdom` with the jest-dom setup file). `environmentMatchGlobs` is a no-op on Vitest 4, so renderer tests had silently been running without a DOM

## [1.2.0] - 2026-07-28

### Added
- `Alt+E` edits the focused connection in the manager (shown in its context menu and on the pencil's tooltip), alongside the existing `Enter` to connect/disconnect
- **Search in the connection manager**: contains-match on the connection name **and** on every host in its URI, so `mongo02` or `10.157` find a connection whose name says nothing about the machine. Folders holding a match are auto-expanded while searching (a hit inside a collapsed folder would read as no result) and the header shows `N of M`
- **TLS / certificate connections**: connections carry `tls`, `tlsCertificateKeyFile` (+ password), `tlsCAFile`, `tlsAllowInvalidCertificates` and `tlsServername` (SNI); the connection form is now tabbed (General / TLS / Appearance) and the TLS tab edits them, with a native file picker (`pick-certificate-file` IPC — the renderer cannot read a `File`'s path since Electron 32). Certificate paths are checked before connecting so a wrong path says which file is missing, and `test-connection` logs the TLS setup it is using. The `.uri` importer lifts `ssl`/`tls`, `3t.clientCertPath` and `3t.sniName` onto the connection
- **About dialog** (sidebar `?`): app version, build date (mtime of the shipped main bundle), author, license, repository, platform and Electron/Chromium/Node versions, from a new `get-app-info` IPC — plus the logo rebuilt as a spinning 3D box in the brand colours
- Connection errors now explain TLS failures: "self signed certificate in certificate chain" points at the CA file field and the accept-invalid checkbox

### Changed
- Connection-manager folders now start **collapsed** — with several imported groups an all-open tree buried the connections. Folders created afterwards (import, "New folder") still open by themselves
- **Unfiltered document totals use `estimatedDocumentCount()`** instead of `countDocuments({})`. The page itself was always paginated (`skip`+`limit`); the total was the slow part — a full scan re-run on every page change (200k docs locally: find 4 ms, `countDocuments({})` 48 ms, estimate 2 ms; the gap grows with collection size and latency). Filtered counts stay exact; approximate totals are shown as `≈N total`
- Monaco gets a real solarized theme (`boxy-solarized`) instead of falling back to `vs-dark` inside a teal UI
- `package.json`: `homepage` pointed at a repository that does not exist (`dginnasio/boxynosql`) → corrected to `davideginna/BoxyNoSql`; added the missing `"license": "MIT"`

### Fixed
- **Text colours ignored the theme in several places.** Hardcoded values outside the theme blocks — the whole context menu (`#222` background, `#ddd`/`#fff`/`#555` text), the JSON syntax highlighter (`.jk`/`.js`/`.jn`/`.jb`/`.jl`/`.jo` on the VS Code dark palette), `.tree-val-oid`, the layered JSON editor (`#cccccc`, white caret), diff colours, the find highlight, and every `color: #fff` on accent-filled buttons — now resolve through per-theme tokens (`--accent-text`, `--val-oid`, `--mark-bg`/`--mark-text` added to all four themes). Remaining inline styles in `QueryTerminal`, `AggregationBuilder` and `StatsView` moved to themed classes
- Active tab label was hardcoded white over a tint mixed with `--bg-primary`, which was unreadable in the light theme
- Clear-search buttons (`.db-search-clear`, sidebar and connection manager) rendered as filled accent buttons: the class was missing from the catch-all `button:not(...)` exclusion list, so the generic rule won
- **Clicking an already-open connection in the sidebar did nothing**, so its database tree could not be folded away — `handleSelectConnection` returned early when the id was already selected. A second click now collapses the tree (and a third re-expands it), with a chevron on the row showing the state. Collapse is tracked separately from selection: clearing `selectedConnection` would have broken the open tabs, which load their data through it
- **Theme switch buttons were invisible in three of the four themes.** `.sidebar-footer button` set `background: none; border: none` but no `color`, and buttons do not inherit `color` — so the icons fell back to the UA default (near-black), disappearing against the dark, high-contrast and solarized backgrounds. They now use `--text-secondary`, brighten to `--text-primary` on hover, and the selected theme is marked with the current theme's own `--accent` plus an accent-tinted background (the previous `--bg-hover` highlight was nearly invisible in hc and solarized)

## [1.1.0] - 2026-07-28

### Added
- **Import connections from a Studio 3T `.uri` export** (`utils/uriImport.ts` + `ImportConnectionsModal`): Import button in the connection manager parses the export file, maps `3t.group` to a (nested) folder path, `3t.defaultColor` to the connection color and `3t.connection.name` to the name, strips `3t.*` and empty query params from the stored URI, and shows a checklist preview that flags URIs already saved. Folders created during import are reused when they already exist and start expanded
- **Windows install guide** (`INSTALL_WINDOWS.md`): installer / build-from-source / CI-artifact paths, plus the `npm run dev` cmd.exe caveat
- **Cross-platform packaging**: Windows (`nsis`) electron-builder target + generated `build/icon.ico`; per-platform scripts (`electron:build:linux` / `:win` / `:all`); installers output to `release/` (no longer clobbers `dist/`)
- **GitHub Actions release workflow** (`.github/workflows/release.yml`): ubuntu + windows matrix, builds + uploads installers on `v*` tags
- **Connection manager overlay** (`ConnectionManagerModal`): all saved-connection and folder management (create/edit/delete, drag-drop, connect) moved into a dedicated modal; opened via sidebar **Manage** button or `Ctrl+M`. Sidebar now shows only connected databases
- Connection manager overlay is **resizable** (drag right edge); width persisted in `localStorage` across reopen and restart
- Per-connection host/replica-set display in the manager: lists each host (one per line) plus `SRV` and `rs:<name>` tags
- **Monochrome SVG icon set** (`Icon.tsx`) replacing every emoji across the whole app; `ContextMenu` gained `icon` + `shortcut` fields
- **Icon color customization**: Appearance settings modal (sidebar ⚙) sets database / collection icon color mode (mono / connection / custom) with a preset+hex+native color picker; per-connection overrides in the connection form. Defaults: database icon green, collection icon yellow; default connection color yellow
- **Folder edit modal** (`FolderEditModal`): change folder name + color, with an option to apply the color to all connections inside the folder
- **Copy** collection name and **Duplicate** collection (`duplicate-collection` IPC clones documents + non-`_id` indexes)
- **Keyboard shortcuts**: `Ctrl+M` manager, `Ctrl+,` appearance, `Ctrl+W` close tab, `Ctrl+1-9` switch tab; collection (focused) Enter open / F2 rename / Del drop / `Ctrl+D` duplicate / `Ctrl+C` copy name; Enter to connect/disconnect in the manager
- Connection-attempt feedback: inline "Connecting…" spinner in the sidebar while a connection is in flight
- `Esc` closes Connection / Users-Roles / Settings / Manager modals; modals with unsaved input prompt "Discard changes?" first
- Reusable inline `ColorEditor` (preset swatches + editable hex + native picker) and `ColorPickerPopup`
- **Import**: three-level JSON import
  - Documents into a collection (JSON array, single object, or NDJSON)
  - Collection into a database (creates collection, prompts for name)
  - Whole database from `{ colName: [docs], ... }` dump
  - Entry points: right-click collection / db / sidebar background; also `📥 Import` button in db-tree toolbar
- `import-collection` and `import-database` IPC handlers with `fromExtJSON` round-trip
- Per-tab state persistence: switching collections no longer loses query text, query-builder conditions, pagination, or results. Inactive tabs are hidden (`display:none`) instead of unmounted
- Per-view persistence within a tab: switching Documents ↔ Query ↔ Aggregation keeps each view mounted so filters/results survive
- Query editor: resizable splitter with mouse drag between editor and result panel, size persisted in `localStorage`
- Query editor: `Ctrl+Space` suggestions and `Ctrl+Enter` run, with fallback DOM listeners (Monaco `addCommand` alone loses `onRun` closure on re-renders)
- Query editor toolbar hint showing `[Ctrl+Space] suggestions · [Ctrl+Enter] run`
- Solarized theme (🌊) — fourth theme alongside Dark / Light / High-contrast
- JSON syntax highlighting in View/Edit document modals (keys, strings, numbers, bool, null, `ObjectId(...)`, `ISODate(...)`); layered `<pre>` + transparent `<textarea>` with scroll sync
- Shell-style `ObjectId("…")` / `ISODate("…")` display in Edit and View modals; `parseEditable` round-trips back to Extended JSON on save
- `Ctrl+A` in Documents view now selects all visible documents (not all app text); skipped when focus is on an input/textarea
- Monaco completion provider for Mongo: collection methods (`find`, `insertOne`, `aggregate`, …), cursor methods (`limit`, `sort`, …), operators (`$match`, `$set`, …), snippet placeholders, plus live field completion sampled from the current collection
- Query result table: union of keys from all rows (not just first), `ObjectId/ISODate` rendered in shell form, fallback `<pre>` for non-object results (counts, scalars)
- `PIANO_TEST.md` — complete manual test plan with Docker MongoDB setup (auth + no-auth), seed scripts, 18 sections covering every feature

### Fixed
- **Renderer build broken under Vite 8**: `vite-plugin-monaco-editor` required `esbuild` (no longer bundled by rolldown-based Vite) → added `esbuild` dev dependency
- Monaco worker bundles were written to a bogus nested path inside `src/` (plugin joined two absolute paths); fixed via `customDistPath`
- `linux.desktop` config rejected by electron-builder v26 (flat keys) → moved under `desktop.entry`
- **Context-menu actions inside the connection manager closed the whole manager.** `ContextMenu` renders inside the manager's `.modal-overlay`, whose `onClick` dismisses it, so every entry click bubbled up and unmounted the manager — taking the just-opened `FolderEditModal` with it (right-click folder → "Edit (name & color)" looked like a no-op; the pencil button worked because it sits inside `.modal`, which stops propagation). `ContextMenu` now stops click/mousedown propagation at its root, and the nested `FolderEditModal` / `ImportConnectionsModal` backdrops stop theirs, so dismissing one no longer closes the manager behind it
- Connection timeout lowered from 10s to 5s (`serverSelectionTimeoutMS` + `connectTimeoutMS` on `connect-db`); failures now show a styled, human-readable dialog (timeout / refused / auth / host-not-found) instead of a raw error string
- Switching between connected connections showed stale databases: `handleSelectConnection` now reloads the selected connection's database list
- **Production build broken**: `main.ts` loaded `../../renderer/index.html` but built layout is `dist/main/main.js` + `dist/renderer/index.html`, so packaged app showed a blank page. Path corrected to `../renderer/index.html`
- **Stats view crashed** with `TypeError: Cannot read 'size of all LSM objects'` when `wiredTiger.LSM` is absent (modern MongoDB without LSM). Added optional chaining and conditional sections; shows "No WiredTiger stats available" as a graceful fallback
- **Extended-JSON round-trip**: `insert-documents`, `update-document`, and `run-aggregation` now apply `fromExtJSON` so `{$oid}` / `{$date}` from the renderer are rehydrated to real `ObjectId` / `Date` in MongoDB (previously saved as plain objects, breaking queries)
- `show-input` IPC: replaced `ipcMain.once` with explicit listener + `settled` guard to prevent listener leaks and double-resolution when the dialog window is destroyed before the button is clicked; HTML-escape title to prevent injection
- `export-collection` CSV: escape commas/quotes/newlines per RFC-4180; union keys across all documents (was using only `Object.keys(docs[0])`)
- `MainContent.tsx`: `useEffect` without deps recomputed tab-overflow every render → now bound to `[tabs.length]`
- `DocumentsView.tsx`: removed dead `OPERATORS` const with wrong `$eq` values (never used after query-builder refactor)
- `JSON highlighter`: regex step corrupted output when quotes inside already-injected `class="jk"` attributes matched as strings; rewritten as single-pass tokenizer
- `QueryTerminal.tsx` layout: missing `flex: 1 + minHeight: 0 + overflow: hidden` on root caused Monaco (`automaticLayout: true`) to grow unbounded when results populated; editor now pinned to user-controlled height
- `Ctrl+Space` / `Ctrl+Enter` in Monaco captured stale `onRun` closure on first render; use refs for latest callbacks + DOM `keydown` fallback
- View-switcher tabs (📄 Documents / 🔍 Query / …) overflowed on hover: removed font-weight swap on active state, added fixed `line-height`, `box-sizing: border-box`, container `overflow: hidden`
- Double context menu on right-click on database nodes: missing `e.stopPropagation()` let the event bubble to `sidebar-scroll` and also open the background menu
- Sidebar tree chevrons were 9px wide and hard to click: now 18×18 px with hover background, `cursor: pointer`, `border-radius`

### Changed
- **Design tokens** in `index.css`: radius / type / spacing / motion scales plus `--font-ui` and `--font-mono`, and literal values across the stylesheet migrated onto them (69 of 71 `border-radius`, 83 of 86 `font-size`, all `Consolas` stacks, 43 of 56 `gap`). Values are unchanged — the point is that they are now editable from one place
- **Keyboard focus is visible**: one `:focus-visible` ring driven by `--focus-ring`, including on the inputs that previously did `outline: none`. Hover/selection transitions are centralized and disabled under `prefers-reduced-motion`
- **Collapsed documents show their content**: the tree view row now previews the first 4 non-`_id` fields with the same value colouring as the expanded tree, instead of showing only an ObjectId
- **Bulk action bar appears only with a selection** (every button in it was disabled otherwise); Paste moved next to Add in the toolbar, since it is the one action that works with nothing selected
- **Query builder panel starts closed** — it used ~20% of the width to show a placeholder; the toolbar Filter button opens it and shows the condition count
- **`DocumentsView` / `IndexesView` inline styles moved to classes** (39 → 2 and 32 → 0; the 2 left are data-driven type colours). Several of the originals hardcoded dark-theme hex values (`#888`, `#f48771`, `#2d1a1a`, `#3c3c3c`, `#6b2b2b`) that rendered wrong in the light / hc / solarized themes — those now use tokens. Destructive buttons use a shared `.danger` class instead of an inline `background` override
- Reverted emoji icons back to a unified monochrome SVG icon set (see `Icon.tsx`), now colorable by connection/theme
- Sidebar scope narrowed to connected databases only; saved-connection/folder management lives in the connection manager overlay
- Connection / folder color is shown via the colored icon in the overlay (color is edited in the connection or folder form, not via an inline swatch)
- Added Docker MongoDB snippet to `README.md`
- `StatsView.tsx`: safer rendering — `mb()` / `num()` helpers handle missing numeric fields instead of showing `NaN MB` or `undefined`

### Added
- Folder system: create, rename, delete, color-code, nest folders (drag & drop into each other)
- Folder reorder with ↑↓ buttons per level (root folders among themselves, subfolders among themselves)
- Color picker inline on connections and folders (dot → swatch popup)
- Right-click context menu on empty sidebar area → New folder / New connection
- Pagination for document view: configurable limit, prev/next/first/last buttons, `X–Y / total` counter in status bar
- App logo (`src/assets/img/logo.svg`) shown in sidebar header and as browser favicon
- Bulk action bar always visible (disabled when no selection, accent highlight when active)

### Fixed
- Build error: duplicate `root-drop-area` block in Sidebar.tsx left by previous AI edit
- `renderFolder` function missing (deleted by previous AI edit)
- `onMoveFolder` not destructured in Sidebar → drag & drop folders silently failed
- `Folder` interface missing `parentId` in both `main.ts` and `App.tsx`
- `handleAddFolder` ignored `parentId` argument (always created at root)
- `onClick={onAddFolder}` passed `MouseEvent` as `parentId` → IPC structured-clone error → folder never created
- `onReorderFolders` not destructured in Sidebar → ↑↓ buttons threw `ReferenceError`
- `run-query` IPC returned raw BSON / MongoDB cursor → `DataCloneError` or infinite recursion
- `run-aggregation` IPC returned raw BSON without serialization
- `serializeDoc` had no circular-reference guard → stack overflow on complex query results
- `get-documents` IPC had no `skip` parameter → pagination always showed page 1

### Changed
- SVG icon components (`DbIcon`, `ColIcon`, `FolderIcon`, `IconConnect`, `IconDisconnect`, `IconEdit`, `IconDelete`) replaced with emoji (🗄️ 📄 📁/📂 ▶ ⏸ ✏️ 🗑️)
- Removed all user-visible "MongoDB" references → BoxyNoSql branding throughout
- `package-lock.json` name corrected from `mongodb-ui` to `boxynosql`
- `get-documents` now returns `{ docs, total }` with `skip` support for pagination
- Status bar shows `X–Y / total` with pagination controls instead of bare document count
