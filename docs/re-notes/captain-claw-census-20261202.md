# Captain Claw: reusable capture and attribution limits (2026-12-02)

The canonical entry `scratch/perf-suite/captain_claw_demo/recipe.json` now
contains a real gameplay snapshot and verified WARP, recovered from the exact
authorized artifacts in `scratch/runs/20261202-claw-perf-actual/`. The prior
`preparation.json` is byte-preserved; the previous recipe, input and blocker
are retained as `preparation-{recipe,input,blocker}.json`. No emulator, game,
interpreter or collector implementation changed in this task.

This investigates the original demo's guest execution and input inside the
Windows 98 WebAssembly emulator for compatibility and performance engineering.
It does not establish completion, enemy defeat or a public release gate.

## Capture identity and repeatability

Run `20261202-claw-census-live` retains the recovery manifest, selected exact
artifacts, authentic diagnostic profiles/counters and process receipts. The
predecessor worker PID 519601 was absent. Its authorized orphan PID 556052
was PPID 1, childless and still waiting in the exact `flock ... short.cjs`
command. It was terminated only after those checks; the cleanup receipt proves
it absent. No foreign process was signaled.

The canonical sample is S1500, batches **1500..1501**, **9119 actual virtual
guest milliseconds**, **2 presentation events**, **8 WARP run calls**, with
both cooperative instances retained. Module identity:

- Base: `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
- Snapshot twin: `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
- Snapshot: `2694723fdb69a4b780ad5ada2f5074a4ec72f56783e91aed245bddfbc6015f5a`.
- WARP: `faeac325fc5e1d92563bddb6390e24559faaf000d8768ea54429a89b83d8c2f5`.

The original Node, V8 and SpiderMonkey replays all match full memory hash
`3352873117:791291108`. Original S1500 continuation/round-trip verification
is retained with the entry. This task revalidated every recipe artifact and
both exact retained CPU receipts, without rerunning the predecessor integration.
Its fresh cold histogram run and restored profile produce the same end PNG
as the original capture: Claw running right in the La Roca corridor, coins,
health and ammunition HUD visible. The image alone does not establish a safe
route or an Officer encounter.

A one-game subset is retained at
`scratch/runs/20261202-claw-census-live/suite/`. Its recovery script copies
only named, SHA-256-checked recipe/evidence artifacts; it never copies a source
or run directory. To regenerate that disposable subset after removing only
its owned destination, use `recover-entry.cjs` in the run. The canonical entry
and original artifacts remain separate recovery sources.

Once an approved quiet benchmark batch is prepared, the existing suite runner
accepts this entry with:

```sh
node tools/perf-suite.js run \
  --suite=scratch/runs/20261202-claw-census-live/suite \
  --required-apps=captain_claw_demo --runner=tools/perf-warp-runner.cjs \
  --d8=/home/user/.jsvu/engines/v8/v8 \
  --sm=/home/user/.jsvu/engines/spidermonkey/spidermonkey \
  --output=scratch/runs/NEW-UNIQUE-RUN/records
```

This is the runner command, to be enclosed by finite native supervision and
the assigned game lock on its authorized execution host. Final numbers must
follow the owner's quiet-box policy; the command is not permission to measure
final performance on a busy ops box. Future quiet-box packaging must obey its
minimal replay payload restriction rather than copy this checkout.

## Diagnostic CPU observations, not final benchmarks

The authorized predecessor receipts observed whole-engine-process user+system
CPU of **951.298 ms V8** and **548.973 ms SpiderMonkey**, on the concurrently
used ops host. These are authentic retained observations, **not final quiet-box
performance numbers**, medians, optimization A/B evidence or steady-state FPS.
The recipe preserves the observed 9119 ms/two-presentation denominators without
changing them to imply a smoother sample. The original measurements include
startup, module compilation, snapshot restoration, background tier-up and
verification. Two frames provide poor amortization of those costs.

No benchmark box was created: box ID/state/expiry/create/delete/stop receipt
are all null. A single Claw sample does not satisfy the new instruction to
queue several games or a full optimization A/B before creating a bench box.

## Reproduced collector gap and actual retained work

A fresh authentic cold run, using the exact base module and seed/input route,
collected `hist-main.json` over **[1500,1501)**. The existing runner flags were
`--handler-hist-thread=0 --handler-hist-start=1500 --handler-hist-stop=1501
--handler-hist-top=600 --hist-json-blocks=0`. Both cooperative threads remained
live; the uop tier was preserved. `hist.log` contains boundary `uop-report`
outputs for the main instance and T1.

| Observation in that fixed window | Retained count |
| --- | ---: |
| Main threaded dispatches | 32,697 |
| Main threaded block entries, all 1,014 distinct blocks retained | 7,639 |
| Main uop blocks / enters | 32,971 / 615 |
| T1 uop blocks / enters | 5,200 / 218 |

Main uop blocks alone account for 81.2% of the main instance's combined uop
and threaded block entries. This is a **block-count share**, never a CPU share.
The histogram's main-only threaded view omits that work and T1. The existing
`perf-census.cjs.decodeSources` correctly rejects the authentic JSON with
`unattributed uop work; histogram excludes executed work`; `census-gap.json`
retains this exact reproduced result. No uop disabling, flushing or fictitious
zero attribution was used to make it pass.

The JSON additionally retains only 30 handlers, totaling 29,193 of 32,697
main threaded dispatches. Raising `--handler-hist-top` changes printed rows,
not that hardcoded JSON cap. The full printed handler table is retained in
`handlers-main-full.json`; its counts sum exactly to 32,697. Top main threaded
handlers are packed load32 (7,674), register move (2,592), packed store32
(1,953), and push register (1,927). They rank this restricted dispatch view;
they do not establish which path consumes most whole-process CPU.

`tools/loop-class-share.js` classified all 7,639 retained main threaded
entries against the original EXE/MSS32 DLL: `none` 6,476, `declined:call`
1,122, `COMPLEX` 33, `SELF` 7, `SELFEXIT~` 1; unknown module entries 0.
`loop-classes.json` retains app-local loop addresses. These results exclude
uop execution and T1 and cannot support an all-work census or shared-code claim.

The restored `--trace-api-counts` experiment lists only startup API calls,
while the cold run's API table covers boot through batch 1502 (and is truncated
to 40 of 155 unique names). Neither supplies the requested window's all-thread
API denominator. Snapshot restoration overwrites the saved API logging setting;
the restored counter output must not be interpreted as zero gameplay API work.

`original.cpuprofile` genuinely samples the restored **[1500,1501)** window in
one V8 isolate, including its cooperative threads and uop execution. It has 148
samples, 75.0 ms summed sample deltas, and visible wasm frames. One inspector
`dispatch` sample contributes about 40.7 ms at profile startup, making that
short duration distribution especially noisy. Keep the raw stacks and sample
counts; do not multiply their shares by the native-engine CPU receipts.
`profile-function-map.json` binds function names to the identical rebuilt base
module and the index-preserving snapshot transform. This is a Node profile,
not a SpiderMonkey profile or whole-process CPU attribution.

The remaining collection requirement is an all-instance, fixed-window view
that preserves uop execution and attributes its internal work, plus API counts
at the same boundaries (and complete handler output). Until that exists,
actual per-path CPU attribution is **unknown**. No count-weighted proxy is
presented as actual CPU. No optimization is proposed from these partial ranks.

## Attempt to improve presented work

A fresh explicit **10 ms batch clock** was justified by the original service
clock charging 9119 guest milliseconds for only two presentations. The capture
requested 1500..2500, but its normal 90-second guard stopped at **1662**. The
start image was partially drawn; the end image visibly reached the full La Roca
scene. There is only one recorded boundary, so no complete 10-second perf entry
was inferred. The profiler's exit label says 2501 even though execution stopped
at 1662; the actual scope is 1500..1662. Its profile retains **98.3% sampled
duration in `record.js:dirtyChunks`** and 0.8% in `scan`. This identifies recorder
memory scanning as the collection bottleneck in that instrumented run, not the
emulator's ordinary gameplay CPU distribution.

A separate **100 ms batch clock** fresh route passed S1700→1720 exact memory,
11,670 crossings, host-part, PNG and snapshot-round-trip checks. Gameplay was
personally reviewed. Its subsequent 1700..1800 recording launcher unexpectedly
returned SIGTERM/143 without a supervisor receipt. The driver was reparented
to PID 1; only its exact identified driver/game PIDs 582377/582384 were
terminated, with KILL after TERM did not promptly close the guest. Both are
proven absent in `clock100-unknown-cleanup.json`. That process scope is closed
permanently. Its incomplete WARP was not replayed or used for denominators.

Consequently the canonical entry remains the verified two-presentation sample.
The explicit-clock attempts, collector bottleneck and incomplete scope are
retained honestly rather than promoted into a replacement measurement.

Validation: full `flock /tmp/wine-build.lock bash tools/build.sh` PASS;
132 perf-suite/census controls PASS under finite native supervision; original
histogram/restore profile PASS; 100 ms original snapshot verification PASS;
all canonical artifacts and exact retained engine receipts validate. Recovery
and evidence scripts remain in the ignored run folder; only this note is a
tracked change. Other than the explicitly recorded UNKNOWN recording scope,
all new native supervisor receipts show exit 0 and `leaked:false`.
