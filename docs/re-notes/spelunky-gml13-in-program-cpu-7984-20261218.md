# Spelunky GML13 in programs — CPU7984, 2026-12-18

Evidence: `scratch/runs/spelunky-gml13-in-program-cpu-20261218T7984/`.
Guest helper inspection is exclusively Windows98 emulator compatibility and
performance engineering. No native Windows reference behaviour is inferred.

Implemented, focused-tested WIP; **not adopted or committed**. Required real
candidate A/B qualification stops at the maintained unnamed-module gate.
No Classic300/301 or authentic HD26000 candidate exactness, native V8/SM
lowering/disassembly, quiet CPU instructions/null/spread, improvement or
no-regression claim is earned. No benchmark box was created: box ID, state,
expiry and stop receipt are null.

## Narrow implementation

`uc_dfold_rec` admits exactly plain op13 at a non-head record. It retains the
existing exclusions for aggressive stack, 16-bit code and unsupported forms;
other GML ids remain excluded. EAX is the instance object, EDX the signed
index, `[EAX+0x7C]` its one-dimensional table; a non-nil table has its signed
length at table-4. Return the indexed dword when 0<=index<length, else zero.
Negative indices require one folded branch, other paths five. The service
checks its whole cost before memory/flag/register/charge effects. Positive
reads use the existing `gl32` semantics. It reuses existing locals and adds
no function or global declarations.

The existing DFOLD pending return-pop, ESP+4, return candidates, EXITR and
dispatch quantum are unchanged. Exactly plain GML13 now shares CopyRecord's
terminal-transfer/committed-return recorder refusal, alongside the existing
epoch/thread-return/null-transfer/callstack/callback-feed/nonzero-return guards.
A new anchored callback-ownership review confirms identical producer shape
and EIP target; it makes no invocation-ownership claim. Generic CALL/RET,
SEH and inline-cache mechanisms are unchanged.

The four inherited files were audited against CPU7976's runtime pins and
`inherited-four.diff.gz` before ownership. Their prior CopyRecord/quantum WIP
is retained without whole-feature adoption. `test/test-delphi-fold.js` stays
byte-identical to that inherited fixture. Own new-file patches, the combined
owned source diff, exact Git identities and binary recovery diff are retained.

## Actual checks

The immutable f9 red control fails the intended compiler-emitted-GML13-service
assertion. The locked physical Node24 full build passes with the fresh review;
its first callback-census failure remains retained. Candidate module SHA-256:
`09a6cc6d4a706e6126c264f51ce0260bbcc5fd4aa6cc38fd0066224e0ebd6d19`.
Exactly four code bodies differ from f9; all non-code sections are identical.
`candidate-body-diff.json.gz` reconstructs every candidate byte from f9 plus
those changed bodies. This is recovery evidence, not semantic qualification.

`test/test-uop-gml13-entry.js` passes seven original-byte cases including nil,
negative/out-of-range/valid indices and signed extremes: 21 actual in-program
completions in three-trip branch-clock controls, 474 budget cuts, seven
300-call default-clock cases across quantum boundaries, full registers/flags,
loop counter, stack bytes and dispatch state, unexpected-return EXITR charges,
epoch and recorder refusals. Head and 2D GML exclusions are checked. The test
is actually discovered as `test/test-uop-gml13-entry.js` in the unit tier.
Its exact state control is the existing threaded fold-on path; the existing
Delphi suite separately compares unfolded guest behavior.

The first test reused a pair after raw diagnostic `uop_run` budget/guard
probes and the next ordinary scope reported an invalid branch-count latch.
An isolated positive case passed before the same next-case failure. Fresh
fixture pairs isolate the diagnostic scopes; the complete corrected test
passes without an emulator change. Both failing scopes are retained.
The existing Delphi-fold, CopyRecord entry (11 accepted/10 declined, 423 cuts)
and DFOLD checkpoint (20 cuts/resumes) tests all pass. Their wrapper's final
discovery assertion mistakenly used a basename; a separate finite check
passes with the actual `test/` path. That wrapper failure is not relabeled.

## Real retained native baseline, then the precise blocker

After actual peer handoff, dependency imports, the exact recorded-module
recovery and all seven input segments were authenticated before native replay.
A NEW ordinary Node v24.18.1 native replay of the retained genuine
29400..29405 capture passes: six marks, 40 run calls, 54,343 exports, 113
imports, 2,072 memory records/64,020 bytes, four instances. No changed settings,
flush, loose mode, crossBuild mode or memory-range masks are used; replay
clocks return zero and make no CPU measurement.

Independent END SHA-256 over all 536,870,912 memory bytes is
`9ffd0a9f5d74e0834755b24ce625d1b479d0e90d88028c0f052156f1d5f7ea51`.
All 7,010 raw global cells in each of four instances (28,040 total) match,
with zero differences. All 37 original capture files are authenticated before
and after and remain byte-identical. This advances the genuine native
baseline; it does not execute or qualify the candidate on that capture.
CPU7976's original phase0 missing-dependency failure remains unchanged, as do
its capture and separate complete read-only finalizer/Host/PNG proofs.

The actual maintained `compatible` gate against immutable f9 and the candidate
fails: **`crossbuild: general body edits require complete function/global
identity names`**. The baseline is unnamed. Unnamed production modules admit
only mechanically proved entry-NOP controls; this is a general body edit.
No name section is retrofitted, capture identity changed, expectation weakened
or qualifier modified. Fresh authentically captured named baseline/candidate
inputs are needed for that contract before the owner full Classic/HD,
V8+SM native disassembly and repeated quiet CPU A/B can be accepted.
The required real candidate checks remain incomplete, so the explicit
commit/push condition is unmet and all code remains uncommitted WIP.
