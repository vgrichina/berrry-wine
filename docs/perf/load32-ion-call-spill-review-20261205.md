# Packed dword load: Ion call and destination spill attribution

T-d77a4343 / T-797f7d86, 2026-12-05. Windows 98 emulator compatibility and
performance engineering. No source transformation was justified; no variant
or benchmark box was created. This closes the single retained-call/spill
candidate, without claiming that eliminating a call can never help.

## Current native structure

The locked full build passed. Fresh x86-64 captures of module
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
confirm the previous review: V8 15.7.57 TurboFan inlines `gl32` into
`th_load32_rop`; SpiderMonkey C158.0 Ion retains the call. Ion spills the
destination address at handler `0x3a`, calls `gl32` at `0x50`, reloads the
address at `0x5b`, and stores the loaded value at `0x5e`. The relative call
target is checked against the captured `gl32` segment. Shared authority
still precedes the direct-window check. Both engines already reuse one
register-base load.

`inspect.cjs` uses the real `tools/wasm-native.js` extractors: V8
`--perf-prof --no-liftoff --no-wasm-lazy-compilation`; SM
`--wasm-compiler=ion` and `wasmExtractCode`. `native.json` records engine
versions, tiers, module/facts hashes and all eight selected native segments.
`verify-native.cjs` checks source-input hashes, native hashes and call/spill
structure. Temporary whole-module native dumps were removed.

## Actual sampled instruction pointers

`attribute.cjs` reopens all 70 accepted original corpus archives through
`tools/corpus-completed.cjs` and `tools/corpus-hotpaths.cjs`. It verifies
archive/member hashes, reconstructs exact optimized ranges stable at both
acknowledged endpoints, extracts each target's actual native bytes, and
decodes every interior sampled IP against those bytes. Every profile's total
and each selected function's total must match the retained aggregate.
UNKNOWN and residual work remain in the denominator. The ten TR2 profiles
are retained as diagnostics and excluded from the following pooled totals.

These are **historical** original-module samples, not current-main CPU.
The original V8 engine is 16.1.67, versus today's 15.7.57. The original SM
engine is C163.0a1 and its indirect global layout differs
from today's C158.0 capture. Its corresponding spill/call/reload offsets
are `0x5c`, `0x72`, `0x7d`; today's offsets were never applied to old samples.

| SpiderMonkey location | Samples | Sample period ns | Share of all interior periods |
|---|---:|---:|---:|
| Destination spill | 6 | 6,018,054 | 0.004210% |
| Call instruction | 3 | 3,009,027 | 0.002105% |
| Destination reload | 9 | 9,027,081 | 0.006314% |
| Post-call stack/result adjustment | 9 | 9,027,081 | 0.006314% |
| Guest register store | 24 | 24,072,216 | 0.016838% |
| Entire enclosing handler, including dispatch | 651 | 652,958,859 | 0.456736% |
| `gl32`, all callers | 4,036 | 4,048,144,324 | 2.831625% |

The denominator is 142,961,881,797 sampled period ns across 30 profiles of
six original games. Spill/call/reload together have 18 samples and
0.012629% of periods. This is sampled-IP location attribution, **not** the
cycle cost of those instructions: sampling skid, callee entry/exit, branch
prediction and cache effects prevent that inference. The retained leaf text
does not identify which `gl32` samples were called by this handler; raw
callchain recovery would be a separate analysis. Neither the 651 enclosing
handler samples nor the 4,036 all-caller helper samples price this spill.

V8 is the already-inlined structural control: the historical handler has
1,386 samples / 1.184939% of 117,319,956,712 total periods; standalone
`gl32` across other callers has 1,337 samples / 1.143048%. These shares are
not cross-engine performance comparisons. Zero entries for the absent V8
call/spill in the machine-readable summary mean not applicable, not zero
memory-helper cost.

## Decision and semantic constraints

There is no demonstrated large internal CPU cost here to justify source
duplication/inlining, and V8 already performs the proposed call elimination.
The evidence does not support a 15% median improvement. No transformation
was selected; no speculative variants were built. These statistical shares
are not a speedup bound or a substitute for an A/B measurement.

The destination address is evaluated before the potentially faulting load.
Its preservation is an ordering obligation, not just allocator waste.
Any future proposal must preserve signed packed displacement and i32
wrapping, exact four-byte access, shared-first authority even when private
windows overlap, sparse page splitting, SEH redirection/remap epochs, and
source/base/destination alias ordering before unchanged dispatch. Moving
destination computation across callbacks needs its own proof. No such
reordering or direct-window-first authority proposal was attempted.

Existing actual-module controls passed under a global emulator slot:
`test-gl32-native-shared-authority.cjs` (three overlapping bases, wrapping,
four-byte authority access, direct/page/window edges, retired allocation),
`test-sparse-width-boundary.js` (noncontiguous regions and width boundaries),
`test-fault-reserved-page-cross.js` (fault-filter remapping), and
`test-fault-reserved-sync.js` (real nested guest SEH and CPU restoration).
They exercise the emulator's real helpers; no mirrored semantic model or
tracked run-dependent test was added. These controls do not qualify a variant.

A concrete next useful candidate is **internal dispatch/entry-state CPU in
`uop_fast`**, whose enclosing historical pooled shares are 17.465% V8 and
14.573% SM. Attribute its actual native instruction paths before selecting
one operation; those enclosing shares alone still do not identify an
optimization. That candidate was not investigated here.

## Evidence and limits

Evidence: `scratch/runs/load32-ion-call-spill-20261205T192703/`.
`attribution.json` retains per-profile instruction/IP rows, original archive
hashes, engine executable hashes and selected exact original native bytes;
`attribution-verdict.json` gives the pooled arithmetic. Reproduce with
`node scratch/runs/load32-ion-call-spill-20261205T192703/attribute.cjs` and
then `summarize.cjs`. Original archives remain the recovery source for all
other live payloads. Git commit plus binary source diff and compiler facts
record the current capture's recovery inputs; foreign WIP remains unqualified.

The perf-suite investigation entry is
`scratch/perf-suite/load32-ion-call-spill-20261205.json`. It records the
retained representative recipes and latest BG2 canonical recipe without
changing them. No current/candidate fixed-work replay qualification,
FULL all-memory/global/instance endpoint comparison, BG2 CPU profile, or
quiet-host CPU A/B was performed: there is no variant. No speedup, 15% target
achievement or no-game-over-1% regression claim is made. Ops-box CPU and FPS
were not used. Box ID/state/expiry/stop receipt are all null.

All historical UNKNOWN records, closed runtime scopes, foreign MMX PSHUFW
WIP and every excluded/rejected action remain untouched. No workers,
game sessions, external endpoints or public deployment were used.
