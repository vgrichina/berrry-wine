# Same-volume save replacement review — 2026-12-04

No concrete uncovered defect demonstrated in the requested replacement path.
One tiny actual Node production-import control passed: a missing temporary
source returns failure and preserves the existing save's exact six bytes.
Production and maintained tests were read only; no repair or duplicate tests.

## Existing maintained coverage inspected first

- `test/test-vfs-overlay-open-rename.cjs:57`: absent destination, move-over and
  delete-then-move, each with/without an older queued flush. Literal `prior`,
  `early`, `later`, `other` bytes distinguish replacement and source reuse;
  duplicate handles follow the moved entry, displaced handles stay detached,
  and flush/hydrate preserves the selected destination. Its `:114` cases also
  assert a null source after hydration for moved-handle mutations.
- `test/test-vfs-overlay.js:492`: source whiteout plus destination create in
  one batch; `:511` case-folded journal paths; `:465` read-only-drive mutation
  refusal; `:316` injected store index-rename failures preserve previously
  committed `OLD` bytes. Store failure coverage is not a MoveFileEx return-value
  or synchronous durability guarantee.
- `test/test-vfs-lazy-entry.js:96`: lazy mixed-case lookup, copy and rename;
  `test/test-vfs.js:233`: retained section identity after rename/path replacement.
  These settled controls were inspected, not duplicated or rerun.

## Actual path and bounded control

Static inspection of `src/09a7-handlers-dispatch.wat:4792` and `:4897` shows
both non-null-destination MoveFileExA/W handlers call `host_fs_move_file`,
with narrow/wide selectors 0/1. This path does not forward the flags argument.
For this review's REPLACE_EXISTING case, `lib/filesystem.js:3340` decodes both
paths and calls `vfs.moveFile`; `:1508` checks read-only drives and source
existence before publishing the entry at the destination and removing the
distinct source path. There is no separate delete-destination step.

`lib/vfs-overlay.js:226` journals source whiteout/destination file only on
success; `lib/vfs-persistence.js:298` likewise schedules both paths only on
success. Existing foreign overlay and WAT edits were preserved.

Evidence: `scratch/runs/20261204-savegame-replace-file-review/`.
`control.cjs` uses the real exported `createFilesystemImports` and `VirtualFS`
with a plain ArrayBuffer, UTF-16 literal paths `C:\saves\missing.tmp` and
`C:\saves\slot.sav`, and independently authored bytes `53 41 56 45 00 ff`.
Its single `fs_move_file(64, 256, 1)` call returns 0; a fresh public open/read
returns exactly those six destination bytes; the source remains absent.
All opened handles close. `control.log` records PASS. The baseline and relevant
binary Git diff identify the inspected working tree; final preservation checks
are retained alongside the control.

## Limits

WAT execution, guest API return/LastError behavior, successful source
disappearance through an executed MoveFileEx thunk, real Windows reference
behavior, browser/OPFS durability and game save success remain UNKNOWN.
Maintained coverage above was read, not claimed as freshly passing.
No WASM, emulator, browser, game, download, original media, disassembly,
benchmark, Boat box or workers were used. No delayed-reboot, cross-volume,
concurrency-matrix or parser investigation. No build was needed for this
note-only change. Box ID/state/expiry/stop receipt: all null.
