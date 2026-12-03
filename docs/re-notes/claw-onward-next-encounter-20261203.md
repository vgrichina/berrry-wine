# Captain Claw: onward lower-platform encounter, 2026-12-03

Run `scratch/runs/20261203-claw-onward-next-encounter/` replayed the
reviewed original route **once**, reached a new lower platform and another
visible encounter, then stopped because the outer native supervisor received
**SIGTERM before its deadline**. The sender and reason are UNKNOWN. This is
an interrupted harness result, not a clean gameplay pass or an emulator defect.
The runtime was closed; no restart or stale-endpoint contact followed.

This is compatibility engineering of Captain Claw's ordinary emulated Windows
DirectInput gameplay, with original media and canonical wasm. No guest patch,
forced call, emulator modification or real user input capture was used.

## Personally inspected continuation

The inherited configuration and scheduled route exactly match
`20261203-claw-blue-enemy-removal-onward`. The current `reviewed2122.png` is
byte-identical to that run's `onward2122.png`: Claw stands beyond the crates,
left of the right barrel and descending step; HP **90**, lives **2**, ammo
**10**, score **24,900**. The inherited enemy's earlier fall/removal remains
the prior run's observation. Its internal deletion and the earlier HP gain's
cause remain unproved.

| Batch | Balanced input / observation | Inspected capture |
| --- | --- | --- |
| 2138 | Right+Space 8, both released, settle 8. Claw stands on the lower step beyond the barrel. A gap with vertical coins lies beside the tall right wall. | `onward2138.png` |
| 2150 | Right 4, released, settle 8. Claw descends through the gap toward a lower platform with crates and a gray armed figure at its left. | `descent2150.png` |
| 2158 | Released settle 8. Claw stands on that lower platform; the gray figure remains visible across one crate. | `landing2158.png` |
| 2168 | Left+Space 6, both released, settle 4. Claw is left-facing on the same floor near the figure. | `approach2168.png` |
| 2172 | Ctrl 2, released, settle 2. Claw recoils with an impact near his feet; HP is now **75**. The nearby figure remains visible in a lower pose. | `sword2172.png` |

HP stays 90 through 2168. Lives, ammunition and score remain **2 / 10 /
24,900** in every inspected continuation capture. The 2172 frame establishes
**player damage and visible recoil during this encounter**. It does not
establish sword damage to the figure, enemy knockback, disappearance, defeat,
score pickup, checkpoint activation or an exit. The figure's exact enemy
class and identity relative to earlier enemies are unproved. No player death
is visible in these captures. Onward progress to a new lower platform is
visible; safe traversal and level completion remain UNKNOWN.

Only **50** of the allowed 600 additional batches and **four** of eight
deliberate balanced input segments executed. A released six-batch observation
and capture were subsequently placed in the intent file, but the controller
had already been terminated: neither request was consumed or sent, no ACK was
received, and no `reaction2178.png` exists. They are not credited as gameplay.

## Checks and precise interruption

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed;
its complete log and native receipt are retained. The lock was released before
gameplay. Maintained `test/test-control-session.js` and
`test/test-cli-tick-ms-input.js --source-only` passed under a weighted slot.
The latter executes actual CLI input hook bodies with controlled queues; it
does not qualify a native guest. This original game's live DirectInput
requests additionally produced the inspected movement and encounter.

Installed absolute Node **24.18.1** / libuv **1.52.1** launched the registered
`captain_claw_demo` using `build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The unchanged config is cooperative threads, 640×480, 10,000-block batches,
100-ms batch ticks, entropy 42, calendar 946684800000, repaint interval
1000000 and frozen stdin control. `preflight.json` contains exact arguments;
`intents.jsonl`, `decisions.jsonl`, `commands.jsonl` and `stdout.log` retain
the route, inspected decisions, requests and raw ACKs. No step exceeds 2000.

All **60** issued requests have matching raw ACKs; scheduled and live key
edges balance. At **04:54:39 UTC**, the outer native supervisor recorded
`supervisor SIGTERM` and terminated its owned tree. The game native scope
records SIGTERM; the enclosing launch exits **1**. Neither its configured
native deadline nor its sampled disk guard fired. No concrete emulator defect
was established. Explicit quit ACK, stdin finish, both output EOFs and actual
CLI child-close status are **UNKNOWN**, with their receipts missing; there
is no normal-exit claim.

Native receipts record `leaked:false`. All recorded build/check/game
descendants and CLI PID **3167160** were independently absent afterward.
Weighted slot **1** has a release receipt and was free at the postflight
probe. The independent action/ACK/quit/CLI/native limits remain 1800 / 180 /
90 / 1900 / 2000 seconds, with a separate TERM timer at 1850 seconds and
native cleanup at 2030 seconds. The finite slot queue was not yielded.

Four actual original-media reads and **27** actual CLI-mounted standard
inputs match their before/after hashes. All **134** protected media/perf
pins, the module and sampled source pins match postflight. Source pins are
observations, not a source lease or proof of complete runtime-read coverage.
Exact Git identity and relevant binary/new-source diffs are retained. Recovery
uses Git plus those diffs and the existing retained identical module at
`scratch/runs/20261202-claw-compact-checkpoint-snapshot/current.wasm`; no new
module/media copy, snapshot or WARP was made.

Disk guard receipts stayed above the **6 GB** floor; their minimum is sampled,
not a continuous proof. Evidence is below **30 MB**. The repository-wide
evidence checker still reports historical foreign errors; no global pass is
claimed. Only this note is published. Evidence, publication and cleanup
receipts stay in the ignored run folder, with `result.json` written last.
No browser, download, performance timing, Boat box, deployment, worker or
automatic-review rejection occurred. Box ID, state, expiry, creation/deletion
and stop receipt are all null.
