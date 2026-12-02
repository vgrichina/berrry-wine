# Six-arm results consumer

`tools/uop-six-arm-results.cjs` consumes explicit raw JSON receipts offline. It
does not launch a process other than its own Node CLI, run a replay, establish
replay correctness, qualify a capsule/module, or select a per-bit verdict.
Producer qualification remains mandatory. This is compatibility/performance
tooling for the Windows 98 WebAssembly emulator.

T-296bd790 remains **incomplete**: the exact requested branch module/compiler
provenance and compatible original H3walk/H2/SC/BG2 capsules are missing. No
benchmark was run for this implementation. See
[the prerequisite audit](uop-bits-quiet-bench-20261202.md) and
[the performance method](../perf-method.md). Synthetic fixtures are not game
results and cannot fill those gaps.

```sh
node tools/uop-six-arm-results.cjs raw.json --out fresh-result
```

The CLI emits machine JSON to stdout and a Markdown table to stderr. Optional
`--out PREFIX` also writes `PREFIX.json` and `PREFIX.md`, refusing existing
targets. Exit codes: `0` aggregated/synthetic, `1` invalid JSON/input/receipts
or output error, `2` incomplete prerequisites. It never writes to the input.
As a library, `consume(input)` returns the same machine object and `table(result)`
renders it. No scratch path is hardcoded in the tool or its tests.

## Exact input schema, version 1

All field names below are literal and case sensitive. Hashes are lowercase
hex: SHA-256 has 64 digits, frame MD5 has 32. Counts, repeats, CPU microseconds,
batch indices and guest milliseconds are safe integers. `status: "qualified"`
is an assertion by the upstream producer, backed by the named receipt digest;
this consumer checks internal consistency, not the bytes behind digests or
the honesty of an assertion. It performs no filesystem lookup of receipts.
Source/compiler validation and actual strict replay admission stay upstream.

The root object contains:

| Field | Required value/shape |
|---|---|
| `schemaVersion` | `1` |
| `synthetic` | Explicit boolean; `true` labels all output synthetic |
| `requestedCommit` | `648a6b87c4cd5f5616fcfd3ce4743ef10f769cd8` |
| `repeats` | Integer ≥3, every arm uses repeats `1..repeats` exactly once per workload/engine |
| `module` | `{status:"qualified", sourceCommit:requestedCommit, sha256, factsSha256, receiptSha256}`; the common requested module actually fingerprinted by all capsules/samples/native captures |
| `engines` | Exactly keys `v8`, `sm`; each value is the engine record below |
| `environment` | `{status:"qualified", quiet:true, boxId, cpuModel, cores, receiptSha256}`; nonempty strings, positive core count |
| `workloads` | Exactly keys `H3walk`, `H2`, `SC`, `BG2`; each value is an original workload record below |
| `samples` | Array of individual sample records in actual acquisition order; no precomputed medians |

An engine record has `sha256` (native executable), nonempty `version`, `tier`,
and `native`. The latter is
`{status:"qualified", receiptSha256, moduleSha256, engineSha256, version, tier,
function:"$uop_fast", operations:[114,115,116,117,118,119]}`. Its module,
executable, version and tier must match the pinned identities. The receipt
refers to upstream native captures of that function and its inline operations;
it does not assert these paths were hot.

An original workload record has `{status:"qualified", identity, qualification,
work, replayExpected}`. `identity` has **exactly** `snapshotSha256`, `warpSha256`,
`recipeSha256`, `originalModuleSha256` (the common module SHA-256). `warpSha256`
identifies the original recording; the pinned recipe/qualification receipt must
bind its full segment inventory, original snapshot and observations. Do not
relabel recordings from another module or replace a snapshot twin with an
ordinary gexport module.

Every `qualification` (original workload and each sample) has:

```json
{
  "status": "passed", "source": "producer", "receiptSha256": "<64 hex>",
  "guestState": true, "snapRestored": true, "strictCrossings": true,
  "endReached": true, "eof": true, "finalGuestHash": true
}
```

These are explicit successful producer assertions for the identified sample or
original capsule, not a substitute for its retained strict receipts. Missing,
false, failed or partial assertions are invalid. No new loose replay mode or
cross-build bypass is provided. A qualification digest may name a cohort
receipt if that receipt explicitly identifies every included sample.

`work` has the following fields. Every sample must match its original workload
object exactly, across engines, arms and repeats:

```text
presentedFrames: positive original presentation count (not MARKs or batches)
frameMd5: ordered array of exactly presentedFrames original frame hashes
apiCounts: nonempty object mapping API names to nonnegative counts
guestStartMs, guestEndMs: original guest clock endpoints, end > start
fixedWork: {firstBatch, lastBatch}, last > first
```

Extra producer fixed-work fields can be retained; equality includes them.
`replayExpected` has `marks`, `firstMark`, `lastMark`, `runCalls`, `counts`,
`hash`. MARK endpoints match `fixedWork` batch endpoints;
`marks = lastMark - firstMark + 1`; `runCalls > 0`. `counts` has exactly
`xcalls`, `icalls`, `mem`, `memBytes`, `insts`, all nonnegative, with positive
`xcalls` and `insts`. `hash` is the original final GHASH receipt:
`{ok:true, recorded:[u32,u32], replayed:[u32,u32], spans:N, getters:[names...]}`.
Both pairs must match; `N > 0`. The entire hash object, including its scope
metadata, is compared, not merely its `ok` flag.

Each sample contains:

| Field | Required value/shape |
|---|---|
| `engine`, `workload`, `arm`, `repeat` | Known engine/workload, one arm below, integer repeat in `1..repeats` |
| `moduleSha256` | Common module digest |
| `workloadIdentity` | Exact original workload `identity` |
| `engineIdentity` | Exactly `{sha256, version, tier}` matching its engine |
| `settings` | Exactly `[{name:"set_uop_opt",value:0},{name:"set_uop_opt",value:MASK}]`, including control |
| `qualification`, `work` | As above |
| `replay` | Raw replay-core result: `ok:true`, `hashMode:"guest"`, `flushed:true`, matching ordered `settings`, empty `looseMismatches:{}`, and every field of `replayExpected` equal to the original |
| `engineTermination` | Exactly `{source:"wait4-child-receipt",status:"verified",exitCode:0,signal:null}` |
| `cpu` | Whole-engine receipt below |

| Arm | MASK as hex (JSON stores the numeric integer) |
|---|---|
| `control` | `0x26ffdb7` |
| `A` | `0x66ffdb7` |
| `B` | `0xa6ffdb7` |
| `C` | `0x126ffdb7` |
| `D` | `0x226ffdb7` |
| `all` | `0x3e6ffdb7` |

Arms must alternate in acquisition order within each engine/workload cohort
(consecutive samples of the same arm are rejected). Interleaving cohorts is
allowed. Rotate starting arms when collecting repeats, as specified by the
upstream benchmark plan; the consumer does not infer a randomized experiment
from an unordered set.

Ordered settings imply guest hash mode and replay-core's existing flush:
after SNAP it applies the setters on every instance, then calls the available
`test_arena_flush` and `uop_flush` exports. `set_uop_opt` itself also flushes
when its mask changes; an unchanged mask returns early. The explicit zero
then selected mask is required even for control. Requiring full private-memory
equality or `flushed:false` would contradict these semantics. Strict crossings,
SNAP restoration and final guest hash qualification still apply.

`cpu` uses the existing bench-box receipt shape:

```json
{
  "source": "process-user-system", "scope": "whole-process",
  "allThreads": true, "descendants": "none", "target": "engine-process",
  "counterApi": "wait4(child).ru_utime+ru_stime",
  "userMicroseconds": 100000, "systemMicroseconds": 1000
}
```

Both counts must be nonnegative safe integers; user CPU must be positive for
a defined control ratio. Preserve the successful `CPURUN USER_US SYS_US 0`
receipt upstream. `wasm-replay.js` CLI's `procUserMs`/`procSysMs` are milliseconds;
an explicit producer adapter must convert them to these integer microseconds
and attach the same whole-process scope/termination evidence. `pureMs`,
`runMs`, import timings, elapsed time and summed user+system CPU cannot replace
user CPU. Replay diagnostic fields may be retained but are never used as CPU.
Compilation, restoration, tier-up and verification remain in whole-engine CPU.

## Output and arithmetic

Output retains `provenance` (module, workload originals, engines and environment)
and every accepted raw `sample`, including system CPU and strict receipts.
There are 48 rows for a valid matrix: two engines × four workloads × six arms.
Rows contain user/system medians separately, original frames, user ms/frame,
percent change versus the matching control and `controlNoise`. That object
retains all raw control user samples in repeat order, their median/min/max,
signed min/max deviations in microseconds, and signed percent deviations.

Median uses the midpoint of the two center values for an even repeat count.
`userMsPerFrame = median(userMicroseconds) / 1000 / presentedFrames`.
`percentVsControl = 100 * (medianArmUser / medianControlUser - 1)`; negative
means lower CPU. The noise band is the raw control min/max deviation around
its median, not a confidence interval or a sum of arm/control variation.
`all` has `kind:"interaction"`; it is never attributed to any individual bit.

`status` is `synthetic`, `aggregated`, `incomplete`, or `invalid`.
Missing/unqualified module, engines, native captures, environment or original
capsules yield `incomplete` with missing prerequisites and no rows. Once those
exist, missing samples/arms/repeats or failed/inconsistent receipts are
`invalid`, also with no rows. `recommendation` is always `null`, even for a
fully aggregated input: choosing default-on, opt-in or drop also needs upstream
correctness/native review and interpretation, which this consumer cannot prove.

## One synthetic example

This example generates the authored 144-sample fixture used by the tests. All
hashes, engine metadata, CPU counts and qualification claims in it are invented
test data. It runs **no games or replays** and creates **no box**:

```sh
node -e 'process.stdout.write(JSON.stringify(require("./test/test-uop-six-arm-results.cjs").fixture(), null, 2))' > /tmp/uop-six-arm-synthetic.json
node tools/uop-six-arm-results.cjs /tmp/uop-six-arm-synthetic.json
node test/test-uop-six-arm-results.cjs
```

In this synthetic fixture the control user samples are 90,000 / 100,000 /
120,000 µs, giving median 100,000 µs and band −10%/+20%. A's median user CPU
is 81,000 µs over 10 original frames: **8.1 user ms/frame, −19%**. Its system
median is 500,000 µs (control system median 1,000 µs); including that system
CPU would reverse the apparent result, which is why the test checks it
separately. These values describe only the authored arithmetic fixture, not
measured H3walk, H2, StarCraft or BG2 performance.
