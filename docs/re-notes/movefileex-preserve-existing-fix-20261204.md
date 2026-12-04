# MoveFileEx preserves an existing destination — 2026-12-04

Implemented and validated in the shared working tree; **the source fix and its
dependent regression are uncommitted and unpublished**. This note alone is
published. It follows the confirmed defect in
`movefileex-replace-flag-contract-20261204.md`. This is original-game guest
Windows compatibility work using authored in-memory fixtures, not real-user
file manipulation.

## Narrow change

Only the non-null-destination branches of `$handle_MoveFileExA` and
`$handle_MoveFileExW` in `src/09a7-handlers-dispatch.wat` change. If bit 1
(`MOVEFILE_REPLACE_EXISTING`) is clear and the destination's existing
`host_fs_get_file_attributes` import returns anything other than
`INVALID_FILE_ATTRIBUTES`, the handler returns zero and sets guest LastError
to 183 (`ERROR_ALREADY_EXISTS`). The move import is never reached on refusal.
Otherwise the existing three-argument move import runs. The metadata import
uses the real VFS path resolution and performs no mutation; both calls are
synchronous in this ordinary same-process route. No additional VFS algorithm
or asynchronous check/move sequence is introduced.

There are no header/import signature changes, changes to the default
`VirtualFS.moveFile` policy, or changes to the null-destination branch.
The two unrelated ThunkConnect32/QueryInterruptTime hunks remain byte-exact.

## Executed regression and build

New `test/test-movefileex-preserve-existing.cjs` compiles the full current
production source through the maintained render harness with observation/setup
exports. It loads an authored PE from `kernel32-native-fixture`, resolves the
public KERNEL32 A/W exports, verifies their x86 JMP/thunk API identities, and
executes the original handlers through the interpreter. Real filesystem
imports and public VFS create/write/read/close methods own all fixture bytes;
the test contains no replacement filesystem implementation or external files.
Import wrappers only observe encoding and whether a move occurred.

Every case starts with source `C:\saves\selected.tmp` containing literal bytes
`00 7f ff 54 4d 50 01`; an existing destination `C:\saves\slot.sav` contains
`53 41 56 45 00 fe`. For each A/W handler:

| Destination | Flags | Required and observed result |
| --- | --- | --- |
| Existing | 0 | EAX 0, LastError 183, both paths and original bytes preserved, no move import |
| Existing | 1 | EAX 1, source absent, destination exactly source bytes |
| Absent | 0 | EAX 1, source absent, destination exactly source bytes |
| Absent | 1 | EAX 1, source absent, destination exactly source bytes |

All eight calls return normally, keep the existing success LastError value
4660, clean the stdcall frame by 16 bytes, use the matching A/W import selector,
and leave all fixture handles closed. The test never reads `scratch/runs`.

Evidence: `scratch/runs/20261204-movefileex-preserve-existing-fix/`.
`before.log` records the newly authored regression failing against the actual
compiled pre-fix handler: existing destination / flags 0 incorrectly returns 1.
The first patched run (`focused.log`) passed refusal preservation but then
failed an overly strict test assumption about metadata import count for flags
1 (WASM `i32.and` evaluates both operands). The corrected assertion checks
encoding and whether the move import was called; `focused-final.log` passes
all eight cases. No production adjustment was needed for that test correction.

Commands completed with exit 0:

```sh
timeout 180 flock -w 120 /tmp/wine-emu-slot-1.lock node test/test-movefileex-preserve-existing.cjs
timeout 300 flock /tmp/wine-build.lock bash tools/build.sh
```

The full locked build log is `build.log`; its wall-time warning is not a gate
failure. `validation.json` records exact Git identity, source/test/helper pins,
the separately built canonical module hash, and the foreign-baseline check.
The executed harness module has extra setup/inspection exports; it is not
claimed to be the canonical build binary. No other flag matrix, original game,
Windows/Wine reference, browser, media, download, benchmark, Boat box or worker
was used. Cross-volume, delayed reboot and concurrent mutation behavior are
outside this validation. Box ID/state/expiry/stop receipt are all null.

## Recoverable WIP and publication boundary

The required `git commit -m ... -- <paths>` commits an entire working-tree
path. Committing this dirty source path would also adopt foreign WIP. Therefore
the tested source and dependent test stay uncommitted; a passing working-tree
fix is not a published fix.

Recovery starts from `identity-before.json`'s Git commit. Apply
`foreign-before.patch` to reproduce the initial handler file, then
`own-source.patch` for exactly the two owned handler edits and `own-test.patch`
for the authored regression. `combined-source.patch` retains the combined
handler diff; `relevant-code.patch` records the broader dirty compiler/host
context separately, not as owned work. Removing only the two owned handler
changes reproduces the initial source SHA-256 exactly, proving unrelated hunks
unchanged. Reverse applicability of the owned patch was also checked without
changing the shared source. The published note is recoverable from Git.

The owner/coordinator must resolve the foreign source publication boundary
before publishing the fix and its dependent test. Ownership is released with
this WIP clearly recorded; processes and resource locks are released before
`result.json` is written last.
