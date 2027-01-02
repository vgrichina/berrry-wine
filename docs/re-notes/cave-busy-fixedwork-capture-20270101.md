# Cave Story: genuine busy checkpoint, recording gap remains

Run: `scratch/runs/P1-cave-busy-fixedwork-capture-20270101T0240/`.
Recipe preparation: `scratch/perf-suite/cave_story_en-current-20270101/cave_story_en/`.

One fresh original loaded the actual earned0145 Profile
`0b1ab17b84843d11ce64e661facc8edd242fc1b6cf51842973a33cb402608b6d`
and followed genuine0215 ordinary key edges into First Cave. Further ordinary
X/Z/direction inputs produced active jumping, firing and critter contact through
batch2702. Reviewed named screenshots2302,2350,2650,2702 show player, enemies
and projectiles. Player HP5 became4; no enemy kill, new earned Save, or campaign
completion is claimed. This implements and exercises original emulated Windows
input compatibility. No guest state, executable or Profile was synthesized.
The hermetic CLI schedule opened no external control-client lease.

The original was current at capture: shipped module
`da57c0bd2523ae18454f657d8da108b890125f584af06ffa81f10704301f7070`,
168 compiler inputs and196 canonical files matched the preceding authenticated
binding. Actual conditional ROOT authority and0030 actor/guard identities were
checked continuously with AbortFIRST. Initial available RAM was4,124,008,448
bytes; observed minimum3,320,561,664 and minimum disk7,097,757,696. Slot2 was
acquired nonblocking behind the other tasks. CLI exited naturally0 following
ordinary Quit; actual CLI absence preceded owner finish. Native helper and whole
parent both closed0 with real stdout/stderr EOF and fsync. No audible audio was
captured or reviewed; original guest audio code remained enabled.

## Checkpoint and fixed work

`busy.wasnap` is a genuine batch2302 snapshot, SHA256
`dfeae05fafe7c7fcc2062cca17c1f1b7d9bebc0b5121c4a4b4eb750b0d25d386`.
`current.snapshot.wasm` is the exact maintained snapshot run-depth/global-export
wrapper, SHA256
`57f5c830927e810bb2355d776217a2e9b09cfe1edc5bf21e4c33841e8c2c49e0`.
A plain global-export module is not a substitute. Retained artifacts are
hardlinked under run `artifacts/`; relocation provenance preserves earlier
absolute command paths without modifying historical receipts.

The observed window2302..2702 contains8000 guest milliseconds and400 presentation
events: actual saved `get_present_frame_ends` counters1704→2104. These are neither
physical FPS nor independently counted logical game frames. The original endpoint
snapshot is retained. `original-capture-audit.json` records actual player/stage,
clock, memory and presentation evidence.

Maintained `tools/snapshot-verify.js` passed A/C/R for400 batches:
full512MiB memory, both instances with6292 mutable globals each,22 HOST parts,
26 chunks and324433 guest crossings. A/C PNG hashes match. A separate comparison
proves all26 original endpoint chunks equal the restored endpoint; metadata
matches except creation time. See `verify-exact/exact/verdict.json` and
`original-to-restored-end.json`. This verifies snapshot continuation, not a
completed WARP replay.

## WARP remains incomplete

The first exports-sync recording was deliberately stopped when the documented
`heavy` preset was identified as the maintained suitable setting. That scope
closed FAILED/UNKNOWN, including finite CLI kill and actual helper/whole1
EOF/fsync. Its partial WARP is quarantined under `record/abandoned-window.warp`;
it is not a benchmark input. A fresh heavy attempt lost the nonblocking slot
race to LF2 before allocating any owner or guest. A later fresh heavy attempt
acquired the slot but correctly refused current compiler-input pins before
starting a CLI: `src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat` changed
while waiting. `source-transition.json` records both differences. The shipped
module remained da57, but the checkpoint is not qualified against the subsequently
published source HEAD. No pin weakening, source rollback, metadata rebinding,
incompatible restore or source/build mutation was used.

Earlier derivative attempts also preserve an initial RAM refusal before guest
allocation and a strict execution-fingerprint refusal caused by omission of the
original `--save-vfs` flag. The successful derivative retained that exact flag.
These are closed, separate scopes; no stale endpoints were contacted.

The per-game `recipe.json` deliberately remains `game-preparation`; maintained
perf-suite validation finds one preparation and zero accepted measurements.
There is no complete accepted WARP, full WARP replay comparison, perf-suite
entry, release threshold, or performance quality claim from this task.

## Recovery and completion recipe

Use the retained genuine WASNAP, exact wrapper and ordinary `input.txt`, with
`original-cli-args.json` as execution-fingerprint authority. Preserve the exact
original `--save-vfs` path. `make-phase.cjs` and the prepared
`record-resume/cli-args.json` show the real per-game recording recipe:
`--snapshot-load=.../busy.wasnap --replay-window=2302:2702
--replay-sync=heavy --replay-segment-mb=64 --replay-record=.../window.warp`.
Do not rerun expired task launchers or reuse the closed runtime authority.
First establish legitimate current-source/module provenance under a fresh task;
if the module changes, earn a compatible checkpoint rather than transplanting
metadata. Then complete recording, verify full memory/all mutable globals with
no loose/range exclusions, and derive actual WARP work counts before promoting
to the maintained measurement schema. The original route need not be repeated
merely to reproduce this already verified compatible checkpoint.

No source changes or new build campaign were made. Unchanged-source FULL/focused
receipts were authenticated for the original and successful restore before the
later source transition; they do not qualify the new source. Only this note is
tracked. No quiet box was created (box ID/state/expiry/stop receipt all null).
Queue a decent multi-game replay batch or real full A/B before creating one;
copy only module/replay/helpers there. No final timing or FPS was measured here.
