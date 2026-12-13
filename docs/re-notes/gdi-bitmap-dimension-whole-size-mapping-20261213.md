# Get/SetBitmapDimensionEx caller SIZE mappings

Windows 98 emulator guest GDI compatibility engineering. Both caller-output
LONGs in `GetBitmapDimensionEx`, and both optional previous-SIZE LONGs in
`SetBitmapDimensionEx`, now use the existing unchanged
`getcursorpos_store_long` helper. A shared LONG is admitted byte by byte before
any of its bytes are written. Each field selects its own guest authority, in
cx-then-cy order. Ordinary and sparse stores retain the existing `gs32` path.

The setter's two internal logical-size stores remain `gs32`. Bitmap record
admission and lifecycle, stock getter compatibility, NULL policies, cached old
values, allocation before optional output, return/LastError behavior, and the
logical-size updates after both old values are output are unchanged. In
particular, allocation can already have occurred when an optional output
faults; this change does not promise zero internal mutation on every fault.

`test/test-gdi-bitmap-dimension-whole-size-mapping.js` loads an authored public
PE with `checkLoadPeEntry(e.load_pe(n))` and executes the imported GDI APIs. It
checks literal signed/nonzero and zero sizes, public setter/getter old/new
values, whole output buffers and guards, exact stdcall cleanup, registers,
shared adjacent-allocation splits at all seven cuts, and sparse guest-adjacent
but physically disjoint mappings. It covers actual TIDs 1–16, independent
512 MiB process memories, fresh receiver rejoin, and shared output ownership
across processes. Admission tests cover created/compatible bitmaps, selection
and deletion refusal, deletion/replacement, DIB rejection, and the default
memory-DC stock bitmap's getter-only compatibility.

Fault tests cover cx and cy, incomplete LONGs, shared allocation/pool tails,
completed cx before a cy fault, and first-use setter allocation. At a caught
shared-authority rejection, an independent initialized receiver calls the
public getter before the terminal exception unwinds. Tests never inspect or
write private bitmap records and never call a receiver after terminal failure.
Ordinary read-only/unmapped and pool-boundary cases record emulator behavior,
without claiming Windows parity for invalid caller storage.

Evidence: `scratch/runs/bitmap-dimension-get-set-whole-size-mapping-20261213T5044/`.
The baseline reproduces twelve valid shared split failures across the two
APIs; twelve controls pass, including valid sparse splits. Initial fixture
issues (premature missing module, incorrect expected sparse baseline failure,
and unsupported `GetStockObject(21)`) are retained with their closed scopes;
the corrected fixture obtains the stock handle from `SelectObject`.

Validation passes on Node 24.18.1: locked full build, the new default suite's
40 fresh runs (18 ordered faults), 15 existing bitmap/GDI regression suites,
and the load-PE caller gate. Each API's positive whole run covers 69 cases,
32 actual process/TID pairs, two fresh rejoins, and seven cross-process outputs.
Exact source reversion reproduces baseline module SHA-256
`b86026d7c3083f6361dce12ba41a39e6ec9e261995cd4fc9154092ef1d37246e`.
Nine meaningful mutants fail their intended runtime oracles: each of the four
individual raw output calls, field-order reversal and partial scalar writes
in each API, and early logical-size updates in the setter. The final module
diff changes only these two handler bodies; every non-code section matches.

Publication and process-closure receipts are recorded in the run's final
`result.json`. No original game, browser, performance, Windows/Wine reference,
Boat or deployment claim is made. CI status requires its own receipt.
