# Heroes III current-main performance preflight, 2000

No authentic current-main performance result or working measurement recipe was
produced. The precise implementation blocker is
`COMPRESSED_ENGINE_CPU_SUITE_INTEGRATION_UNAVAILABLE`. This is Windows 98
emulator compatibility/performance engineering. No additional day, battle,
reward, checkpoint, guest inspection or gameplay input was attempted.

Published `origin/main`, freshly fetched with the required strict SSH settings,
was `92b26607ccfde7dd0c9fd7bb95e79e258ec155c9`. Its Git sources were read through
the existing scoped immutable-source loader, excluding unrelated worktree WIP.
A compiler-only build under `/tmp/wine-build.lock` produced 2,706,885 bytes,
SHA-256 `925d35644905bbd31e50e2b296be63ff17422154829ce8fe966b77013c8318f0`;
its snapshot twin hashes to
`29a27e904fa0d51cfee3c65232923c72339aea6e01ff8e60ce0d98bf34ac0ce0`.
This was not a full `tools/build.sh` run. No maintained code changed. Modules
were hashed in memory and discarded; the source commit, compiler-input hashes,
scoped source inventory and recovery commands are retained instead of copies.

The newest 1992 save at batch 14071 names base module
`1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`.
Only its bounded META was read. It differs from the current base module; no
restore was attempted and no saved fingerprint was rewritten. The canonical
Heroes recipe still identifies the older `cc97c8c0` capture. Neither artifact
was promoted or replaced, and this work makes no historical/current equivalence
claim. It does not claim that every possible retained seed was inspected.

The causal chain is in the pinned published source:

- `perf-production-runner.cjs` emits segmented gzip recordings with the explicit
  `transport-host-and-native-shell` CPU scope. Its current presentation path is
  also hardwired to GDI-only publications, so it cannot be assumed to provide
  the DirectDraw Heroes denominator.
- `wasm-replay.js` wraps the Node gzip transport process in `cpurun`; that Node
  process starts and waits for the native shell. These counters include the
  transport process and its waited child. They are not engine-only counters.
- `perf-suite.js:requireMeasurementIntegration` rejects these recipes before
  capture projection or measurement receipt validation. Its receipt validator
  separately requires the engine-process scope with no descendants.
- `bench-box.js:plan` goes through the same capture projection, so creating a
  quiet box does not fix admission. No box was allocated without eligible work.

The focused attempted fix was an adapter-only bridge: feed the existing
compressed observation parser's result into the suite while preserving its
CPU scope. `attempt-adapter.cjs` exercises the actual published parser and
validators using explicitly synthetic contract data, without executing an
engine. Both d8 and SpiderMonkey branches reject the bridge. Removing the
transport declaration or relabeling its counters would misrepresent the
measurement; neither was done. This attempt does not implement a new native
counter or a complete compressed measurement path. It establishes a failed
small fix, not game performance or a general impossibility result.

The missing implementation must connect compressed full-state qualification
to suite admission and independently account for the actual native engine
process, retaining engine identity, termination, custody and both raw CPU
counters. Heroes additionally needs authenticated DirectDraw presentation
events in its production capture. Frozen LF2 recorder/blit/GDI-audit code was
not edited. No automatic safety-review rejection occurred in this task.

Validation against the pinned published sources: 101 suite/adapter tests passed
and all six earned-input ordering scenarios passed. Seven run-local contract
checks passed, including preserving the old save's incompatible module
identity. An initial test-loader preparation failed because
`test/test-perf-receipt.cjs` is absent from this published revision; that log is
retained, and the corrected invocation uses the published adapter/suite tests.
These are component/preflight checks only, with no game-measurement credit.

Evidence is `scratch/runs/heroes3-current-main-cpu-fps-perf-suite-20261208T2000/`.
The per-game status entry is
`scratch/perf-suite/heroes3_demo/current-main-cpu-fps-perf-suite-20261208T2000.json`.
It records a blocker, not a working `recipe.json`. CPU per presentation, CPU
per guest second, guest-time frame rate, CPU-derived throughput and physical
FPS are all null. No native samples or medians were selected. Box ID, state,
expiry and stop receipt are null. No runtime, slot, input or helper remains
open; no game was started, so normal Quit was not applicable.
