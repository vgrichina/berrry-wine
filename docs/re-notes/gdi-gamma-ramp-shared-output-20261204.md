# Public GDI gamma-ramp shared output — 2026-12-04

This emulator display-rendering fixture exposes a public output-pointer defect:
`GetDeviceGammaRamp` translated its destination with `g2w`, which throws
`ESHAREDHEAP_LINEAR_ACCESS` for an actual allocated `HEAP_SHARED` destination.
The same public compiled-x86 query succeeds into process-linear memory.

Read `test/test-directdraw-gamma-ramp.js`, the public-state-format test, and
`display-gamma-channel-contract-20261204.md` first. They cover internal GDI
calls, DirectDraw display state, and presenter channel selection, but contain
no equivalent public compiled-x86 allocated-shared output test.

The narrow repair in `src/09a0b-handlers-base-late.wat` changes only
`handle_GetDeviceGammaRamp`: borrow a 1536-byte guest span, call the existing
GDI getter, write back through authority-aware operations on success, and
release the span on failure. BOOL and 12-byte handler stack cleanup remain.
The setter, display-ramp storage/load helpers, and foreign renderer changes
are preserved. This adds no callbacks or asynchronous work.

`test/test-gdi-gamma-ramp-shared-output.js` resolves real GDI, USER32 and
KERNEL32 exports and executes public calls in bounded compiled guest x86.
It installs three authored strictly increasing asymmetric 256-WORD channels
with fixed 0/65535 endpoints and small offsets from identity. Its complete
independent literal R/G/B arrays check all 768 unsigned output WORDs.
Separate process-linear and allocated `HEAP_SHARED` destinations each have
32 guard bytes on both sides; every destination, guard, unrelated allocation,
and source byte is checked. Heap size/validation, BOOL success/failure,
stdcall ESP/argument/stack guards, preserved EBX/ESI/EDI/EBP, span cleanup,
DC release, heap free/destroy, DLL unload and guest allocation cleanup are
asserted. NULL output and invalid DC preserve the existing failure behavior.

This is an emulator memory/output contract. It does not assert hardware
gamma-ramp acceptance, calibration, physical display behavior, actual GPU
pixels, or original-game rendering.

Evidence and recovery: `scratch/runs/20261204-refill-1046-gamma-ramp-shared/`.
The baseline fails on the shared destination after the exact linear result;
its cleanup completes. The repaired regression, existing DirectDraw gamma
test, and mandatory locked full build pass. The run retains the exact tested
modules, hashes, relevant Git binary diff, owned new-file patches, and minimal
`implementation.patch` (apply with `git apply --unidiff-zero`).
The first build scope reached its deadline waiting for the shared build lock
without starting a compiler; its closed, leak-free receipt is retained.
The later finite locked build completes normally.

The source file contains unrelated unpublished changes. The implementation
and dependent new test remain **uncommitted WIP** in the shared tree; this
independent note alone is published. Baseline getter text matches HEAD;
setter and four gamma-state helper pins also match HEAD.
No workers, game/browser routes, Wine reference, deployment, benchmark or
Boat box were used. Box ID/state/expiry/create/stop receipt are null.
