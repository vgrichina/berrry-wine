# Internal CPU attribution in `uop_fast`

T-cdda2617 / T-d77a4343 / T-797f7d86, 2026-12-05. Windows 98 WebAssembly
emulator performance engineering. **No optimization or variant was made.**
The opcode range-check elision candidate is rejected on actual semantics.
No CPU improvement, 15% target, or no-game-over-1% regression claim is made.

## What the profiles actually locate

Evidence: `scratch/runs/uop-fast-internal-cpu-optimization-20261205T193625/`.
`attribute.cjs` reopens the 70 retained original native-profile archives,
checks archive/member hashes and stable endpoint ranges, extracts each
function's exact native bytes and decodes every interior leaf IP. Profile
sample/period totals and enclosing-function totals must match the retained
aggregate. Ten TR2 profiles remain diagnostic; the pool is 60 profiles of
six games. UNKNOWN and non-target CPU stay in the denominator.

`blocks.cjs` reconstructs each actual native control-flow graph, including
opcode and nested MMX dispatch tables. Table entries must land on decoded
instruction boundaries. Exclusive sampled periods are assigned once to
basic blocks, then associated with the source `br_table` targets by CFG
reachability. Merged blocks keep every possible source label; they are not
charged to one opcode. Entry checks, histogram-off checks and opcode dispatch
are separate paths. Per-profile blocks, native instructions, table targets,
source labels/lines and sums remain machine readable in `blocks.json`.
This is CPU sampling, not handler counts or an instruction-count proxy.

| Exclusive native path | V8 samples | V8 period share | SM samples | SM period share |
|---|---:|---:|---:|---:|
| LDX32, op 33, own blocks | 3,299 | 2.820430% | 3,608 | 2.531344% |
| Opcode load, range check, table dispatch | 3,071 | 2.625504% | 2,229 | 1.563848% |
| ↳ Compare and conditional branch within that path | 1,240 | 1.060119% | 562 | 0.394295% |
| Histogram flag and disabled continuation | 2,207 | 1.886841% | 1,586 | 1.112725% |
| Shared x87 arithmetic, ops 98/99/105 | 1,635 | 1.397818% | 2,322 | 1.629096% |
| Loop state/interrupt checks | 1,288 | 1.101156% | 529 | 0.371142% |
| XFLD32, op 91, own blocks | 1,214 | 1.037891% | 1,439 | 1.009591% |
| STX32, op 38, own blocks | 916 | 0.783120% | 1,039 | 0.728954% |
| Function entry | 96 | 0.082074% | 72 | 0.050515% |

Denominators are 117,319,956,712 V8 and 142,961,881,797 SM sampled period
nanoseconds. These are pooled duration-weighted historical sample shares,
not equal-game medians. Enclosing `uop_fast` shares of 17.465461% / 14.573467%
include all the operation arms and shared exits; they do not price dispatch.
The histogram-enabled body has no retained interior IP samples; that is
not a claim of zero execution or cost. Sampling skid, dependent loads,
branch prediction and cache effects prevent interpreting any row as causal
removable time or a speedup bound. No sample count is an execution count.

## Fresh compiler evidence and source identity

The full locked build passes. Fresh x86-64 captures use retained module
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
and its compiler facts. V8 15.7.57 TurboFan produces 26,880 bytes;
SpiderMonkey C158.0 Ion produces 20,247 bytes for current function 1629.
`native.json` records versions, tier, commands, module/facts and native hashes.
`provenance.cjs` verifies those hashes and compiler inputs.

The original profiles used V8 16.1.67 and SM C163.0a1, with historical
function 1618 and different global placement. Their native bytes are decoded
independently; current offsets are never applied to original IPs. The
original source-input hash for `07d-uop-engine.wat` is recovered exactly from
Git `08b38967e`. Its `uop_fast` source region through the service comment is
byte-identical to current source (90,187 bytes, SHA-256
`e2e2a6e036fa0486cc1f287042f694bf470572464cce00aad6618aadfa4d93d6`).
This supports source labels; it does not make old CPU samples current CPU.

Both current engines retain an unsigned compare against 151 and a default
branch before indexing the opcode table. V8 uses `0x12ff`/`0x1306`, Ion
`0x6b`/`0x71`. V8 inlines histogram work; Ion retains a call. Both keep
PC state in stack slots. Native instruction counts describe structure only.

## One rejected change and the next concrete candidate

The investigated change is **elide the opcode range check by assuming all
fetched opcodes are 0..150**. It is not semantics preserving. The source
`br_table` has a default `$c0` target, which sets EIP from the next word,
preserves the remaining budget and returns through EXIT. The actual module
counterexample `range-counterexample.cjs` runs opcodes 151, 152,
`0x7fffffff` and `0xffffffff`, with histogram off and on. All eight cases
return budget 7, set EIP to `0x12345678` and count exactly one diagnostic
visit when enabled, without host calls. An unchecked table access cannot
preserve this default. The compare/branch subrow is contained in the dispatch row, not additional
CPU. It still is sampled location attribution, not the guard’s causal cost.
No source variant or speculative replacement was built. Keeping an equivalent guard elsewhere is not check elimination.

The existing real-module `test/test-uop-fast-entry-state.cjs` also passes
against the exact retained module: self-modified next opcode, service/resume,
budget, lazy flags, histogram accounting, fetch faults and operand faults.
These checks validate the counterexample/control, not an optimization.

The next specific supported candidate is **LDX32 window-base load reuse**,
inside source op 33 at `src/07d-uop-engine.wat:3123`. Fresh V8 loads the
window base at `0x511a`, immediately overwrites that result at `0x511e`,
and reloads the same base in subtraction at `0x5121`. Fresh Ion reads it
once at `0x716` and subtracts the register at `0x71c`. Historical equivalents
are V8 `0x5119`/`0x511d`/`0x5120`; Ion `0x725`/`0x729`/`0x72b`.
The hottest individual IP is later in that dependent load/store chain:
V8 destination store `0x5146` (1,388 samples), Ion `0x757` (1,361 samples).
The original V8 duplicate-load site itself has 58 samples / 58,174,522 ns
(0.049586% of all interior periods). That is evidence to inspect load latency
and the duplicate, not evidence that the store or duplicate costs those
periods. In particular, the enclosing LDX32 share cannot price this one load.

A next task can test whether explicit reuse of the checked window base
removes V8's duplicate without adding Ion traffic, after proving exact
trapping order, i32 wrap, guard/miss-before-destination semantics, shared
window authority and aliased record behavior. Fresh representative CPU
attribution is needed before selecting that change. No such local-reuse
variant was attempted here. The earlier opcode-cache rejection remains
[unchanged](uop-fast-shared-optimization-20261202.md).

## Scope and reproduction

Run `attribute.cjs`, `blocks.cjs`, `provenance.cjs` and `summarize.cjs` in the
run folder from the repository root. Archives remain the recovery source for
unique native bytes; selected original and both fresh native segments are
retained. Git commit plus binary diff and compiler facts archive source
identity without a source-tree snapshot. An initial offline decoder assertion
on an apparent indirect jump in table data is retained in
`attribution-decoder-guard-failure.log`; dispatch decoding now recognizes
actual table-load/range-check patterns and excludes table bytes from code.
No emulator process failed during this task.

The investigation entry `scratch/perf-suite/uop-fast-internal-cpu-20261205.json`
references actual original work and current BG2, RA95 and Solitaire canonical
recipes without changing them. There is no candidate, so FULL all-memory,
all-mutable-global, all-instance qualification at both endpoints and quiet
CPU A/B were not run. No current gameplay profiling or final ops CPU was
performed. Original recipe validity does not qualify the current WIP module.
No box was created: box ID/state/expiry/create/stop/stop receipt are null.
No workers, game sessions, external endpoints or public deployment were used.
All foreign WIP, historical UNKNOWN records and excluded scopes are preserved.
