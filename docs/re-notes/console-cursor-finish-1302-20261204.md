# Console cursor shared-output finish — 2026-12-04

Windows 98 emulator compatibility, using emulated guest console APIs only.
Production stayed read-only. Reused the released 1235 fixture
`test/test-console-cursor-shared-output.js` unchanged; no wrapper or duplicate
test was added. The original task stopped before runtime at a 6 GiB floor;
this task uses the owner's corrected decimal floor of 6,000,000,000 bytes.

The public contract is a DWORD cursor percentage followed by a BOOL visibility
field, returned for the selected screen buffer. Sources:
[structure](https://learn.microsoft.com/en-us/windows/console/console-cursor-info-str),
[setter](https://learn.microsoft.com/en-us/windows/console/setconsolecursorinfo),
[getter](https://learn.microsoft.com/en-us/windows/console/getconsolecursorinfo).
These current documents are contract references, not a measured Windows 98
reference run. Source inspection confirms guest-aware DWORD reads/writes and
the two-argument stdcall epilogue for both handlers.

The unchanged fixture passed 29 public compiled-x86 calls and two queries on
module SHA-256
`d31b95040fad886c2be2b8cb19afd1a35687586c3d22b6d1f00460cab591d920`.
SetConsoleCursorInfo authored size 37 and visibility FALSE; GetConsoleCursorInfo
returned all eight literal bytes `2500000000000000` through both process-linear
and actual HeapCreate(HEAP_SHARED)/HeapAlloc storage. Full active/inactive
64-byte allocations, unrelated 73-byte shared allocation, 48-byte input,
4096-byte stack and 128-byte code guards passed, as did stdcall, nonvolatiles,
heap validation and zero retained/overflowed spans. Cleanup of console handle,
shared allocations, heap, DLL and guest allocations passed.

The existing `test/test-console-cursor-info.js` also passed its validation,
per-buffer state and seven sparse-page split checks in a fresh bounded scope.

The mandatory locked build failed at callback-census because foreign WIP
changed `lib/host-imports.js:host-file`'s producer hash and requires its owner's
lifetime review. Compilation was cancelled. No retry, census update or source
edit was made. This is a prerequisite stop: no full-build pass or completed
code publication is claimed. The reused test remains unchanged and uncommitted;
only this independent note is eligible for publication.

Evidence: `scratch/runs/20261204-refill-1302-console-cursor-finish/`.
No module/media/source copies, real terminal input, Wine reference, browser,
worker, benchmark box or deployment. Box ID/state/expiry/create/stop receipt
are all null. Runtime and build scopes have finite deadlines, native supervisor
disk sampling, and emulator runs take one global slot without waiting for a
build lock. Sampled disk minima and final original-suite outcome are recorded
in the run's `result.json`, written last.
