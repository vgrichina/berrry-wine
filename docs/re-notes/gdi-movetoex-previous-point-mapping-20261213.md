# MoveToEx previous POINT output

Windows 98 emulator guest GDI compatibility engineering. `handle_MoveToEx`
used two raw `gs32` writes for the optional previous-position POINT. An owned,
writable shared POINT straddling adjacent live allocations failed when either
LONG crossed the allocation boundary. The baseline reproduces ten such failures;
eight ordinary, boundary-between-fields, sparse and API controls pass.

Both calls now use the unchanged `getcursorpos_store_long` helper. It checks all
four shared bytes before writing a LONG and retains ordinary `gs32` behavior.
Cached old X and Y, their order, NULL handling, canonical DC lookup/adoption,
invalid-DC returns, path recording and position updates retain their original
order. The complete production source change is two call targets.

`test/test-gdi-movetoex-previous-point-mapping.js` uses an authored public PE and
ordinary imported APIs. Literal old signed coordinates and a separate
GetCurrentPositionEx probe distinguish previous output from the new absolute
position. It checks all within-LONG allocation splits, the between-fields split,
discontinuous sparse backing with a physical decoy, ordinary output and guards,
NULL and invalid DCs, signed nonzero coordinates, nested SaveDC/RestoreDC,
three DC providers, and MoveToEx/LineTo/GetPath under an open path. It samples
actual TIDs 1–16 in two independent 512 MiB guest process memories, fresh receiver
rejoin and seven cross-process shared outputs, without a Cartesian matrix.

Fourteen terminal shared-output cases check scalar atomicity, completed X before
Y failure, and output-before-state ordering. Six run under an open path. A
separate initialized receiver calls public GetCurrentPositionEx and EndPath /
GetPath in the host authority's rejection catch, after the authority rejects the
write and before that exception unwinds to the failing receiver. This observes
unchanged current position and the original path without contacting a terminal
receiver. Raw DC-table reads also check state at rejection; they perform no
private state writes. The public path observation deliberately closes/reads the
path only after the state-at-rejection check. No receiver is called after the
terminal API failure propagates.

Evidence: `scratch/runs/movetoex-previous-point-mapping-20261213T5028/`.
The initial candidate's copied sparse-tail fixture still expected additive offset
coordinates; that failed process was closed and retained, the three remaining
expectations were corrected to absolute MoveToEx coordinates, and the complete
25-process candidate suite passed. The original fixture is retained as a patch.

No Windows or Wine reference run, original game, browser, performance,
Boat or deployment claim is made. CI requires an actual service receipt and is
reported separately from local checks.

Final local validation: Node 24.18.1 locked full build, the new default suite
(25 fresh processes, including 87 positive cases and fourteen terminal fault
cases), fifteen focused GDI regressions and the load-PE caller gate passed.
Exact reversion reproduces baseline module `33370fe5c2a3319051c9c1c5ffe97a3755bd6888b64330dae77e12cbaf4ba315`.
Seven selected mutants fail at the intended oracle: raw X, raw Y, reversed
output order, partial X, wrong old Y, early position mutation and early path
recording. The candidate module is
`b86026d7c3083f6361dce12ba41a39e6ec9e261995cd4fc9154092ef1d37246e`;
only the MoveToEx function body differs, and every non-code section is identical.
All 160 include inputs and compiler/build fingerprints were reconciled.

The first early-state mutant exposed observer assertion masking in the fixture;
the assertion is now retained separately while the original authority exception
unwinds. All eight final causal runs (reversion plus seven mutants) use the
corrected fixture and expose their intended failures. Two inherited regression
admissions initially reserved one slot for a two-memory fixture; those completed
scopes remain in evidence and were repeated successfully with two jointly
acquired slots. These initial diagnostic/admission issues are not omitted from
the final run record.
