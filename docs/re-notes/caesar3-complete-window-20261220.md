# Caesar III complete-window admission blocker, 2026-12-20

The requested full200batch entry is **not complete**. Strictly pulled main
`645b51b70edf0056e1dcba335e332d004f9a970c` rejects the required upfront
40-minute original guard before snapshot admission or guest execution.
The independently configured recording guard also exceeds its maintained
source limit. No source was changed. Evidence:
`scratch/runs/P1-caesar3-complete-window-20261220/`.

This is Windows 98 WebAssembly emulator compatibility/performance work for the
already-public original Caesar III demo, `caesar3_demo`.

## Exact blocker and validation

The configuration sets **both `timeoutMs` and `recordTimeoutMs` to 2400000**
from the outset. It retains 4300..4500 (200 batches), service 5000 blocks/s,
128 MiB compressed output budget, compact proofs, the maintained
`active-100-presentations-v1` policy and authenticated
`full-memory-sha256-block-crossings-v1` helper selection. The original route,
input schedule, settings and retained snapshot references remain unchanged.
Neither guard was extended during a run.

In `tools/perf-production-runner.cjs` on that main:

- Line 25 sets ordinary `maxTimeout` to **900000**; the larger value belongs
  only to explicit capture continuations.
- Line 29 rejects `timeoutMs > maxTimeout` with
  `production observation: finite capture timeout`.
- Line 32 independently requires `recordTimeoutMs <= 900000`.
- Line 44 also bounds CLI `--max-seconds` by `maxTimeout / 1000`.

The actual maintained `configure()` call with the unchanged requested
2400000/2400000 configuration throws the line-29 error. The bounded native
assertion scope passes (exit 0, signal null, leaked false): it verifies that
exact rejection, both source limits, unchanged configuration bytes and absence
of a capture output directory. This is a passing **blocker diagnostic**, not
passing capture or measurement admission. The record limit is established by
source inspection; recording never starts and does not reach that check.

An immutable Git source reader serves published bytes and audits actual reads,
excluding foreign WIP. `source-config.json`, `source-audit.jsonl` and
`source-runtime-audit.json` retain the inventory and consumed-source check.
The consumed runner has SHA-256
`14ecd8e1e8f0de6057aafd4ae5b131430e0fe1083a6e592c187c2eb722081a19`.
All 114 original media size/SHA-256 pins match. Node is v24.18.1 at
`/home/user/.nvm/versions/node/v24.18.1/bin/node`.

Per the task's instruction to stop on an actual source blocker, there is no
cap edit, speculative repair or alternate continuation configuration. No
ordinary-heavy/raw-contract substitution, shortened window, skipped full scan,
clock/batch/default change, guest patch or protected/laptop edit was made.
No heavy scope was launched or emulator lock acquired; the earlier healthy
MDK2 scope was left alone. There is no new canonical compile or full build:
the configuration blocker precedes and stops that pipeline.

## Retained evidence and acceptance still outstanding

The [published canonical-schema work](caesar3-canonical-host-schema-20261220.md)
remains valid at its stated scope: source `74175ef9d`, consumer RED/GREEN and
full build pass, then fresh batch4300/full512/twoinstances/all5170globals per
instance/all21canonicalhostparts admission. Its original stops at 4333 under
the old 300-second guard. That run remains **failed**, with no END or
independent recording. The old guard was a run bound, not a semantic acceptance
requirement. Capped observer-cost diagnostics are not final CPU totals.

This task retains references to that earned snapshot/recipe and exact route;
it does **not** claim a current-module/runtime/schema/input equivalence proof,
preSTEP restore or a new saved snapshot. No stale endpoint was contacted.
The source cap rejects the requested configuration before those proofs.

Exactly **no current perf-suite gate passes in this task**. Complete maintained
original observation, independent recording, WARP/END, all-byte/all-instance/
all-global/all-canonical-host-part/every-crossing exact replay on both engines,
presentation/audio/input/workload checks, production consumer authentication,
measurement plan and maintained recipe/entry gates remain unexecuted here.
A plan or END alone would not satisfy them. No normal guest Quit is claimed.

Final fixed-work whole-engine CPU measurements on V8 and SpiderMonkey remain
outstanding. There is no accepted recording/entry or decent quiet batch to
justify a benchmark box, so none was created; box ID, state, expiry and stop
receipt are all null. No noisy ops CPU number or performance improvement is
claimed. Busy-city cadence, the real Windows pacing comparison and all other
release criteria remain open; the full Tier A row stays unchecked.

Only this findings document is committed. The result is written last after
publication and verified owned PID/process-group/watcher cleanup; no browser
profile, guest/render Worker or emulator lock was created by this task.
