# Thief II current original-mission gameplay, 2026-12-02

Task `T-3446ed2f`; evidence `scratch/runs/20261202-thief2-current-gameplay/`.
This remains a nonpublic compatibility fixture. No media redistribution or
deployment is authorized by this task.

The registered `thief2_demo` media was already present. All 40 manifest entries
passed their declared sizes and were SHA-256 pinned; the original EXE matches
`5e5f831ba549081c35e592afaa540f336f76c828a996b4fcb74edef46beba942`.
No fetch, asset/configuration edit, guest patch, cheat, Wine reference run, or
historical save import was used. Missing December 1 recovery artifacts are not
regressions. The existing installer-generated `DARKINST.CFG` was preserved.

## Current gameplay

The maintained `test/run.js` reached New Game / Normal / The Unwelcome Guest /
starting gear / Play Mission. Full captures at each state were personally
inspected. At 100,000 blocks per batch, clicks were `310,240@400`,
`330,238@800`, `392,444@1400`, and `530,456@3400`. Batch 3700 was black
loading, so the historical second click was omitted. The textured original
first-person world and HUD were visible at 4100.

The final fresh ordinary run used explicit `--tick-ms-per-batch=200` and
`--entropy-seed=3446`, with cooperative guest threads and WAT software rendering
at 640×480. Its finite input schedule used S down/up at 4100/4200, Right at
4300/4330, and F at 4430/4455. Full named captures show forward displacement
at 4300, the rightward view at 4430, and crouch at 4555: the viewpoint lowers
against the same stone ledge and wall. The crouch persists in the final capture.
These establish native movement, turning and a normal action in the original
world, not mission completion, audio, mobile/browser performance or weapon firing.

The November 14 sky-star depth behavior was preserved. The reviewed opening
views have stars within the sky opening and no obvious stars over the walls.
This is visual evidence for this route, not a new depth-path regression suite.
No renderer change was made.

## Earlier scopes and limitations

The first current ordinary run used the CLI's now-default service clock,
which differs from the historical 200 ms batch clock. It showed movement,
turning and Water Arrow selection (ammo 10), but the held/released mouse captures
still showed 10. A shot or torch consequence was not established. An initial
`ctl.js key 4` meant numeric VK4, not character 4; subsequent explicit VK52
selected the arrow. All input pairs were balanced. Native child exit was 0,
with no leak, and an earned service-clock snapshot was retained at 4942.
The enclosing execution-tool session reported 143 after the normal child close;
its cause remains unknown.

The second, explicit batch-clock scope acknowledged the final step to 4430,
then the PNG client ended 143 without a capture. Its cause is unknown. The
native scope was immediately author-stopped by SIGINT to the supervisor;
the receipt records SIGTERM to the child and no leak. Endpoint 18622 was never
contacted again. The final ordinary investigation used a fresh, finite scheduled
CLI run, without a live controller endpoint, and ended normally at snapshot 4800.
The earlier endpoint 18620 also remained closed.

No precise emulator/controller defect was established. The renderer explicitly
supports the CLI's button convention; the missing shot is insufficient reason
to change it. This task made no emulator or controller repair.

## Build and reproducibility

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained
`node test/test-thief2-recovery.js` also passed all 41 recovered payload files.
The
tested base module SHA-256 is
`7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679`.
The starting Git commit is `2e690f580bf305c32b05e9b0d59055a8e5627050`;
binary source diffs, source identity manifests, the untracked runtime-file patch,
exact CLI command vectors, inputs and media hashes are retained. This is the
shared checkout plus recorded WIP, not a clean-tree provenance claim.

## Snapshot proof and perf preparation

The earned snapshot is `verify/S.wasnap`, saved at batch 4800 (88,152,416
bytes). Maintained `tools/snapshot-verify.js` passed A/C/R over 4800..4850:
memory hash `e76e788e:e1c52d1b`, crossing digest `e891409d:6853ea70`,
1,225,792 crossings, all 19 host-state parts and three instances matched.
The full A/C captures were personally reviewed and their PNG MD5 was
`1bd55d0b6972d369457a4c2515920e34`. Round-trip S2 preserved all 22 non-META
chunks byte-for-byte. The future input moves forward and turns left while
crouched; the exact input and verifier commands are retained.

A parsed the earlier CLI. During A, another worker published opt-in export
scan-range support in `test/run.js` and `tools/wasm-replay/record.js`; C/R
parsed that later CLI without enabling the option. Actual equivalence passed.
The phase-specific source pins and binary diffs preserve this distinction.
All 152 compiler input hashes still matched the retained module's compiler
facts at the checked boundary. Later shared-tree changes are not silently
attributed to that module.

The endpoint-free recorder loaded the exact earned snapshot, using maintained
heavy export synchronization and writer import synchronization. The intended
4800..4850 window is 10,000 virtual guest milliseconds. Only its starting
presentation boundary and full starting capture were obtained. The process
remained within the initial input interval and its WARP stayed at 83,886,080
bytes. The author stopped this recording scope; the native receipt records
SIGTERM followed by SIGKILL and no leaks. This was an incomplete collection
attempt, not a game crash, deadline expiry or demonstrated compatibility bug.
The maintained audit rejects the partial file as `truncated WARP payload`.

There is no complete END, end presentation boundary, all-instance denominator,
strict full-memory replay hash/count proof, or benchmark qualification. No
denominator is inferred from batches, PNGs or the starting counter. The suite
contains an explicit `game-preparation` recipe and refuses measurement. A
future collection must first establish supported synchronization bounds or
finish a conservative capture, then pass strict full replay and obtain both
actual presentation boundaries before entering the quiet benchmark queue.

No emulator/controller repair, CPU timing, wall FPS, benchmark box, workers or
public deployment was used. All owned runtime scopes are closed. Box ID,
state, expiry and stop receipt are null.
