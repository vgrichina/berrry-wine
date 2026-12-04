# FindFirstFileA shared output — 2026-12-04

Wine Assembly Windows 98 game/API compatibility investigation. One authored
13-byte file, `authored.sav`, lives in the fixture's private VFS directory
`c:\findfirst-shared-output-owned`. The public compiled-x86 fixture searches its
exact path, so enumeration ordering is not an oracle. Explicit
`SetFileAttributesA(..., 0x22)` establishes HIDDEN | ARCHIVE. Each query checks
literal name/NUL, attributes 34, size high 0 and size low 13 in a 320-byte
WIN32_FIND_DATAA. All three FILETIMEs are opaque and checked only for agreement.

Before authoring, inspected `test-vfs-findfirst-literals.js`,
`test-find-first-last-error.js`, `test-file-times.js`, and the neighboring
file-information/file-attributes shared-output fixtures. Existing tests cover
VFS matching, missing-path errors, timestamps, and different output structures;
none covers public FindFirstFileA output into an actual allocated shared heap.
The new bounded fixture is `test/test-findfirst-shared-output-output.js`.

Reproduced: the ordinary linear query passes; output at an actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocation throws
`ESHAREDHEAP_LINEAR_ACCESS` in `notifyGuestWrite`, called by `writeGuestBytes`
from `fillFindData`. That helper creates the search before writing the output.
Failure cleanup therefore closes all searches in the private VFS through
FindClose, including an opened search whose handle the throwing import never
returned. The initial fixture incorrectly expected the VFS file-handle map to
be empty after close; it retains closed tombstones. A fresh corrected run
confirmed the same defect and successful complete resource cleanup.

The minimal repair changes only `lib/filesystem.js`'s `fillFindData`: output in
the shared-heap authority range uses `guest_write8`, avoiding linear views and
linear code invalidation. The ordinary output path is preserved. The helper is
also used by other find variants, but this task claims only the one A query
case; there is no broad matrix or claim about other variants.

The repaired fixture passes two queries and 17 public x86 calls on both retained
canonical and compatibility modules. The mandatory locked `tools/build.sh`
passes; all 152 compiler-input hashes match the captured sources. Original
`test-vfs-findfirst-literals.js` and `test-file-times.js` also pass. It checks full
prefix/suffix guards, the entire inactive output allocation, all input
allocations, a separate 73-byte allocation, the complete unused stack ranges,
code bytes, stdcall cleanup, nonvolatile registers, and released spans. It
closes searches and the file, deletes the file and directory, frees/destroys
the shared heap, and frees every owned ordinary guest allocation. No dynamic
DLL, game, browser, audio, Windows VM, or Wine reference run is involved.

Evidence: `scratch/runs/20261204-refill-1212-findfirst-shared-output/`.
The final `result.json` records exact tested module hashes, source diff,
reverse-checked repair/new-file patches, build and original-test results,
supervision receipts, and resource limits. The initial module's compiler-source
identity was not independently established; its exact bytes and hash are kept.
The first build-lock wait expired before running a build; the fresh bounded
attempt passed. In-memory isolation with committed filesystem code reproduces
the exception; replacing only `fillFindData` passes. The first isolation attempt
failed to link a newer unrelated filesystem import. The corrected harness
supplies three fail-fast imports, none invoked by this fixture. Other host
modules and WAT remain the current working tree in that isolation; this is not
a claim of complete clean-HEAD execution. Original file-time tests compile
their own internal harness; that separate harness module was not retained.

The source file contains foreign changes. The five-line repair and its
dependent test remain uncommitted in the shared tree with recovery patches in
the run directory. Only this independent investigation note is published.
