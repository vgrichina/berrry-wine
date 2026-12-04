# QueryPerformanceFrequency allocated shared output, 2026-12-04

This is Windows game timing compatibility in the emulator. No live performance
measurement, game route, Wine reference, or hardware clock assumption was used.
The configured frequency is 1,000,000 Hz, documented in
[the QPC arithmetic note](../qpc-counter-width.md). The service-clock retirement
rate described in [CLI clock selection](../cli-run.md) is a separate quantity.

Search found `test-performance-frequency-mapping.cjs`, which exercises public
exports and direct, sparse, alias, remapped and boundary destinations, and
`test-performance-counter.js`, which checks counter arithmetic and frequency.
Neither allocates a public HEAP_SHARED frequency destination.

`test/test-performance-frequency-shared-output.js` loads an authored PE and
executes compiled x86 CALLs through public GetModuleHandleA/GetProcAddress and
QueryPerformanceFrequency exports. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize
and HeapValidate establish a real 40-byte shared allocation; a separate linear
allocation is the control. A third, unrelated 73-byte shared allocation detects
collateral writes. Two poison patterns produce four queries. The independent
literal `40 42 0f 00 00 00 00 00` checks all eight LARGE_INTEGER bytes, including
the zero high DWORD. Each query also checks all 32 surrounding guard bytes,
the entire inactive output allocation and the unrelated allocation.

Every public call checks bounded return, exact stdcall ESP, full 4096-byte
stack contents (including argument and CALL return slots), EBX/ESI/EDI/EBP and
zero outstanding guest spans. Finally blocks free both shared blocks, destroy
the shared heap, and free all 34 guest allocations. The borrowed kernel module
handle needs no FreeLibrary. The fixture makes 24 public calls including cleanup.

Result: no defect found; production code unchanged. The new fixture passed
against both the retained baseline and mandatory locked-build module. The
existing mapping regression passed 16,464 queries / 16,470 calls with zero
mapping or control failures. `flock /tmp/wine-build.lock bash tools/build.sh`
and test-tier discovery passed. Thirteen relevant timer/store/translation/heap
functions match HEAD, establishing independence from concurrent source edits.

Evidence: `scratch/runs/20261204-refill-1046-performance-frequency-shared/`.
It retains test/build logs, finite native-supervisor cleanup receipts, module
hashes and modules, compiler facts, relevant Git diff, owned new-file patches
and commit patch. All emulator scopes used one available weighted flock slot;
no slot was held while waiting for the build lock. No Boat box was created
(final box ID/state/expiry/stop receipt are null).
