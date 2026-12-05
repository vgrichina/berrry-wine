# Heroes3 and AoEII quiet CPU baseline preflight (2026-12-05)

No CPU baseline was measured. The complete two-game, five-repetition-per-engine
queue is blocked before allocation by the maintained batch planner's handling of
the retained AoEII globals-log path. No Boat API call or box allocation occurred.
Evidence: `scratch/runs/heroes3-aoe2-canonical-quiet-cpu-baselines-20261205T204411/`.

This is Windows 98 emulator performance engineering using already captured
ordinary gameplay. No fresh game, worker, capture or optimization was run.

| Workload | Module SHA-256 | Recorded work | CPU |
| --- | --- | --- | --- |
| Heroes3 adventure, 5102–5202 | `7bff63a45fc1833012c479d444368af5eb9ce29b74cde0aa0a37f7afb81bfe97` | 10000 guest ms, 13 presentations, 299 run calls | null |
| AoEII training, 2001–2101 | `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea` | 10000 guest ms, 45 presentations, 100 run calls | null |

The requested manifest retains `repeats: 5`, `cpuMetric: "user+system"`,
`requireAllGlobals: true` and `requireFullMemoryEndpoints: true`. Both
`loadRecipe` and `projectCapture` pass for both original recipe directories.
Recipe artifacts, including the exact snapshot, module and WARP, pass their
original SHA-256 checks.

## Exact allocation blocker

`tools/bench-box.js plan` exits 1 with
`unique pinned raw global endpoints required` for AoEII. Its `globalProof`
selects logs adjacent to the replay, selected root-level capture-log directories,
or an explicitly declared producer path. AoEII's original recipe names
`capture-20261204/window.warp`, while its original capture evidence pins
`capture-20261204/record/window.warp.globals.jsonl`. That original nested
`record/` path is excluded by the current selector. The sidecar exists, has the
declared SHA-256
`332148ad73850af7c499a721c3c8da22b03a8efaa2d05a182064c8dc312839dd`,
and contains both complete endpoints. Heroes3 passes the planner's globals and
FULL-memory proof extraction.

The task explicitly requires `tools/bench-box.js` to remain read-only. No
maintained code was changed. No recipe, capture metadata, global value or
identity was edited, relocated or regenerated to force admission. A bounded
future repair would teach `globalProof` to recognize this original pinned
producer layout while preserving unique-path, containment, SHA-256, instance,
global-count, endpoint and FULL-memory checks. That repair needs ownership,
focused tests and the locked build before publication. Receipt assembly also
calls `globalProof`, so changing only the allocation plan would be insufficient.

## Bounded verification

The run-local `preflight.cjs` audits the original pinned sidecar directly and
uses the maintained `shellSource`, `globalObserver`, replay core and
`validateReplay` without changing those files. All four fresh native engine
processes exit 0 without signals. V8 15.7.57 and SpiderMonkey C158 verify FULL
memory and all 4411 mutable globals at BOTH endpoints: twelve Heroes3 instances
and one AoEII instance, each using shared 512 MiB memory. Replay hashes, marks,
calls and crossing counts match; settings and loose mismatches are empty and
flush is false. Timing is disabled with `now() => 0`; these local checks are
semantic verification only and provide no CPU baseline or quiet-host claim.
Exact engine binaries, versions, endpoint hashes and original artifact hashes
are retained in `preflight-audit.json`.

New isolated status entries live in
`scratch/perf-suite/heroes3-aoe2-canonical-quiet-cpu-baselines-20261205/`.
They reference the original recipes and record the queue blocker with CPU null;
they do not replace canonical entries. Historical Heroes3 5101/5100 exclusions,
UNKNOWNs and rejected scopes, AoEII media and canonical recipe, and the
independent mouse/gather route remain unchanged. No regression, speedup or
optimization comparison is claimed.

Box ID, state, expiry, creation/stop times and stop receipt are all null because
no box was created. There are no remote results to retrieve or box watchdogs to
stop. Final process cleanup, publication receipts and evidence hashes are in the
run's `result.json`, written last.
