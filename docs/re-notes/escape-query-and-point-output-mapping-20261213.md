# Escape: query DWORD and complete POINT split mapping (2026-12-13)

Windows 98 emulator guest GDI compatibility engineering. This change covers
only the currently implemented `Escape` contract: QUERYESCSUPPORT (8) and
GETPHYSPAGESIZE (12), GETPRINTINGOFFSET (13), GETSCALINGFACTOR (14).

The baseline at `a9bdab3b3870893455c1af0be060c12806a339e3` failed 21 concrete
valid RW shared-allocation cases in an authored public PE. Query reads failed
at all three cuts inside the DWORD; each output mode failed at all three cuts
inside either POINT field. Two independently allocated, validated, adjacent
64-byte shared blocks supplied every byte. Ordinary and contained shared
controls passed. All implemented fields already passed across discontinuous
sparse backing, including an unrelated physically adjacent decoy mapping.

Only seven scalar call targets in `handle_Escape` change. The query reuses
unchanged `setwindowplacement_load_dword`; all six output calls reuse unchanged
`getcursorpos_store_long`. These helpers select authority from each scalar's
starting address and retain shared authority for all four bytes, even beyond
the pool end. Each output DWORD preflights its four bytes before its first
write; X finishes before Y is admitted. No general memory helper/provider,
ExtEscape or GetDeviceCaps change is needed.

The existing query answers, metrics `(2550,3300)`, `(75,75)`, `(0,0)`, NULL
handling, ignored cbInput/input/output arguments, hdc policy, unsupported zero,
BOOL returns, LastError preservation, branch/field order and stdcall cleanup
remain intact. Read-only, unowned, missing-byte, pool-end and wrapping controls
record current emulator behavior separately; they make no Windows parity or
new printer semantics claim. In particular, ordinary gs32 remains permissive,
and a scalar starting exactly outside the shared pool still uses its existing
ordinary/sentinel policy. Shared pool-crossing scalars refuse at the precise
first unauthorized byte without leaking writes into that sentinel.

`test/test-escape-query-and-point-output-mapping.js` runs the authored PE through
public IAT calls and checked `load_pe`. Its compact 45-process suite covers all
implemented input/output fields, cuts within DWORDs/between fields, ordinary
page seams, shared boundaries, discontinuous sparse backing with whole-backing
canaries, supported/unsupported queries, NULL/current cbInput and invalid hdc
controls, nonvolatile registers, full call frames, LastError, return and stack
cleanup. Actual TIDs 1–16 run in two independent 512 MiB process memories;
selected cross-process authority calls and fresh TID-16 instances prove shared
ownership and rejoin behavior without a Cartesian matrix. Both slots for the
independent pair are acquired together. Fault scopes close immediately; final
observations use raw memory and the separate host authority, never the failed
receiver. Injected valid-RW preflight refusals cover both fields of every mode.

Exact source reversion reproduces the baseline module byte for byte and the
same 21 valid-RW failures. Five selected mutants detect old query loads, old
first stores, old second stores, reversed field order and a query reader that
loses shared authority at the pool end. Every non-code Wasm section is identical;
only the Escape function body changes. All compiler inputs are reconciled to
Git plus the retained owned patch. The restored candidate passes the Node 24
locked full build, the complete suite and focused GDI/printing/mapping tests,
including the checked-load-PE gate.

Evidence: `scratch/runs/escape-query-and-point-output-mapping-20261213T5120/`.
The run retains exact modules, source/new-file patches, compiler facts, bounded
native receipts, test logs, module diff, input reconciliation and process
closure checks. Preliminary preparation failures are disclosed separately:
one launch preceded candidate-module copying; an extra outside-pool test had
an incorrect no-backing assertion guard and exited 137 (cause not attributed).
Both scopes closed and fresh corrected runs passed. No original game, browser,
performance, Windows, Wine, Boat or deployment validation is claimed. CI remains
unverified without a CI receipt. All task-frozen actions remain untouched.
