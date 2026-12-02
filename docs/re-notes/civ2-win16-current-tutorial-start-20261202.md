# Original Civ II Win16 current startup, 2026-12-02

**Startup controls observed; tutorial and first gameplay consequence unverified.**
One fresh original `civ2_win16` run reached the main menu, then “Select Size
of World.” It stopped there at route ambiguity within the finite window.
No tutorial map, city founding/naming, unit action or turn consequence was
reached. This is a partial route observation, not an emulator defect or a
gameplay qualification. MGE was not run.

Evidence: `scratch/runs/20261202-civ2-win16-current-tutorial-start/`.
I personally inspected all five named PNGs below at their original size.
Emulated keyboard/mouse handling here tests Windows compatibility inside the
emulator; it does not capture the host user's input.

## Prerequisites and exact identity

`media-before.json` rehashes all **350/350 declared paths** from the latest
[fixture inventory](civ2-win16-fixture-recovery-path-20261202.md). Every exact
path, size and SHA-256 matches that inventory. Postflight rehashes every path
again: zero changes. The executable remains 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
These are retained local identity comparisons, not external authenticity proof.
No fetch, substitution, manifest relaxation, installer or host media write.

No coordinated source read-ownership agreement was available. The documented
[full-build-lock fallback](../route-build-pin.md) was used: one
`flock -w 2400 /tmp/wine-build.lock` retained the lock continuously through
the complete ordinary `bash tools/build.sh`, route, child/pipe closure and
postflight. Hash comparisons were additional evidence, not a source lease.
`ownership.json`, `locked.cjs`, `full-build.json`, `full-build.log` and
`locked-close.json` retain that scope. The build passed; its wall-budget
warning was nonfatal and is not a performance result.

Tested Git HEAD: `399e0e6150d6c8f30c0686fae463340929df80ba`.
The strict current-build verifier passed before and after the route with 152
compiler inputs. `provenance.json` retains its complete result, Node identity,
compiler and build fingerprints; `pins-before.json` records runtime/source
identities and `postflight.json` reports zero pinned-file or media drift.
Git plus `source.diff.gz` and `new-source.patch.gz` recovers relevant shared
source state; no source tree archive was made. This worker changed no source.

| Retained input | Bytes | SHA-256 |
| --- | ---: | --- |
| `current.wasm` | 2624624 | `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` |
| `current-facts.json` | 3497900 | `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25` |

## Commands and observed controls

Admission and retained-lock controller, from `/home/user/wine-assembly`:

```sh
flock -w 2400 /tmp/wine-build.lock node scratch/runs/20261202-civ2-win16-current-tutorial-start/locked.cjs
```

Inside it, maintained `tools/route-scope.cjs launch` loads the task-owned
`route.config.cjs`; its scope acquires slot 1 and starts `controller.cjs`.
This app has no `bigMemory` flag, so it takes one weighted slot. No parallel
route was launched. `command.json` preserves the actual CLI vector:

```sh
WA_SKIP_EXE_COMPAT_PATCHES=1 node test/run.js --app=civ2_win16 --batch-size=100000 --control-stdin --frozen --max-seconds=180 --max-batches=8000 --quiet-api --quiet-blocks --no-close --repaint-every=1000000 --no-build --wasm=scratch/runs/20261202-civ2-win16-current-tutorial-start/current.wasm --clock=batch --tick-ms-per-batch=20
```

The original Win16 notes supplied the first two click coordinates and batch
schedule. Later inputs were chosen from inspected screens. `commands.ndjson`
retains every exact send, ACK and UTC time; `request-*.json` retains the chosen
actions. The batch below is the control ACK's current batch, not proof of a
particular guest wndproc dispatch time.

| Batch/control | Personally observed capture/consequence |
| --- | --- |
| Step 400, capture | `startup-400.png`: English selected, Français alternate, OK/Cancel language dialog. |
| 400 move (209,280), step 10; 410 down; step 20; 430 up; step 270 | `after-language-700.png`: “Civ2 Diplomatic Heralds” memory-option dialog, “Turn OFF heralds” selected. The language dialog is gone. |
| 700 move (322,327), step 10; 710 down; step 20; 730 up; step 220 | `after-heralds-950.png`: starfield and animated intro content. The heralds dialog is gone. Audio and complete movie playback were not tested. |
| 950 Escape down; step 40; 990 Escape up; step 40 then 100 | `after-intro-1130.png`: Civilization II main menu, “Start a New Game” selected; other visible choices include Prepared World, Customize World, Begin Scenario, Load a Game, Hall of Fame and Credits. |
| 1130 Enter down; step 40; 1170 Enter up; step 40 | **Final capture `new-game-1210.png`**: “Select Size of World,” Normal (50x80 squares) selected, with Small, Large, Customize, OK and Cancel. |
| 1210 quit | Explicit quit ACK, stdin ended, actual process close followed. No further guest controls. |

The observed menu had no direct tutorial choice. Accepting its selected new
game opened world-size setup; it did not establish the tutorial route.
With the bounded window nearly spent, I stopped rather than infer a tutorial
checkpoint or replay the historical 16 Enters. The supplied historical
recipe remains exploratory. No `keypress:98`, city name or turn/unit action
was sent, because no corresponding gameplay screen was reached. This does
not prove tutorial entry is broken or that the tutorial fixture was read.

## Closure and limits

CLI started at 22:35:43Z and explicit quit was acknowledged at
22:38:18.085Z. `game-close.json` records PID 2554841, exit 0, no signal and
both stdout/stderr EOF. Both left-button clicks and both keyboard keys were
released before quit. `explicit-quit.json` records ACK and stdin end.

Maintained nested scope and launch returned actual exit 0 at both levels,
with no supervisor errors, signals, termination triggers or leaks;
`scope-close.json`, `launch-close.json` and their native receipts retain the
complete metadata. Game native deadline was 210 seconds (cleanup 220);
outer deadline 235 (cleanup 245). The CLI limit was 180 seconds, 8000 batches;
the actual final batch was 1210. Slot 1 was released with controller closure.
The board watcher was stopped and joined, postflight passed, and the build
lock was released only when the locked process exited 0 at 22:38:20.884Z.

Focused maintained route-scope regression passed, including injected nested
failure propagation, success, receipts and hook/error paths. No test threshold
was changed. Native disk monitoring sampled a minimum 8,531,742,720 bytes
free, above the 6 GB floor, with no disk trigger. New evidence is below 100 MB;
all retained captures are referenced observations, including the final one.
No snapshots, WARP/replays, benchmark, browser, guest patches, forced readiness,
callbacks, workers, downloads or installs were used. No automatic-review
rejection occurred. No test box was created: box ID/state/expiry/create/delete/
stop receipt are all null. `result.json` is sealed last after publication and
evidence checks.
