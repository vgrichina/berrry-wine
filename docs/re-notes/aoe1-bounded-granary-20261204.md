# AoE1 Homelands: bounded controller and Granary order, 2026-12-04

One fresh current registered original run reached the world and placed a
Granary through ordinary controls. Personally viewed full captures establish
starting wood **250**, food **300**, Stone Age; the selected Hatti Villager
**25/25**; **Build Granary (G), Wood: 120**; a valid preview; then wood
**130**, food **300**, a foundation and the selected **Builder** panel at
batch **1737**. No guest patches, forced calls, cheats or imported saves.
This is Windows 98 emulator game compatibility work; controls affect only
the emulated game. Granary completion and selected building HP remain unknown.
The original [objective map](aoe1-homelands-objectives-static-20261202.md)
still requires two different eligible building types and 500 food for Tool Age.

Evidence: `scratch/runs/20261204-aoe1-bounded-granary/`. Captures 01–06 were
personally viewed. `06-granary-foundation.png` is the last successful image;
the pending `07-granary-progress.png` was never produced.

## Controller contract and focused checks

The retained predecessor sent `step:450` under one 30-second ACK deadline.
Its last ACK was 1260 and shutdown reached 1538; neither crash nor deadlock
was established. Offline inspection justified a controller repair rather
than an emulator change. `tools/aoe1-bounded-controller.cjs` splits advances
into at most 32 batches (this run uses **16**), requires exact `ran`, batch
increment and frozen state, and enforces a fixed absolute stage budget
(**120 seconds** here). Successful ACKs never renew that budget. The caller
uses the control session's terminal **10-second per-request** ACK guard,
and retires the process on any error. No timed-out request is retried.

The new focused test covers 450 batches with 45 seconds of simulated work,
partial/unchanged/nonfrozen replies, nonrenewable total expiry, an actually
stalled promise and invalid inputs. Existing control-session tests pass.
The worker's fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed,
native receipt exit 0/no leaks. No original oracle was changed.

In the game, the repaired 450-batch briefing advance retired **1158 → 1608**
in **29 acknowledged chunks**, taking **49.498 seconds**. This crosses the
old 30-second boundary with actual acknowledged progress and reaches the
personally viewed world.

## Fixed follow-up boundary and closed resources

A later 640-batch observation requested after placement hit the unchanged
120-second stage budget. It acknowledged **416 batches**, ending at **2153**;
the next 16-batch request was pending. Later chunks took around 8 seconds,
still below their 10-second ACK guard. The controller sent SIGTERM once and
permanently retired the scope. Shutdown reports **2164**; this is not an ACK
or a world observation. Construction completion is unknown. This is a finite
controller work-budget boundary, not an established emulator hang. No second
runtime, extension, adoption or stale endpoint contact followed.

CLI close was 0 with both EOFs; controller and actual native scope exit were
1, native `leaked:false`. The tool's enclosing launch wait reported **143**,
whose sender is unknown; that does not override the retained native receipt.
Slot 1 was occupied and never taken; the run used **slot 2**, one 512 MiB
cooperative guest. No box was created (ID/state/expiry/stop receipt all null).

## Tested inputs and checkpoint recovery

The runtime retained the fresh canonical module `current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
2,636,446 bytes, with `current-facts.json` (152 verified inputs).
Runtime Git was `f110f01f266a559c0f63a63fa7fe4fdeee8a58e6` plus retained
`source-runtime.diff.gz` and `new-runtime-source.patch.gz`. These preserve
shared unpublished source, not a clean-HEAD qualification. No source-tree
snapshot or media copy was made. `media-before.json` pins the 129 declared
original files; postflight records any differences. `command.json` preserves
the ordinary route and fixed execution flags (Node 20.20.2, software 640×480,
200,000 blocks/batch, batch clock 50 ms, max 9000 batches/600 seconds).

The older admitted checkpoint requires its historical exact module and
execution fingerprint, so was not used for a current-module observation.
The new **world.wasnap**, saved at **1641**, contains the current selected
villager's Build menu before the Granary order. `snapshot-status` acknowledged
done, no refusal. Restore equivalence was **not tested**. Recover it only
with the retained exact module and execution flags in `command.json`, and
the pinned originals at their registered paths. Its pre-save scheduled route
must be retained for fingerprint matching. It is not a completed-Granary save.
