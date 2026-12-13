# LPtoDP / DPtoLP split POINT mapping, 2026-12-13

Both guest GDI conversions now read each input LONG with the unchanged
`setwindowplacement_load_dword` scalar reader and write each output LONG with
the unchanged `getcursorpos_store_long` helper. A valid four-byte shared scalar
can straddle independently live allocations. The original `gl32` / `gs32`
shared operation requires all four bytes to belong to one allocation, and
rejected these valid split inputs or outputs.

The reader chooses authority at the scalar start, gathers four shared bytes
in order, and retains that authority past allocation and pool boundaries.
It delegates ordinary and sparse reads to `gl32`. The writer checks all four
shared bytes before any store and delegates ordinary/sparse writes to `gs32`.
Neither helper was changed. Only eight call targets in `handle_LPtoDP` and
`handle_DPtoLP` changed. Mapping providers, allocators, arithmetic and DC state
setters remain unchanged.

Each point still evaluates X read, X transform, X output, then Y read,
Y transform and Y output. The loop retains completed fields and points when a
later field faults. NULL and negative-count admission, zero-count behavior,
DC lookup/defaults, captured origins/extents, both zero-denominator checks,
signed subtraction/wrapping, rational rounding and return/LastError behavior
are unchanged. There is no whole-array gather or validation.

## Authored public PE coverage

`test/test-gdi-coordinate-pair-whole-point-mapping.js` loads an authored MiniPe
through `checkLoadPeEntry(e.load_pe(n))`, invokes public IAT thunks as x86, and
checks full stack/code guards, nonvolatile registers, exact stdcall cleanup,
BOOL, LastError and span closure. Public setters/getters independently configure
nonidentity transforms; a BigInt quotient/remainder oracle checks both APIs,
positive/negative origins and extents, half-way rounding, signed overflow and
multiple-point arrays without using inverse conversion as an oracle.

Ordinary, contained shared, seven shared boundary placements and discontinuous
sparse mappings are distinct from invalid-storage controls. Shared byte traces
prove scalar and point ordering. Missing shared bytes and shared pool tails
fault at the first unavailable byte without partially writing that scalar;
second-point failures retain the completed first point. An explicitly injected
host preflight rejection after a valid full scalar input read separately checks
output atomicity at later bytes. This injection is a fault-order probe, not a
claim about Windows memory protection.

Two independent 512 MiB process memories execute actual TIDs 1–16, fresh receiver
rejoin and 14 cross-process shared input/output cases; owner linear memory stays
unchanged. Sparse split tests preserve an entire physically adjacent unrelated
allocation. Separate missing sparse suffix, read-only, unowned and pool-boundary
controls retain existing ordinary `gl32` / `gs32` behavior; they do not establish
valid write authority or Windows parity. Public extent setters reject zero.
Four separately compiled test fixtures substitute one captured extent local
with zero (each API, each axis), then invoke the public thunk with counts 0, 1
and 3. All return zero before POINT authority contact and preserve guards and
LastError. These fixtures never fabricate private DC records or change a
mapping provider; the production zero-denominator checks remain byte-for-byte
unchanged.

## Evidence and validation

Run: `scratch/runs/lptodp-dptolp-whole-point-mapping-20261213T5064/`.
The original module reproduces twelve valid-RW failures (three cuts through X
and three through Y for each API), while ordinary, contained shared and aligned
boundary controls pass. Exact source reversion reproduces the original module.
Eight single-call restorations independently test both APIs' X/Y readers and
writers; two further mutations test field reversal and eager next-point reads.
Final validation receipts and module/input reconciliation are retained in the
run, along with exact Git patches and binary body differences.

Node 24.18.1 locked full build passed and reproduced candidate SHA-256
`40747628c9939f7fa0f0a80185a7f01866726fc9b7392e06e1a530a14fb07ca5`.
The final 43 fresh-process suite (128 whole-mode cases, 20 ordered faults,
four isolated denominator fixtures), 17 existing GDI/mapping regressions and
the load-PE caller gate passed. Final baseline checks retained twelve split
failures and sixteen passing controls. The isolated fixture compiler omits
the build's custom layout stamp; standard non-code sections match and only
the intended handler body differs in each fixture. The production
baseline/candidate comparison includes all sections.

No original game, browser, performance, Windows VM, Wine, Boat or deployment
claim is made. CI success requires its own receipt. No box was created.
