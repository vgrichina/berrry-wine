# MoveFileEx replacement flag contract — 2026-12-04

Confirmed reachable source-level defect, supported by actual production host
import controls: same-volume, non-null-destination MoveFileExA/W discard
`dwFlags`. An existing destination is replaced for flags 0 as well as 1.
Repair is deferred to preserve foreign WIP; no production or maintained test
file was edited, staged or committed by this task.

## Proof and coverage

`src/09a7-handlers-dispatch.wat:4792` and `:4897` never read `$arg2`.
Both call `$host_fs_move_file` with only the translated source, translated
destination and A/W selector. `src/01-header.wat:491` and
`lib/host-import-sigs.generated.json` declare exactly three parameters.
`lib/filesystem.js:3340` decodes paths and calls `VirtualFS.moveFile` without
any replacement policy. `:1508` unconditionally sets the destination to the
source entry and removes the distinct source after read-only/source checks.
There is no intervening flags-aware boundary. Generated dispatch entries 465
and 466 call these handlers; this is the maintained public guest API path.

Existing maintained tests were inspected first, not rerun or duplicated:
`test/test-vfs-overlay-open-rename.cjs:57` covers intentional replacement with
exact bytes and open handles; `test/test-vfs-overlay.js:492` covers rename
journaling; `test/test-vfs-lazy-entry.js:96` covers lazy/case-folded rename;
`test/test-vfs.js:233` covers retained file section identity. None exercises
MoveFileEx flags 0 versus 1. The earlier
`savegame-replace-file-review-20261204.md` explicitly scoped its conclusion to
replacement and recorded the missing flags transport.

Evidence: `scratch/runs/20261204-movefileex-replace-flag-contract/`.
Run-local `control.cjs` requires the real exported `VirtualFS` and
`createFilesystemImports`; no copied implementation is used. It checks the
actual handler text for flags omission and executes the identical resulting
three-argument production-import tuple in fresh fixtures for each A/W and
flags 0/1 case. The flags association is static proof, not executed WAT.

Public create/write/read/close operations establish source
`C:\saves\selected.tmp` = `00 7f ff 54 4d 50 01` and existing destination
`C:\saves\slot.sav` = `53 41 56 45 00 fe`. Every actual import call returns 1;
fresh opens prove the source absent and destination exactly
`00 7f ff 54 4d 50 01`. All handles close. Flags 1 therefore selects the right
bytes. Flags 0 fails the required refusal contract: it should return 0 and
leave both original byte sequences and both path existences unchanged.
`control.log` records each literal before/after result and this distinction;
its PASS means the defect finding was reproduced, not that flags 0 works.

## Ownership boundary and bounded repair

At entry, both the handler file and import declaration were already dirty.
The handler contains foreign ThunkConnect32 comment and QueryInterruptTime
changes; the header contains foreign quit-exit-code state. These are retained
in `foreign-before.patch`; the eight relevant source/coverage hashes are in
`pins.json`. This task owns only its note and run directory. Whole-path source
commits would adopt foreign work, so no source repair was attempted.

A bounded repair can guard only the non-null branch of each MoveFileEx
handler: when bit 1 is clear and the destination exists, return failure
without calling the move import; when bit 1 is set, retain the current move.
An alternative dedicated Ex import must leave the existing three-parameter
move import and all its callers unchanged. Changing VirtualFS.moveFile's
default policy would affect MoveFileA/W, VerInstallFile and shell operations
and is outside this task. An eventual maintained regression should execute
the actual compiled A/W handler for flags 0 and 1 and assert the literal
bytes/existence above, including the absent-destination success control.
The refusal preservation is the required oracle, not observed current behavior.

## Validation and limits

Only the finite Node production-import control ran. No compiled handler,
guest thunk, LastError, Windows reference, game save, browser persistence,
delayed reboot, cross-volume or concurrency behavior was executed or claimed.
No build is required for this note-only publication; no code fix or green
regression is claimed. No emulator slots, WASM execution, games, browser,
disassembly, media, downloads, benchmarks, Boat boxes or workers were used.
Box ID/state/expiry/stop receipt are all null. Evidence includes exact Git
identity, relevant foreign binary diff, source pins, note patch, publication
and preservation checks; result.json is written last. Ownership and the board
watcher are released at task completion.
