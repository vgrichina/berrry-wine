# Authenticated compressed perf-suite consumer — 2026-12-07

Run: `scratch/runs/perf-suite-compressed-replay-consumer-20261207T0408/`.
Single worker, task T-797f7d86. Windows 98 emulator replay compatibility and
performance infrastructure; no original game, original retained replay,
profiling, benchmarking, Wine, Python, worker delegation or Boat box.

## Maintained consumer contract

`tools/perf-suite.js` accepts an optional `replayTransport` in a v1 recipe:

```json
{
  "compression": "gzip",
  "manifest": { "path": "window.warp.gz.transport.json", "sha256": "<64 lowercase hex characters>" },
  "maxSegmentBytes": 134217728,
  "cpuScope": "transport-host-and-native-shell"
}
```

`replay.path` is `window.warp.gz`; `replay.sha256` still authenticates the
stored segment-zero bytes. The separately pinned manifest authenticates the
ordered compressed AND decoded SHA-256 identities and exact byte lengths of
every segment. The manifest must be beside the log with the published suffix.
The recipe and its separately hashed capture evidence must declare identical
transport metadata. Existing raw recipes omit the field and retain their
original contract. Historical captures and their outcomes are unchanged.

The consumer uses the published `304ff534c` gzip reader and native replay,
without modifying recorder, transport, scanner or qualifier producers. Every
segment resolves within the recipe directory; missing, extra consecutive,
corrupt, truncated or mismatched segments fail. The manifest is limited to
4 MiB; both stored and decoded lengths must fit the explicit integer cap in
32..536870912 bytes. The reader enforces exact decoded output bounds in RAM.
The cap is a per-buffer bound, not a process memory ceiling. No decoded file
or recovery directory is created. Module, snapshot, source-patch, input,
replay, evidence and evidence-log fingerprints remain mandatory. The normal
8..12 guest-second recipe guard and fixed-work assertions are unchanged.

`tools/perf-warp-runner.cjs` exports `runCompressedRecipe({directory, engine,
executable})`, where engine is `d8` or `spidermonkey`. This loads and verifies
the recipe, dispatches the existing CLI with explicit compression and cap,
and checks its FULL memory hash, exact expected marks/run calls and crossing
counts. It verifies retained wait4 output against the outer JSON, normal
native closure, both EOFs and consumption of the complete manifest chain.
It reloads all recipe artifacts and rechecks executable and consumer-tool
hashes after replay. The returned identities include the original source
commit, patch and all recipe artifact hashes. It is an observation API:
`measurementReady:false`, `cpu:null`, `fps:null`, with explicit limitations.
It never produces a `game-measurement` receipt. Callers must provide finite
native supervision, weighted slot custody and an output budget.

The lower-level `runReplay` accepts optional `transport` metadata; existing
raw callers are unchanged. Its native stdout/stderr and nested process
receipt are retained in the returned observation. CPU counters there are
diagnostic process observations, not qualified shared-host performance.

## CPU scope and remaining readiness limits

Raw replay retains `cpu.scope:whole-process`, `target:engine-process`,
`descendants:none`. Compressed observations use
`scope:transport-host-and-native-shell`, the same explicit target, and
`descendants:waited-native-shell`. Both use wait4 user/system counters;
compressed CPU includes full-chain preflight, authenticated decoding,
transfer and the waited shell as well as compilation, restore, tier-up and
verification. These accounted scopes are incompatible. An unexpected scope
or compression marker fails receipt parsing; compressed output cannot be
silently parsed as raw engine-only CPU.

**Full perf-suite measurement integration remains unavailable.** The current
endpoint/global qualification and producer-projection readers consume raw
logs, and suite CPU admission targets the engine process. This task preserves
those frozen paths. `runJob`, `projectCapture`, `validateRecord`, aggregation
and comparisons fail closed for compressed recipes before those raw readers
or any measurement dispatch. Engine-only recipes also reject transport CPU
samples, including mixed or uniformly unsupported comparison sides.

Future integration must establish both original full-memory endpoints,
every instance/global endpoint, original duration/presentation denominators,
input coverage, expected fixed work and existing module/source/snapshot
admission through an explicitly supported compressed qualification consumer.
It must also define an equivalent accounted CPU scope through repeated
quiet-host samples, medians and comparison gates. Authentication and a strict
CLI replay do not establish any of these missing qualifications. No complete
gameplay, perf readiness, speedup or release promotion is claimed here.

## Tests and custody

`test/perf-suite-compressed-consumer.cjs` generates its own small fixtures;
it reads no retained runs. Guest memory is 64 KiB. It covers recipe dispatch,
manifest/segment absence, both digest identities, both size caps and exact
lengths, corrupt/truncated bytes, artifact and capture metadata fingerprints,
duration guard, scope mismatches, raw compatibility, real native failure
after valid result/DONE text, and absence of durable decoded WARP files.
Schema-only capture/snapshot assertions are explicitly TEST DATA; the three
run calls are not eight seconds of original gameplay. Actual native success
comes from the real recorder/replay results, never a manufactured success
receipt. The sole small raw control file is authored independently to test
unchanged raw callers; it is not decoded recovery output.

Final v4: **31 offline checks and 41 checks with native coverage** on V8
15.7.57 and SpiderMonkey JavaScript-C158.0. Both engines exercise the maintained
recipe API, raw replay and actual late native failure. Existing focused tests
pass: suite 71, adapter 30, runner 11, comparison 58. Tests were inspected for
engine launches and file sizes before execution; all ran sequentially under
the task's normal native supervisor and one weighted slot, with a finite
900-second admission queue. Detached controllers and independent outer
supervisors survive foreground return. Processes exit naturally; no live game
input was held or control endpoint opened. All streams are joined through
BOTH EOFs, gzip finish and fsync before slot release. Final locked build:
`build-final-v4.log` (exit status in evidence).

The first v1 offline fixture failed because its raw control supplied the
gzip-only `outputBudget` option. It never launched a native shell. Its failure,
logs, supervisor exit and released slot remain preserved. A new v2 fixture
corrected the option. v3 added full recipe dispatch/tool pinning/fingerprint
checks; v4 also requires explicit cap/scope in the standalone transport API.
Each used a NEW directory and fresh finite scope; no failed endpoint was
recontacted. The board watcher was started after the initial edits, later
than the repository workflow requests; it remained owned and finite thereafter.
No automatic-review rejection occurred in this task, and no rejected action
or part from another task was retried.

## Recovery

Git plus this run's `relevant.patch.gz`, `owned-new-files.patch.gz` and
`source-identities.json` recover the tested consumer and relevant foreign
producer WIP without a source-tree archive. `publication.json` records the
own-path commit and immediate strict-SSH pull/push. Retained v4 fixtures contain
the small authored module, compressed chain/manifest, raw control and actual
native observations. Their checks JSON identifies every expected crossing
and memory hash. Original game media and captures were neither needed nor
copied. Historical LF20320 source/tests/note/perf entries/results, its rejected
bundle AND every part, and all foreign WIP remain untouched by this worker.

To regenerate, choose a NEW task-owned directory and use the exact Node 24
binary under finite slot/supervisor custody:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node test/perf-suite-compressed-consumer.cjs --native --out=/absolute/NEW-fixture-directory
```

Set `WARP_D8` and `WARP_SM` to the actual native binaries; set
`LD_LIBRARY_PATH` for SpiderMonkey and disk-backed `TMPDIR` as needed. The
retained `controller.cjs` shows the exact tested finite queue, supervision,
stream joining and environment. Do not rerun it with an existing prefix.
For a real new recipe use the observation API only after reviewing and
pinning its original evidence. Do not edit historical evidence to manufacture
readiness. Consumers that still require raw bytes need explicit separately
budgeted recovery using [the published recovery procedure](../wasm-replay-gzip.md),
followed by unchanged qualification; this task performs no such recovery.

Tooling entry:
`scratch/perf-suite/tooling/compressed-replay-consumer-20261207T0408.json`.
Benchmark CPU/FPS and box id/state/expiry/create/delete/stop receipt are null.
The final result is written last, after publication, evidence checks, watcher
join and ownership release.
