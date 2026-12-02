# Little Fighter 2: explicit CLI clock and actual fight performance

Task T-c2cdfca7. Evidence: `scratch/runs/20261202T0800Z-lf2-clock-live/`.
Original game, binary identities and guest keyboard input are Windows 98
emulator compatibility/performance engineering. No game files were changed.

## Route correction and visible result

The maintained menu schedule assumes **200 guest milliseconds per batch** at
100,000 blocks/batch. The current CLI defaults to the 5,000-blocks/second
service clock, making a full batch approximately 20,000 guest milliseconds.
Therefore this route must explicitly pass `--tick-ms-per-batch=200`.
Changing only that clock option reproduces an actual HK_Coliseum fight at
batch 1131. The original menu input through batch 946 is unchanged; no extra
menu keys or guessed overlay navigation were added.

The cold run's selected screenshots show P3 near x268 before input, near
x420 after Right alone (1132 down, 1162 up), and an attack pose after Enter
(1164 down, 1170 up). Three active HUD panels, the CPU opponent and arena
weapons are visible. Personal image review establishes gameplay; the retained
pixel regression additionally reports 211,749 changed pixels for movement and
200,082 for the attack interval. These differences also include ordinary CPU
motion and arena scrolling and are not an isolated attack-hit measurement.

The preceding worker's `20261202-lf2-current/fight*.png` and `fight.wasnap`
remain **character selection, not gameplay**, despite their historical names.
They were preserved untouched. Its queued explicit-clock comparison never
started: PID555369 was the exact childless `flock` waiter with parent555368.
Identity/children receipts precede cancellation, and both PIDs are absent in
the following receipt. No foreign process was signalled. All fresh execution
used the expressly assigned `/tmp/wine-goal12-lf2.lock`, sequentially.

## Snapshot, replay and fixed work

The cold run saved `gameplay.wasnap` at actual batch1131, within requested
`1131+20`. Restoring it and continuing to1195 matches the uninterrupted run's
memory hash, import-crossing count/digest, every host-part digest and final
PNG. An immediate restore/save round trip matches every non-META chunk.
All six runtime scopes exited0 with `leaked:false`; the retained native
engine receipts separately verify each shell child's successful termination.

The WARP window1131..1181 records **10,000 actual guest milliseconds**, from
226,000 to236,000, and **164 presentation boundaries**, from frameEnds2497
to2661. These counters were sampled at WARP's SNAP/END loop tops; the final
PNG and any work after END are excluded. LF2's maintained frame analysis
identifies the primary-surface presentation Blt as its frame boundary. There
are 50 top-level WARP run calls, not 2,854 export crossings or 38,444 import
crossings. Node, native V8 and native SpiderMonkey all reproduce full-memory
hash `2907475596:586213281`, without guest-only hashes or loose mismatches.

| Engine | Whole-process CPU ms | CPU ms / guest second | CPU ms / presented frame |
|---|---:|---:|---:|
| V8 15.7.57 | 2022.935 | 202.2935 | 12.33497 |
| SpiderMonkey JavaScript-C158.0 | 1542.501 | 154.2501 | 9.40549 |

CPU is the engine child's wait4 user+system time, all threads, including
startup, compilation, restore, tier-up and verification. These are fixed-work
measurements on a shared host, not wall FPS, steady-state FPS, an optimization
comparison or a release promotion.

## Exact reusable entry and recovery

`scratch/perf-suite/little_fighter_2/recipe.json` is now a validated measurement
entry with snapshot, WARP, exact snapshot twin, input script, source patch,
capture evidence and both engine records. Its former incomplete recipe is
retained as `recipe-preparation-20261202.json`. The run contains a standalone
one-game suite with identical linked bytes; other games and preparation
entries were untouched. Re-aggregate the actual retained measurements with:

```sh
node tools/perf-suite.js run \
  --suite=scratch/runs/20261202T0800Z-lf2-clock-live/suite \
  --records=scratch/runs/20261202T0800Z-lf2-clock-live/records \
  --required-apps=little_fighter_2
```

For fresh execution, use retained `command.json` for the cold route,
`restore-command.json`, `roundtrip-command.json`, `record-command.json` and
`native-suite-command.json`, with fresh output paths and finite
`tools/native-supervise.cjs` custody under the assigned game lock. Keep the
explicit clock and all execution flags when restoring. Native replay uses
the bundled `tools/perf-warp-runner.cjs` via `tools/perf-suite.js run` with
the actual native shell binaries, never their wrapper scripts.

Tested source HEAD: `daeb4075c1656aa829fb972a69acf112743ada1a`, plus retained
`source-with-new-files.patch` and hashed source inventory. Base module SHA-256:
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
Snapshot twin SHA-256:
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
The completed locked build reproduces that base module. The exact unique
snapshot/WARP/module bytes are retained; regenerate the snapshot twin with
`prepareModuleBytes` only when its hash agrees. Do not substitute a gexport
module. All517 media-manifest entries still match the predecessor's recorded
identities, including the separately pinned original executable. The installed
536-byte reduced three-fighter index remains the maintained compatibility
profile, not evidence that the full stock roster fits.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passes;
`node test/test-cli-tick-ms-input.js --source-only` and
`node test/test-batch-clock.js` pass. The run-local `validate-run.cjs` passes
the cold menu/clock, selected image statistics, actual snapshot/restore,
full-hash/native-record identities and closed-process checks. It is retained
inside the run because tracked tests must not depend on scratch evidence.
Foreign candidate-test and earlier note WIP were preserved.

No remote box was created (box ID/state/expiry/stop receipt: null).
Browser input/audio, fullscreen, complete stock-roster capacity, licensing for
redistribution and the remaining release gates are outside this measured CLI
result; no public deployment or readiness promotion was performed.
