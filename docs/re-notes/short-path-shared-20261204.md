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

## Compiled shared-source repair (2026-12-04, 1740)

Run: `20261204-refill-1740-short-path-compiled-input`. Adopted the existing
`test/test-short-path-shared-input.js` from released run
`20261204-refill-1658-short-path-shared-input` byte for byte. Its retained
failures establish both A and W trapping in `$g2w` before the JavaScript
import, after eight successful private-source cases in each failing run.
Those historical failures remain failures; no duplicate fixture or new oracle
was introduced. The literal existing `C:\SAVE\ONE.DAT` contract above remains
the independent oracle.

Only `handle_GetShortPathNameA` in `src/09a7d-handlers-shell-file.wat` and
`handle_GetShortPathNameW` in `src/09a-handlers4-late.wat` changed. Each scans
through guest `gl8`/`gl16` authority, stops at NUL or the existing host reader's
260-TCHAR bound, acquires a read-only `guest_span_in` for exactly those bytes,
calls the existing host import, and releases the span before returning.
The host still receives a linear source view and the original guest destination.
The existing shared-only destination repair in `lib/filesystem.js` and the
original shared-output fixture remain byte-identical to this task's start.

The adopted input matrix contains 16 successful-contract cases: A/W, actual
private/shared HeapAlloc sources, independent private/shared destinations,
and capacities 16/24 TCHARs. Its complete allocation guards, shared decoy,
4096-byte call stack, stdcall/nonvolatile checks, span checks and resource
cleanup are unchanged.

The first mandatory build failed before compilation because concurrent
small-icon work declared `CLASS_SMALL_ICON` before adding its backing globals.
The owner completed that prerequisite; the failed receipt is retained.
A second build compiled successfully but failed the silent-handler inventory
after the concurrent D3D9 SetClipStatus implementation removed its quiet entry.
An exact HEAD/current inventory comparison identified only that foreign entry;
its owner tightened the pin. The third mandatory locked build passed.

Final canonical and compatibility input runs each pass **16 queries/80 public
calls**, including all shared-source cases and cleanup. The unchanged output
fixture passes **4 queries/41 calls** on the final canonical module.
`test-filesystem-output-boundaries.js` and `test-file-api-codepage.js` pass.
All 152 compiler-input hashes matched current files at final validation
capture. Earlier successful runtime runs used the second build's compiled
artifacts before its inventory-gate failure; final runs used the changed
artifacts produced by the third, fully passing build. Final module hashes:

- Canonical: `c3681452eff0f96bd64f122874a010ce0d848dbb03a400f4cbf8f2a8f087b415`.
- Compatibility: `b03f610d6cf99d3729d4d14fd0f339d0221590295bf6d411ecd3cab2ed800e5e`.

These are mixed-tree results, not isolated committed-source results. The
source/fixture pair remains **uncommitted together**: the full unchanged input
matrix also depends on the earlier uncommitted shared-destination repair,
which is outside this task's host ownership. Publishing the fixture alone
would strand that dependency; no foreign WIP was staged. The source hunks
themselves are separable (index forward-check and worktree reverse-check pass).
Exact owned handler, fixture and note patches are retained separately from
foreign changes. No commit, pull or push was attempted.

No aliases, missing-path, short-buffer, native Win98 Unicode availability or
gameplay claims are added. No Wine, real-user input, workers, game media,
module copies or Boat boxes are used; box ID/state/expiry/stop receipt are null.

## Combined source and destination completion (2026-12-04, 1751)

Run: `20261204-refill-1751-short-path-complete`. Checked the latest completed
successor first: 1740 released its passing compiled-source repair without a
commit because the required 1139 host destination repair was outside its
ownership. This task explicitly adopts both repairs and both dependent fixtures
together. The earlier uncommitted statements above describe those historical
runs; the combined repair is now prepared for publication in one commit.

The two WAT functions, the host's exact 13-line shared-only destination hunk,
and both literal fixtures are byte-unchanged from their released versions.
Only these production hunks, the two fixtures, and this note are included.
Other filesystem and handler changes remain with their owners. No aliases,
missing-path or short-buffer behavior is added or claimed.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes. Canonical and
compatibility modules each pass the unchanged input matrix (**16 queries,
80 public calls**) and output fixture (**4 queries, 41 public calls**).
Complete allocation/stack guards, stdcall, nonvolatile registers, zero retained
spans and resource cleanup pass. Adjacent `test-filesystem-output-boundaries.js`
and `test-file-api-codepage.js` pass. All 152 compiler-input hashes match the
working sources at each fixture entry. These are shared-tree results; they do
not establish an isolated committed-source build. Tested module SHA-256:

- Canonical: `58955c71e4abc9e453f8e2a5b8ec0784aae6a151b21b347ffeae006778784629`.
- Compatibility: `c339cbf6e9025befaa4093081edca95cd46b2e8ed160fa3830e61dd07f4e4e53`.

The run retains exact production/new-file patches, source hashes and supervised
receipts; recover source from Git plus those patches. No source, module or media
copy, Wine reference, worker, gameplay run or Boat box is used. Each test owns
one weighted emulator slot, and the build holds no emulator slot. Disk samples
remain above 6,000,000,000 bytes. Box ID/state/expiry/stop receipt are null.
