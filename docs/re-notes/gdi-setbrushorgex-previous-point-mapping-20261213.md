# SetBrushOrgEx previous POINT output

Windows 98 emulator guest GDI compatibility engineering. Both caller-output
LONGs in `handle_SetBrushOrgEx` now use the existing unchanged
`getcursorpos_store_long` helper. A shared LONG is admitted byte by byte before
any byte is written. Each field selects its guest authority independently,
in old-X then old-Y order. Ordinary and sparse outputs retain the helper's
existing `gs32` path.

Only the two caller-output calls change. Aux-entry admission/allocation still
precedes optional output; the old coordinates remain cached; NULL skips output;
both new aux-state writes still follow both old-value outputs. Return values,
LastError and existing admission behavior are preserved. Allocation can precede
an output fault: there is no blanket zero-internal-mutation assertion.
Unrelated hooks, memory helpers, providers and drawing code are unchanged.

`test/test-gdi-setbrushorgex-previous-point-mapping.js` loads an authored public
PE using `checkLoadPeEntry(e.load_pe(n))` and executes imported APIs. It checks
literal previous coordinates and the new origin through independent
`GetBrushOrgEx`, signed/nonzero and zero coordinates, ordinary/shared output,
all seven adjacent shared-allocation cuts, and sparse guest-adjacent mappings
with disjoint backing. Whole buffers, guards, stdcall cleanup, registers and
LastError are checked. Actual TIDs 1–16, two independent 512 MiB process
memories, fresh receiver rejoin and seven cross-process shared outputs are
covered without a Cartesian expansion.

Nested relative/absolute SaveDC/RestoreDC and independent window-origin state
are checked through public APIs. Admission cases retain the emulator's current
zero-DC rejection and nonzero aux-identity behavior, including a retired DC;
these are compatibility controls, not Windows parity claims for invalid DCs.
Eighteen fault cases cover both scalar fields, all incomplete-LONG cuts,
allocation/pool tails and first-use brush aux state. An independent initialized
receiver observes the old origin through public `GetBrushOrgEx` at authority
rejection before terminal unwind. No private DC records are read or written,
and terminal receivers are never called again. Ordinary read-only/unmapped and
pool-boundary cases record the existing emulator storage policy.

Evidence: `scratch/runs/setbrushorgex-previous-point-mapping-20261213T5056/`.
The baseline has six concrete valid-RW shared split failures and six passing
controls, including sparse splits. The candidate's 29 fresh runs pass; its
positive whole run covers 81 cases, 32 actual process/TID pairs, two rejoins
and seven cross-process outputs. Exact reversion and individual raw-field,
reversed-order, partial-scalar and early-state mutants test causality.

Validation passes on Node 24.18.1: locked full build, the new default suite's
29 fresh runs, 15 existing GDI/brush regression suites and the load-PE gate.
Exact reversion matches baseline module `3208228630ffff675aa7d2183912255fef231b5d61b793a9b9eee8fa0e2b8de9`.
All six mutants fail their intended runtime oracle. Only the SetBrushOrgEx
code body differs; every non-code section matches. All source/compiler inputs
are reconciled against the recorded build facts.

Publication and process-closure receipts are recorded in the run's final
`result.json`. No original game, browser, performance, Windows/Wine, Boat or
deployment claim is made. CI status requires its own receipt.
