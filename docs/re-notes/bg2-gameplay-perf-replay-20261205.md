# BG2 dungeon movement fixed-work replay (2026-12-05)

T-797f7d86 run `bg2-gameplay-perf-replay-20261205T182337` records ordinary
Minsc floor movement from the original S75301 party. This is Windows 98
emulator compatibility/performance work; guest input and memory are used
only to run the game. Historical1322 remains UNKNOWN, and rejectedBG0416
and every part of its rejected scope remain untouched.

## Observed gameplay and recording

One fresh native cooperative session restored all six instances and 19 host
parts at S75301. The initial PNG is byte-identical to the preceding original
party run. Original module `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
all six autosave mounts, 665 source/input pins and four existing recipes are
unchanged. Recovery uses the predecessor's authenticated historical source
loader and saved-configuration constructor. Three additional recorder files
come from published commit `9da62a68f26c711b622a8022d786a56974a39fe4`;
shared recorder WIP was neither loaded nor edited. `runtime-preflight.json.gz`
and `runtime-imports.json.gz` pin the actual sources.

The supported `--replay-record` API recorded **76901..77201**, 300 batches,
**3766 actual guest milliseconds and 113 presentation events**. The window
includes the ordinary floor command and balanced Space unpause, then Minsc's
movement. Personally inspected `window-start.png` shows the paused character
near (378,82); `window-end.png` shows Minsc 63/69 near the requested (520,110).
After 1001 further batches, `settled.png` shows his ring at (517,111).
No combat, quest advance, area transition, audio or logical/physical FPS claim.

`commands.ndjson` and `acks.json` retain all 30 sequential commands and ACKs.
The recorder uses published range/allocation APIs, with seeds derived from the
retained module's region facts, and full import scans. No settings override,
loose mismatch or reduced-memory comparison was used. `boundaries.json`
retains the original clock/presentation counters. `artifact-pins.json` pins
the WARP, exact snapshot twin, inputs, recovery checkpoint and selected PNGs.

## Exact replay and recovery

Both V8 and SpiderMonkey passed strict full replay, all 124160 export and
43947 import crossings, and **4411 mutable globals on each of six instances
at both endpoints**. Full 512 MiB memory hashes are
`[3851393309,1912732498]` at SNAP and `[3984988978,1738288849]` at END.
`strict-summary.json` joins actual shell logs and native exit receipts.
The original raw globals, page hashes and sparse END memory remain retained;
`end-memory-validation.json` independently reconstructs all 131072 pages.

The initial V8 verifier invocation omitted the shell argument separator and
failed before replay. Its closed receipt is preserved. The fresh corrected
invocation exited zero and emitted strict PASS; an aggregation script first
read the older log, so the final summary explicitly reads the fresh log and
matches its native receipt. Neither issue changed the game or recording.

Supported snapshot control saved `recovery.wasnap` at **S77202**, 47906 pages,
six instances and 19 parts. Snapshot status confirmed completion. This new
checkpoint was **not separately restored**: the assignment allowed one game
session. It is a post-window continuation checkpoint, not the WARP's SNAP.
Replay restores its own exact start state from the WARP. Full game recovery
starts from the original S75301 and executes the retained commands; the
predecessor's `prepare.cjs` reconstructs and authenticates the historical host.
To continue from S77202, use that same host/module/configuration with only
`--snapshot-load` replaced by the new checkpoint path.

From the checkout root, with `R=scratch/runs/bg2-gameplay-perf-replay-20261205T182337`,
the verification commands are:

```sh
/home/user/.jsvu/engines/v8/v8 --snapshot_blob=/home/user/.jsvu/engines/v8/snapshot_blob.bin "$R/strict-shell.js" -- "$PWD/$R" "$PWD/tools/wasm-replay"
LD_LIBRARY_PATH=/home/user/.jsvu/engines/spidermonkey /home/user/.jsvu/engines/spidermonkey/spidermonkey "$R/strict-shell.js" "$PWD/$R" "$PWD/tools/wasm-replay"
```

These commands disable timing and check all endpoint memory/globals. Run
them under bounded native supervision and the weighted global slot policy.
Recording recovery is `prepare.cjs`, `entry.cjs`, `launch.cjs`, `exact-args.json`
and the command transcript in R; use a fresh evidence directory for another
authorized session. The launcher proves two persistent PING/PONG exchanges
before START, admits any two slots for at most 180 seconds, and supervises
one guest for at most 600 seconds with a 780-second overall guard and a
1560000000-byte free-disk floor. This session used slots 1+2 and quit normally.
Focused saved-configuration (eight checks) and runtime-startup (four tests)
checks pass. No maintained code changed; no build was needed for this note.

## Supplemental perf entry and limits

`scratch/perf-suite/baldurs_gate2_demo/gameplay-perf-replay-20261205.json`
links this exact fixed workload, hashes, commands and quiet measurements.
The window is deliberately short: **3.766 seconds does not satisfy the
canonical perf-suite's 8..12-second duration**. Its start is an internal WARP
SNAP, while the ordinary recovery checkpoint is one batch after END.
The sidecar is a reproducible supplemental replay entry, not an accepted
canonical game-measurement recipe or a replacement for any original recipe.
Do not round its duration to ten seconds or promote its qualification.

Quiet CPU results and box closure are retained under `R/quiet/` and summarized
in the sidecar and final run result. The queued batch uses five repetitions
on both engines for BG2 plus two retained, unchanged Caesar III/Cave Story
control replays. Only WARP/snapshot/module inputs and replay helpers are
transferred; no game media or source tree. CPU is whole native engine
user+system from wait4, including compilation, restore, tier-up and verification;
it is not isolated gameplay CPU or a performance improvement comparison.

All 30 trials passed. On the four-core AMD EPYC box, BG2's median receipts
are **3908.570ms V8 16.1.72** (3531.927ms user + 376.643ms system) and
**4438.234ms SpiderMonkey JavaScript-C162.0** (4079.826ms user + 358.408ms
system). Each is the actual middle combined-CPU sample of five, not a sum
of separately selected medians. These numbers apply only to this short replay.
All 121 remote evidence files were retrieved and SHA-256 verified before stop.
Box `bx_5xh9r9py`, created 18:36:11.328Z, was verified **archived** at
18:38:10.801Z; stop receipt `stop_d45bc1a820590403`, expiry
2026-12-05T21:26:11.328Z. No CPU timing was taken on the shared ops box.
