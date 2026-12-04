# Installed shortcut reload contract, 2026-12-04

Evidence: `scratch/runs/20261204-installed-shortcut-reload-contract/`.
Original game installation/launch compatibility review; no original media was
inspected or copied, and no game, emulator, WASM or browser was executed.
The Neverhood installed-room-action note was read for context only.

One new literal Node control passed through the production
`InstalledShortcuts.mergeShortcuts` (which calls `persistableShortcut`), JSON
catalog representation, `restorable`, and `entryFor` helpers. Its input target
was `C:\Program Files\Example Game\Game Run.EXE`, distinct CWD was
`C:\Program Files\Example Game\Game Data`, and arguments were
`-profile "Player One" -level "First Room"`. The restored entry retains the
lowercase full target, lowercase CWD with trailing backslash, and exact argument
string. It also retains kept media identity, dynamic flag and mount function.
`exeBytes` requests that exact full target once from a recording materializer.
The tiny returned byte token is not a validated executable and is never loaded.

The maintained `node test/test-installed-shortcuts.js` suite passed all 12
cases. No new controls duplicate its existing coverage:

- Lines 62–73: saved C: file stays; whiteout and never-saved targets drop.
- Lines 75–80: kept disc target stays only with the media drive available.
- Lines 82–87: null/unreadable journal returns no keep/drop and one unknown.
- Lines 89–106: restored entry carries target, CWD, args, kept identity and
  mount, and materializes the target.

`test/test-web-installed-shortcuts.js` was read, not run. Its real page/OPFS
fixture checks persisted shortcuts, unsaved-session behavior, reload with one
kept icon, pruning a never-saved target, restored entry metadata and removal
with the media. Its fixture uses simple target/CWD strings and no shortcut
arguments; it does not boot the restored executable. That maintained test is
existing browser coverage, not new browser evidence from this review.

The actual callers agree with this helper boundary. In
`lib/media-import-ui.js:236`, `restoreInstalled` lists the media journal, passes
records (or null on unavailability) to `restorable`, registers only keep items,
and calls `setShortcuts` only when drop is nonempty. Thus an unavailable journal
does not prune the catalog at this caller. `registerInstalled` builds the entry
with `entryFor`; `addInstalledIcon` persists with `persistableShortcut` and
`mergeShortcuts` only after the saved promise resolves true.
`lib/media-library.js:226` applies the shortcut updater in one catalog transaction.

In `lib/browser-shell.js:4365`, `publishGuestShortcuts` parses actual shortcut
entries, requires the target in the exited VFS, forwards WorkingDir and args,
and supplies the kept-media saved promise after overlay flushing.
`attachDynamicOverlay` chooses the media-scoped store and hydrates it;
`launchAppInner` reads entry arguments at line 2752 and applies
`workingDirectory` through the VFS at line 3556. These are static caller
observations; this task did not execute the shell or infer Windows command-line
parsing from a stub.

No concrete defect was found, and production/tests remain read only. The new
control proves an in-memory Node helper contract with a JSON round trip and
literal journal record, not IndexedDB/OPFS durability, actual browser reload,
valid PE execution, or original-game launch. No broader persistence-error or
lifecycle matrix was attempted. Source pins and the relevant foreign binary
diff are retained for preservation checks; the note's own new-file patch is
retained for recovery from the recorded Git base. No build was needed for this
documentation-only publication.

No box was created: box ID/state/expiry/stop receipt are all null. No workers,
temporary media, owned runtime endpoints or emulator locks were created.
