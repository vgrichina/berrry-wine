# GetShortPathNameA/W: allocated shared output

Run: `20261204-refill-1139-short-path-shared` (2026-12-04).
Wine Assembly Windows 98 game save/resource API compatibility. Guest input is
emulated; this fixture does not capture real-user input or run a game.

## Independent contract and coverage search

Before edits, searched all JavaScript/CJS tests for `GetShortPathName` and
short-path spellings. No existing public compiled-x86 test, including actual
`HeapCreate`/`HeapAlloc(HEAP_SHARED)` coverage, was found. Inspected the existing
temp/full-path shared-output fixtures and filesystem boundary/codepage tests.

[Microsoft's GetShortPathName documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getshortpathnamew)
specifies that an already-short path is copied unchanged, the output includes
NUL, capacity is in TCHARs, and the success count excludes NUL. The one authored
fixture creates `C:\SAVE\ONE.DAT` in the isolated VFS using public
`CreateDirectoryA`/`CreateFileA`, closes the handle, and verifies its existence.
The oracle is the literal `C:\SAVE\ONE.DAT`, return **15**, capacity **16**:
16 bytes for A and 32 bytes for W, including NUL. Neither control output nor
production code supplies expected text. No long-name alias algorithm is added.

## Reproduction and narrow repair

Initial production inspection was read-only. Linear A and W passed; the first
allocated shared A output threw `ESHAREDHEAP_LINEAR_ACCESS` through
`writeStrA` / `notifyGuestWrite`. Cleanup passed. Shared W was not reached in
that failing run. The earlier first fixture attempt failed only because its
fresh-directory assertion expected signed -1 instead of unsigned 0xffffffff;
that authoring error and its cleanup log remain in evidence.

After the exact disjoint board claim, changed only
`lib/filesystem.js` → `fs_get_short_path_name`: shared-range output writes each
encoded byte and NUL through the existing `guest_write8` authority. Ordinary
destinations still use the original writer, and sizing behavior is unchanged.
No common helper, alias generation, input handling, or WAT handler was edited.
Both public A/W WAT handlers were identical to HEAD at final capture.

The file contains foreign WIP. **The repair and dependent new test remain
uncommitted**, with the exact 13-line repair in `repair.patch` and new-file
test patch retained in the run. Only this independently useful note is committed.
Do not treat passing dirty-tree execution as a published production fix.

## Validation and guards

`test/test-short-path-shared-output.js` performs four queries, 41 total public
compiled-x86 calls. It resolves exports through `LoadLibraryA`/`GetProcAddress`
and executes x86 PUSH/CALL/RET code through the real dispatcher. The shared
heap is created with 0x04000000 and allocations use actual public HeapAlloc;
HeapSize/HeapValidate confirm sizes and ownership.

Each query checks the complete active and inactive 80-byte allocation, all
text/NUL bytes, patterned guards, a separate 73-byte shared decoy, both input
allocations, and VFS identity/empty contents. Every public call checks the full
4096-byte stack including exact argument/return cells, stdcall ESP, EBX/ESI/EDI/
EBP, span cursor zero and overflow zero. Cleanup independently attempts file,
directory, shared allocation, heap, DLL, guest allocation and last-error
retirement/restoration, and stops audio.

- Baseline module `ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`:
  reproduction fails as described; repair on the same module passes.
- Git HEAD filesystem plus only this handler repair, compiled in memory:
  four queries pass. The first isolation attempt lacked WIP-only imports and
  failed linking; the final run supplies ten unused fail-fast import adapters,
  none invoked. An earlier isolation launch failed because its patch evidence
  had not been generated. These failures are retained, not counted as passes.
- Existing `test-filesystem-output-boundaries.js` and
  `test-file-api-codepage.js`: PASS, including sparse boundaries, write
  notifications and ANSI/OEM selection.
- `flock /tmp/wine-build.lock bash tools/build.sh`: PASS (wall-time warning
  only). No emulator slot was held while waiting for the build lock.
- Final normal and compatibility modules: each PASS, four queries/41 calls.
  All 152 compiler-input hashes matched current files at capture.
  Normal SHA-256: `5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`.
  Compatibility SHA-256: `bcb8a63bf8ba3818025e40a7cced06a58ba4f96076e2f22342dbde2bf194990f`.

## Evidence and limits

Evidence is in `scratch/runs/20261204-refill-1139-short-path-shared/`:
native-supervision receipts/logs, compiler facts and input comparisons, retained
modules, relevant Git diffs, own patches, and final `result.json`. Recover
sources from the recorded Git commit plus patches, rather than a source copy.
Run the new test with `node test/test-short-path-shared-output.js MODULE.wasm`
under a free `/tmp/wine-emu-slot-{1,2,3}.lock` and finite supervision.

This establishes one existing already-8.3 path's successful output contract.
It does not establish missing-path, short-buffer, alias, shared-input or
real-Windows behavior, historical native Win98 W availability, or game progress.
No Wine reference, browser route, game media, worker or Boat box was used.
Box ID/state/expiry/create/stop receipt are all null. Evidence remains below
64 MiB and sampled /home free space remained above 6 GiB.
