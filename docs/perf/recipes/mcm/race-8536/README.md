# MCM ordinary race, 8536 — UNREADY preparation

December 18, 2026. [Investigation and recovery details](../../../../re-notes/motocross-madness-race-8536-20261218.md).

All 311 registered original inputs are absent. Microsoft returned 404, ModDB's
download returned 403, and the Zone mirror supplied a truncated 8 MiB installer.
No original scope, current throttle/steering/normal Quit, gameplay snapshot,
WARP or CPU measurement exists. Historical forward driving remains separate.

The validated preparation lives at
`scratch/perf-suite/motocross-madness-race-8536/mcm/recipe.json`, with identical
`perf-preparation.json` inside `scratch/runs/motocross-madness-race-8536-20261218/`.
Recover it using the following schema-1 record:

```json
{
  "schemaVersion": 1,
  "kind": "game-preparation",
  "app": "mcm",
  "commit": "a582bd04016adf6e2995cff9c067aa5397db1fbf",
  "limitations": [
    "UNREADY: 0/311 registered original inputs present; no original scope started. Missing media is not an emulator regression.",
    "Recovery failed: Microsoft404, ModDB403, Zone8388608B truncated installer; range probe200 without Content-Range. Partial removed, no extraction or substitute edition.",
    "Historical forward displacement remains separate. Current throttle, distinct steering, normal Quit and renderer latency are untested; no WASNAP/WARP/CPU/FPS evidence.",
    "Recover complete original trial at test/binaries/shareware/mcm/mcm_ex; MCM.EXE1029632B SHA256f0370d1d526be46eaf6ea5f941f185a393a8432baec695e1529f8672a314a71b. Pin canonical build before runtime, respect resource admission and independent balanced release."
  ]
}
```

Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/motocross-madness-race-8536`.
Expected: zero runnable recipes, one preparation, `targetMet:false`.
This entry does not replace the historical `tools/perf-release-workloads.json`
MCM route or qualify that older workload as current playable evidence.
