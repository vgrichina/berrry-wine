# ScaleWindowExtEx / ScaleViewportExtEx previous SIZE mapping — 2026-12-13

Evidence: `scratch/runs/gdi-extent-scaling-previous-size-mapping-20261213T5016/`.
Windows 98 emulator guest GDI compatibility engineering with an authored public
PE. No Windows-reference, Wine, original-game, browser, performance, Boat or
deployment claim. CI status requires its separate receipt. All frozen actions,
including 4696/2928/4840, the entire 4896 batch, and removal of
`/tmp/extent5008-board-before.txt`, remain untouched.

This follows the extent-setter fixture and run5008, published as
73b2cd1afc953f18750b3d0abc98172483d7c1d5. Both scaling APIs used gs32 for
both previous-size LONG outputs. Shared storage split inside either LONG
faulted despite positive per-byte read/write authority for all eight bytes.
Baseline reproduction uses 18 fresh scopes per API: ten valid-RW failures and
eight passing controls. The failures cover six within-LONG cuts, signed old
extents and memory/client/window DCs. Ordinary output, a single shared
allocation, the seam between fields and all seven sparse seams already pass.

Exactly four output calls change to the unchanged getcursorpos_store_long
helper. Cached old extents and extra stack argument reading remain unchanged.
The order is old cx output, old cy output, denominator validation, fixed-mode
check, signed i64 multiply/divide and truncation, nonzero-result validation,
then both state updates. Modes 1–6 ignore valid scaling requests; a zero
on either denominator fails even in these modes. Modes 7–8 scale and reject
zero resulting extents. NULL output, DC admission, stdcall/BOOL/LastError,
providers, getters, drawing and SaveDC/RestoreDC retain their existing policy.
No stack-input or provider changes are included.

The new public PE uses checkLoadPeEntry(e.load_pe(image.length)), interpreted
PUSH/CALL/RET and public imports. Independent getters verify old SIZE and new
state. BigInt signed integer ratios provide an independent arithmetic oracle,
with literal cross-process expectations as well. Coverage includes negative
numerators and denominators, truncation toward zero, extreme signed extents,
disjoint nonzero denominators (2,4), (1,2), zero
numerators, each zero denominator and both, and results truncated to zero.
Every mode is checked without multiplying modes by threads or storage seams.
Fixed-mode old values are obtained independently rather than invented.
Nested relative/absolute SaveDC restoration and selected save-before-scale
checks preserve the other extent. Code, stack, nonvolatile registers, complete
output guards and stdcall cleanup are checked.

Each API passes 22 fresh candidate scopes, 176 counted cases and 35,302 checks.
Actual TIDs 1–16 execute in each of two independent 512 MiB process memories;
TID 16 rejoins. Seven writes per API target the other process's real shared
allocations while preserving its entire linear-memory hash. Independent-memory
pairs reserve two emulator slots together with nonblocking rollback, never
holding one slot while waiting for the other. One-memory cases take one slot.

Ten terminal fault scopes per API verify scalar atomicity, cx-before-cy and
unchanged captured DC-table bytes. Zero-denominator requests in adjustable
and fixed mode still fault on output first. Terminal receivers are never
recontacted. Three sparse missing-suffix controls per API preserve unrelated
physically adjacent decoys. Existing invalid/retired DC and ordinary invalid
storage behavior is characterized without claiming Windows invalid-pointer
parity or changing those policies.

Exact reversion reproduces baseline module bytes and each field's failure in
both APIs. Five selected runtime mutants per API must fail their intended
oracles: restoring scalar cx, restoring scalar cy, reversing output order,
partially writing cx before admission, and committing scaled cx before a cy
fault. The state mutant duplicates computation/update without removing the
normal NULL-path update, preserving fixture preparation. Candidate restoration
must match exactly. Binary comparison admits changes only in the two scaling
function bodies, with all non-code sections identical.

Baseline module SHA-256:
`d38bbd660153cfac967da61a4c3157f4502b15d90cf73ce7ba551cdbef650ee3`.
Candidate module SHA-256:
`33370fe5c2a3319051c9c1c5ffe97a3755bd6888b64330dae77e12cbaf4ba315`.
Both modules contain 2,809,190 bytes. Compiler/include reconciliation, locked Node 24 full
build, nineteen focused GDI regressions, new default suite, load-PE gate,
publication and CI receipts are retained in the run. Baseline/candidate matrix
used the initial fixture; subsequent edits only clarify comments and include
ratios in diagnostic context. Final causal and default checks use that final
fixture. Git plus exact patches is the source archive; no source-tree copy is
retained.

Native supervision covers recorded identities and sampled descendants, with
finite runtime/cleanup deadlines and a sampled free-disk guard. It does not
prove discovery between samples. Bare Node fixtures have no browser memory,
render or audio Stop acknowledgement. Boat ID/state/expiry/create/delete/stop
receipt are all null.

An evidence-helper error initially overwrote each variant's generated adjacent
compiler facts with the stale canonical facts. Input reconciliation caught it.
The failed assertion and hashes are retained. The corrected helper leaves the
adjacent facts intact and checks their module identity; recompiling all variants
must reproduce every prior module and source hash exactly. This affects the
provenance collection, not the tested runtime modules or source change.

The first extent-validation regression stopped during harness compilation
because the concurrently regenerated variant changed compiler inputs. No guest
started in that failed scope; its failure and native receipt are retained.
The remaining regressions run fresh after candidate source restoration. Earlier
successful regressions used the pinned canonical module, not mutable sources.
