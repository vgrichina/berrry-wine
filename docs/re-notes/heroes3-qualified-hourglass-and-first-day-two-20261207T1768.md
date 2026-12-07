# Heroes III: hourglass preflight stops before original restore

**Day 2 and its 1,000 gold income are not achieved.** The native outbound
fixture fails before the original game launches. The protected Day 1 checkpoint
from 1752 remains unchanged: actual S5280, 23,568,063 bytes, SHA256
`ee725f728e60badc7ea322b58597093d2247be37e1f2281995628fd89d6540c1`.
Its day-two filename is misleading; its actual state is Day 1, 17,160 gold,
Highcastle owner0 with 14 Pikemen, and Orrin with 12 Pikemen/6 Archers.

Evidence: `scratch/runs/heroes3-qualified-hourglass-and-first-day-two-20261207T1768/`.
Per-app entry: `scratch/perf-suite/heroes3_demo/qualified-hourglass-and-first-day-two-20261207T1768.json`.

The immutable controller point allowlist contains **710,373**, the actual
hourglass identified by 1520. It excludes 750,555. Enter13 and Escape27 are
prepared before the fixture; the planned Enter requires a reviewed actual
heroes-can-still-move warning. Every planned release has an ordinary STEP.
The intended sole restore is 1752's checkpoint, not a historical campaign.
Ordinary read-only guest inspection and balanced guest input are Windows98
emulator compatibility engineering. No forced guest calls or memory writes occur.

The precise blocker is an over-strict native fixture timing assumption.
This worker changed its inherited 12-batch fixture settling to the original
controller's two-batch cadence, while keeping the fixture's 20,000-block
batches. Mousemove710,373 dispatches by S22. After mousedown710,373 and two
more batches, the actual input log shows **WM_NCHITTEST0x84 dequeued at S22**;
the guest dispatch sentinel at S24 still contains the preceding
`[65537,512,0,24445638]`. The assertion expects
`[65537,513,1,24445638]` and fails. This does not establish a lost button
event or an emulator defect. The full actual mouseup/Enter route is unqualified.
No replacement point, late allowlist edit or original launch follows.

That failed runtime scope closes via supervisor SIGTERM, child exit0,
wrapper/root exit1. **No normal QUIT, final all-UP or queue0 is claimed.**
Only two fixture edges and 24 fixture advances occur. There is no stale endpoint
contact or retry. ZERO originals, actual restores, End Turns, income, PNGs,
snapshot requests or saves. The separate SAVEONLY50MB reserve is not evaluated.
The retained original/finalizer/save adapters are prepared, unexecuted evidence.

Eight focused checks pass before the fixture: source/module/media pins,
published loader/refusal tests, main descriptor and explicit-empty-env/execArgv
Worker pins, finite initialized timers, author observer guard, matching actual
query shapes, actual observer reinstallation, and negative complete-JSON gate.
The last check uses the real registry/codec/armRunLoop, rejects corrupt run-loop
JSON despite unchanged empty digest, and serializes all19 parts before compare.
It is an offline gate control, **not an actual restored-game proof here**.
The prepared actual observer covers FULL512MiB including zeros, ALL11×4,415
globals, ALL19completeJSON/everyblob after ALL serializers before STEP, then
exact40; none of that original route executes in this task.

The runtime references published earning source
`9e079652ff4ca1e7194c1c96a41840e3ebf44591`, canonical module SHA256
`1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`,
snapshot twin SHA256
`eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250`,
Node24.22.1 and the unchanged24-file media manifest. Existing modules/media
are referenced without copies or downloads. Retired installer/CAB2001/2108
recovery remains untouched. Source identities and actual reads are audited;
entry Git, foreign binary diff and own new-file patches provide recovery.

Finite900 latest-Heroes-priority admission obtains weighted slots2/3, global3,
no preemption and a1.5GB floor. The original controller is bounded20minutes,
700advances/6choices/4PNGs, but never launches. All known processes are
nonrunning; root, keeper, independent finite watchdog, supervisors and board
helper close and join. Gzip EOF/CRC/fsync and media/input identity checks pass;
allocation closes in the published admission helper's finally block.
No maintained code changes or new locked build is claimed: only this unique
note is published, using explicit-own-path commit and immediate strictSSH
pull/push. CPU/FPS are null. No heavy capture, benchmark or box: box ID/state/
expiry/create/delete/stop receipt are all null. Foreign WIP, historical campaigns,
automatic-review rejected actions **and parts** remain preserved. No spawn,
foreign cleanup or further admission. Result metadata is written last;
ownership releases and this worker stops with the precise pregame blocker.
