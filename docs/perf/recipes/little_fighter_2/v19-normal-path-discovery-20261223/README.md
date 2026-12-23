# LF2 v1.9 normal-path discovery recovery

Outcome: authored caller lease refusal before Chrome or the original game.
Read the [finding](../../../../re-notes/lf2-v19-normal-path-discovery-20261223.md).
Evidence is `scratch/runs/P1-lf2-v19-normal-path-discovery-20261223/`.
The failed scope is closed. **Do not rerun its launcher or contact old endpoints.**

Recover published source from Git commit
`6a85fbb4d106625354fd0ff48e011cb100480480`. Foreign physical changes are
preserved in `foreign-before.binary.patch`, not adopted. The retained
`authored-sources.patch` archives only this task's own run-local scripts.
Its launcher is a historical failed caller, not an executable recovery plan.

`compiler-equivalence.json` authenticates the canonical module by reference at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
The predecessor's [module/source recovery](../completed-update-observer-20261223/README.md)
and [stock preparation](../stock-gameplay-20261223/README.md) remain applicable.
Retain canonical v1.9, executable SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Do not substitute v2.0 or use the dirty physical build.

Read-only checks need no guest execution:

```sh
node docs/perf/recipes/little_fighter_2/completed-update-observer-20261223/static-check.cjs \
  test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe
```

Keep `outer-native/receipt.json`, actual outer tool completion,
`independent-watch-{ready,terminal,joined}.json`, owner identity, preflight and
guardian receipts, frozen callers, source/media equivalence, host sampler
check, declared windows and physical closure. There are no game screenshots,
CDP endpoints, queue journals or controller gzip streams to recover.

The outer caller passed `stdio:'inherit'` to the native supervisor. The added
child boundary therefore lost the parent's nonstandard lock descriptors;
the native owner refused before any browser work. A future corrected caller
must explicitly retain/map the actual held lock descriptors through that
boundary (or acquire them in the native owner), keep its actual-descriptor
check, and test the topology. No fix or fresh native topology test was made
in this scope.

The 90 predecessor controls and 50 maintained assertions are reused only by
authenticated relevant-source equivalence. Full ordinary-update/load-skip
semantics, six-fighter gameplay, audio/input, normal Quit, qualified cadence,
top cost and release/perf-entry gates remain open. Box ID/state/expiry/stop
receipt are all null. `result.json` is written last after publication and
closure verification.
