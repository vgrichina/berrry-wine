# Settings-aware six-arm producer, 2026-12-03

T-296bd790 still has no qualified measurements. This task adds an explicit
settings transport and offline receipt intake, with a closed runtime admission
boundary. It does not replace the missing exact `648a6b87c` module/compiler or
original capsules. The existing laptop delivery request remains authoritative;
no new inventory, recovery, download, box or replay was attempted.

This is compatibility and performance tooling for the Windows 98 WebAssembly
emulator. Authored offline controls exercise production JavaScript using bounded
substitutes for the engine and replay entry point; they execute no guest code.

## The actual missing seam

`tools/bench-box.js`'s ordinary `shellSource` chooses full hashing and no
settings. `validateReplay` requires `flushed:false`, an empty settings array,
the original full hash and crossing counts. `perf-suite.js`'s original producer
projection independently requires the same ordinary correctness contract.
Those conditions must remain intact.

`tools/wasm-replay/replay-core.js` already accepts `set:[{name,value},...]`.
After restoring SNAP globals it invokes setters in array order on every
instance, then available arena/uop flush exports. Settings imply guest hashing
and flushing. Its returned settings array describes the requested settings;
it is not independent proof of every setter call or complete guest work.

The upstream return object does **not** prove original WASNAP full-state
restoration before the setters, all memories/globals/instances at all required
observations, actual clock endpoints, ordered frame MD5s and API counts. In
particular, its `T_END` branch returns without checking EOF. A successful GHASH
and `ok:true` cannot manufacture these assertions. The existing cross-build
qualifier observes full memory/state and explicitly uses full hashing without
settings; it provides no private-state exclusion contract for these arms.
Changing a mask and flushing can change precisely the private state that this
qualifier compares. Reusing its success label would be incorrect.

The new producer therefore has no run/allocation command and never emits a
consumer `qualification:{status:"passed"}`. Runtime admission fails with an
explicit unsupported-contract error, including for a synthetic receipt with
all success booleans. A future admitted settings-aware full-state/private-state
contract needs production implementation and tests before this boundary can
open. Delivering the missing original files alone does not open it.

## Explicit draft and intake interface

`tools/uop-six-arm-producer.cjs` has three offline commands:

```text
node tools/uop-six-arm-producer.cjs plan REQUEST.json
node tools/uop-six-arm-producer.cjs observe PLAN.json RUN_ORDER RECEIPT_PINS.json
node tools/uop-six-arm-producer.cjs admit PLAN.json
```

`plan` emits a sealed **unsupported draft**, never a runnable batch. `observe`
emits an **unqualified observation**, never an accepted consumer sample. Both
exit 2; validation errors exit 1. `admit` revalidates the draft and always fails
at the unsupported runtime contract. There is no allocation or execution CLI,
no alternate historical build, and no fabricated original-input template.

The request is version 1 with an explicit `synthetic` boolean, the exact
`requestedCommit`, `repeats` (3..31), `moduleSha256`, identical
`testedModuleSha256`, `transformation:null`, and `counterSha256`. These module
digests identify the actual original WARP module (including an original
snapshot twin where applicable), not an interchangeable base/gexport module.
All transformations are unsupported in this initial boundary.

`source` contains `commit`, `facts` and `receipt`. The latter two, the root
`environment`, each engine's `nativeReceipt`, and each original's
`observations` are absolute `{path,sha256}` references. Their bytes are pinned;
opaque receipt presence does not establish source/compiler, native capture or
quiet-host qualification. `engines` has exactly `v8` and `sm`; each has a
nonempty `tier` and a complete bench native `identity` (ELF realpath, executable
SHA, version, flags, environment). No engine executable is queried or launched.

`originals` has exactly `H3walk`, `H2`, `SC`, `BG2`. Each supplies its original
`recipeDirectory` and `observations` reference. The observation JSON contains
the consumer's exact `identity`, complete `work`, and `replayExpected` fields.
The full consumer definitions in [its contract](../perf/uop-six-arm-results.md)
remain authoritative. Draft validation requires complete clock/API/ordered
frame metadata, original batch endpoints, guest duration, presentations,
crossing counts and GHASH scope. It binds that metadata to the original recipe
and module; it does not turn these declarations into actual arm observations.

Preparation calls the ordinary bench planner and original perf-suite
projection. It preserves their full-hash/no-settings/no-flush admission and
artifact/segment checks, and additionally pins recipe, evidence, raw capture
logs, original observation receipts and producer dependencies. The ordinary
planner's required five-repetition *validation projection* launches nothing;
the new schedule uses the explicit requested repetition count. A transformed
cross-build projection is refused. Original source patches are unsupported.

The sealed schedule rotates starting arms by repetition and binds each
engine/workload/repetition/arm/run-order tuple, numeric mask, ordered settings,
original/tested module identity, snapshot/WARP/recipe identities, engine
identity/tier and complete input inventory digest. Metadata/input changes,
including changed tools or reordered jobs, fail revalidation. There are 144
jobs at three repetitions. Drafts remain unsupported even if all pins exist.
Undeclared request/contract fields are refused, including private/full-state,
cross-build and loose-mode assertions.

The pure library transport primitives `transportSource(job)` and
`transportCommand(job,identity,counterSha256)` render the maintained replay API
and native runner respectively. They do not execute or qualify anything. A
future orchestrator must pass `requireRunnable(plan)` before using them; that
gate is currently closed for every draft. Neither primitive is an alternative
qualification or a new ordinary bench mode. Both engines use their existing
reader, flags and environment shapes. Every arm supplies `hash:'guest'`,
`loose:[]` and exactly zero then mask; replay-core supplies the existing implied
flush. No `crossBuild` or `logWasm` override is provided. A separate binding
line identifies the planned observation; it is not independent proof that the
guest setters executed.

`observe` receives exactly four absolute digest references: `stdout`, `stderr`,
`termination`, `custody`. It revalidates the entire original draft and all pins
before and after intake. One binding and one replay result must match the
planned tuple, settings, guest hash (including scope), strict counts and
endpoints. Missing/partial/mismatched supplied work is refused when present;
absent actual work is retained as `actualWork:null`. Even a complete supplied
work object remains `claimedWork`, with `qualification:null`.

The small shared runner change extracts `acceptProcess` from `acceptSample`.
The ordinary validator still runs first in ordinary `acceptSample`, and its
default combined CPU selection is unchanged. The six-arm intake selects USER
explicitly and retains SYS separately, raw CPURUN, successful termination and
independent native custody. Missing/ambiguous/failed CPU counters, zero USER,
unsafe integers, failed/signalled/timed-out children, descendants and engine
or counter identity mismatch all refuse. Replay timing fields are ignored.
Normalization uses the original presentation count, retained alongside its
original denominator; marks and replay calls never replace it. The normalized
number on an unqualified observation is not an admitted performance result.

## Validation and evidence

The 43 new authored offline control groups pass, alongside 61 existing
synthetic consumer checks and 14 existing bench offline stop-recovery controls.
The new tests exercise actual generated sources and the actual serialized
`nativeReplay` with finite filesystem/process substitutes. No native child is
launched by those controls; the fake engine streams and counters are labelled
authored data, and no observation is runtime-qualified. CLI plan/intake return
unsupported and CLI admission fails. Default full/no-settings/no-flush
validation, ordered zero/mask transport on both shells, both native argv/env
shapes, receipt rejection, plan/input drift and original presentation
normalization are covered. These are tooling checks, not original runtime
qualification.

Initial exploratory source reads preceded pin instrumentation. The first
queued holder closed on stdin EOF before any source edit or test; a persistent
terminal reacquired the normal lease after explicit predecessor handoffs.
Own edits and focused checks ran under that lease. The first full ordinary
build stopped at a preceding owner's `lib/guest-thread-host.js:host-file`
callback-lifetime census hash; its log is retained, no gate was bypassed, and
the lease was handed off for the source owner to correct that review. A queued
retry was cancelled before lock acquisition when the snapshot owner identified
a separate coverage omission; that owner repaired it. The final exact
`flock /tmp/wine-build.lock bash tools/build.sh` passed with exit 0. Staged review then removed only trailing blank EOF lines from the two new
code files under a retained normal source lease; focused checks and the full
ordinary build were repeated under that lease. Publication uses explicit own paths
and the prescribed strict SSH identity/known-hosts settings.

All focused checks, build attempts and publication evidence are retained in
`scratch/runs/20261203-uop-six-arm-settings-aware-producer/`; `result.json` is
written last. Source recovery is Git plus the retained own-path patch, not a
source-tree archive. No runtime, benchmark or performance improvement is
claimed. Box ID/state/expiry/create/delete/stop receipt are all null.
