# UT348 rooted short movement: restore recipe mismatch

Run `scratch/runs/ut348-rooted-short-ground-movement-20261206T022746/`
made **no gameplay progress**. Its sole original attempt failed before restoring
S1432 because the task-local preparation changed the fingerprinted `--save-vfs`
argument. This was an investigation setup error, not an emulator defect.
This work concerns Windows emulator compatibility/input engineering; original
native code and selected guest fields serve only to understand emulated gameplay.
No workers were launched.

The required exact recipe is still
`ut348-playable-checkpoint-bot-encounter-20261206T004518/route.json`
`checkpointPlan.restoreArgs`, including its original save-VFS path. The attempted
arguments instead substituted this run's `game/vfs` directory. Production
`readLoad` rejected `snapshot: run-config fingerprint differs` before memory,
globals or host parts were restored. `restore-argument-diff.json` retains both
arrays and the single differing argument. No bypass, retry, stale endpoint
contact or second original occurred. The initial ping was unanswered when the
child exited; that process scope is closed permanently.

The snapshot and module were SHA-verified by reference as
`90339e10fd435f2a4f73f16a7deee267d281a2599982c69273d1841a8d87f4ad` and
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The retained module's 153 compiler inputs matched. The 392 final pins include
runtime/MIDI dependencies, compiler facts and task-local helpers; both actual
runtime load logs were checked against those pins. Absolute Node v24.18.1
SHA `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and zstd round trips were asserted in launcher, strict fixture, controller and
guest paths before their work. Source changes are retained as binary patches,
with the Git identity in `identity.json`.

The fresh harmless fixture completed key38 down/up, mouse down/up and opposite
relative looks, read-only snapshot inspection and queued normal snapshot save.
The save reported done at batch7 before ordinary quit; the fixture child exited0
with both EOFs. Logs show key and mouse consumption/DispatchMessage delivery and
both relative-look submissions; these do not establish original UT look behavior.
A separate synthetic fixture passed complete512MiB and 4x4411 globals checks,
including rejection cases. These fixture results **do not** qualify the failed
original restore: none of its strict memory/global verification hooks ran, and
19 host-part equality was not reached.

There were zero original advances, movement decisions, live pawn reads or
captures. No health/position change, support, safe ramp ascent, encounter or new
checkpoint is claimed. The previously rooted pawn and S1432 fields remain those
in [the root proof](ut348-rooted-local-viewport-20261206.md); actual walking
support is still UNKNOWN. The ramp toe/striped-side distinction remains as
recorded in `unreal-family-demos.md`. No broad discovery or Floor-as-pointer read
was performed.

`audit.json` verifies immutable request/reply records and max5 TOTAL steps,
actual runtime load pins, both native cleanup receipts and absence of all six
owned launcher/controller/guest PIDs. Original child exited1 with both EOFs;
it did not achieve ordinary quit. Weighted slots released; sampled free disk
minimum was3,713,179,648 bytes. No maintained fix, full build, WARP, full dump,
module/media copy, benchmark box or deployment occurred. Box ID/state/expiry/
stop receipt are null. A future separately authorized task must preserve the
entire exact restore argument array unchanged before any original attempt.
