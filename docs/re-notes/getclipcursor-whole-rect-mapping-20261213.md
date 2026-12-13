# GetClipCursor whole RECT caller mapping — 2026-12-13

Evidence: `scratch/runs/getclipcursor-whole-rect-mapping-20261213T4900/`.
This is guest Windows 98 emulator API compatibility, using an authored public
PE. No real cursor capture, original game, browser, Wine, Windows reference,
performance benchmark, Boat box or deployment was used.

The baseline module `775dde39f67f660150ff6dc8fe59659fc503c750ecd05b40c837bcc32d1cf124`
rejects twelve valid caller destinations: cuts 1–3 inside each of the four
RECT DWORDs at independently live adjacent HEAP_SHARED allocations. Every
output byte has positive read/write authority. Ordinary output, one shared
allocation and the three field-boundary splits pass. These valid-storage
failures are separate from missing-byte and invalid-storage controls.
Eight additional bounded signed/inactive cases reproduce the same failure.
The final baseline series has 54 fresh scopes: 20 expected valid-storage
failures and 34 passing controls.

Only GetClipCursor's four output calls change. They reuse the unchanged
`getcursorpos_store_long` helper published in `31b090961`. A shared LONG
admits all four bytes through its starting authority before any byte write;
ordinary pointers retain gs32. The window lock is released before caller
access. Each completed field remains visible before a later field faults;
there is no eager whole-RECT validation. ClipCursor, state snapshots, screen
metrics, global memory primitives, allocator, host cursor and input/pointer
lifecycle code remain unchanged. The older RECT helper is unsuitable here:
gl8 probes reclassify later pool-exterior bytes as ordinary zero-sink reads.

The bounded public-PE matrix uses checked load_pe, two independent 512 MiB
process memories, actual public TIDs 1–16 and PIDs, fresh TID-16 receiver
rejoin and cross-process shared output. It tests all fifteen allocation seam
positions, asymmetric full signed LONG values, active and inactive clipping,
normal screen metrics, direct and discontinuous sparse mapping seams, NULL,
return/stdcall/error behavior, nonvolatile registers, entire caller code/stack,
output guards and span closure. Raw lock observations at every shared caller
access require zero owner and recursion depth. The positive whole matrix
passes 237 cases and 22,321 checks.

Separate fresh processes cover missing bytes at allocation tails and the
shared pool end: cuts 1–3 in all four fields, preserving per-DWORD atomicity
and the completed prefix. A shared-starting LONG retains shared authority
past the pool edge; a later field starting outside the pool retains its
ordinary scalar policy. Final-sixteen-byte valid output also passes.
Read-only metadata, unowned sparse storage, NULL, unmapped and wrap controls
retain the baseline emulator policy. In particular, ordinary gs32 can write
read-only backing; this is not classified as valid RW output and makes no
Windows invalid-pointer parity claim. Terminal receivers are never called
again; only captured raw memory and external shared authority are inspected.

Exact full-source reversion reproduces the identical baseline module. Causal
mutants restore a scalar store independently in each field, reverse field
order, or eagerly probe the final RECT byte. Each is required to fail its
corresponding authority or completed-prefix oracle.

The candidate module is
`43f3204cd265f2cc0b97c3f24c943941e5b4ba448021eb360411acb818a60d42`,
the same byte size as baseline. The final locked Node 24 full build matches
it exactly. Thirty fresh candidate scopes pass, including the 24 terminal
fault cases. Fifteen focused clip, cursor, client/window RECT, placement and
load-PE regressions pass, together with the check-load-pe-callers gate.

Final build, regression and publication receipts are retained with source,
compiler and test hashes and owned patches. CI is unverified without a CI
receipt. Early harness setup had a wrong relative require path and a log
matcher that omitted the error code; neither is an emulator failure. An
initial lock wait ended without launching the test and is excluded. The
final qualification uses fresh scopes and the final test hash. Bare Node
runs have no browser StopMemory/render/audio acknowledgement; native closure
covers recorded processes and sampled descendants, not unobserved fork/exit
intervals. Frozen rejected actions, including 4840 cleanup, remain untouched.
