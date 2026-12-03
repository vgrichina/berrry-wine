# Captain Claw: blue enemy removal and onward movement, 2026-12-03

Run `scratch/runs/20261203-claw-blue-enemy-removal-onward/` establishes
**persistent visible enemy disappearance followed by a short onward route**
in one fresh original-media Captain Claw boot. This tests ordinary gameplay
through the Windows 98 WebAssembly emulator's emulated DirectInput APIs.
No emulator repair, guest-state write, forced call or patched game was used.

## Personally inspected sequence

The exact original approach from
`20261203-claw-next-blue-enemy-encounter` was followed, including its two
balanced Ctrl presses at 2075–2077 and 2080–2082. Current `sword2082.png`
matches the prior sword reaction: the blue enemy is airborne and tilted
backward to Claw's right, with a bright impact burst. HP **65**, lives **2**,
ammunition **10**, score **24,900**. This frame alone remains knockback,
not defeat.

All controls are released at 2082. The following inspected settling chunks
advance **4, 4, 6, 10** batches without another attack:

| Batch | Capture | Observation |
| --- | --- | --- |
| 2086 | `settle2086.png` | Enemy still airborne to the right; Claw upright. A blue health bottle is visible; HUD HP now 90. |
| 2090 | `settle2090.png` | Enemy falling below the platform edge, farther down/right; Claw remains on the platform. |
| 2096 | `settle2096.png` | Enemy absent; bottle and sparkling drops visible near the crates. |
| 2106 | `clear2106.png` | Enemy still absent with unchanged camera/platform view; Claw upright. |

Right+Space for **8** batches, followed by balanced releases, reaches 2114.
`onward2114.png` shows Claw jumping over the crate stack and the camera
scrolling right/up. Eight more batches with no keys held reach **2122**:
`onward2122.png` shows Claw standing on the platform on the right side of the
stack, near the right barrel and the next descending step. The enemy remains
absent. HP **90**, lives **2**, ammunition **10**, score **24,900** throughout
this onward segment. No further sword press was necessary.

The evidence supports persistent **visible removal** across the stationary
2096/2106 observations and subsequent onward movement. It does not expose
enemy numerical health, internal object destruction, or a death flag. The
HP increase 65→90 occurs by 2086; its exact cause is unproved. No player death
or life loss occurs during this 40-batch continuation. The earlier inherited
route includes its already documented respawn. Level completion and any
longer safe route remain UNKNOWN. No concrete emulator defect was established.

## Configuration, checks and closure

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed,
as did maintained `test/test-control-session.js` and
`test/test-cli-tick-ms-input.js --source-only`. The latter executes the actual
CLI input hook bodies with controlled queues; it is not native guest input
qualification. This run's balanced live DirectInput requests additionally
produced the inspected original-game movement. Build-native exit 0/noLeaks
is retained; its console output was emitted to the worker tool transcript,
not a separate complete build log. The build lock was released before gameplay.

Qualified installed absolute Node **24.18.1**, libuv **1.52.1**, launched the
registered `captain_claw_demo` with canonical `build/wine-assembly.wasm`,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The configuration is cooperative threads, 640×480, 10,000-block batches,
100-ms ticks, entropy 42, calendar 946684800000, repaint interval 1000000,
frozen stdin control. `preflight.json` retains the exact scheduled approach;
`intents.jsonl` and `commands.jsonl` retain all live requests and raw ACKs.
The initial steps are 2000 and 30; no step exceeds 2000. Original media,
canonical module and actual CLI standard data are referenced in place.
No media/module copy, snapshot load/save, stale-module override or WARP was
used. Historical snapshot compatibility was not investigated or relaxed.

All **41** requests received matching ACKs. Scheduled and live key edges
balance. Explicit quit ACK, stdin finish, both output EOFs and actual CLI PID
**3118593** close **0** are retained. The game and outer native scopes exit
0 with `leaked:false`; recorded descendants are absent and weighted slot
**1** is released. Independent bounds are action 1800 s, ACK 180 s, quit
90 s, forced TERM 1850 s, CLI 1900 s, native 2000 s plus 30 s cleanup;
the outer supervisor also bounds the finite 1800-s slot queue. No queue
place was yielded. Only **40** of the allowed 200 additional batches were used.

Four actual original-media reads and **27** actual CLI-mounted standard
inputs match preflight/postflight hashes. All **134** protected media/perf
pins, the module, and sampled source pins remain unchanged. Source hashes
are observations, not a source lease or proof of complete runtime-read coverage.
Exact Git identity and relevant tracked binary/untracked source diffs are
retained. Recovery uses Git plus those diffs and the existing retained identical
module referenced by the predecessor note; no new module archive was made.

Minimum sampled free space across build/game/outer native scopes was
**6,275,403,776 bytes**, above the 6 GB floor. Space between samples is not
proved. Evidence is below 30 MB. No browser, download, performance timing,
Boat box, deployment, worker or automatic-review rejection occurred. Box ID,
state, expiry, creation/deletion and stop receipt are all null. Only this note
is published; evidence and final publication/cleanup receipts remain in the
ignored run folder, with `result.json` written last. Historical global evidence
errors are disclosed without claiming a repository-wide pass.
