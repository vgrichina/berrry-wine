# Captain Claw: lower-platform encounter consequence, 2026-12-03

Run `scratch/runs/20261203-claw-lower-platform-encounter-consequence/`
demonstrates **persistent visible disappearance of the lower-platform figure**
after the reviewed 2172 encounter. The single original-media route matched
the prior 2172 capture byte for byte. Released observations then showed the
figure airborne, falling below the platform, and absent in two later captures.
Claw remained standing; HP/lives/ammo/score stayed **75 / 2 / 10 / 24,900**.
The run explicitly quit at 2198 with complete normal shutdown receipts.

This is original Captain Claw gameplay compatibility work through the
Windows 98 emulator's ordinary emulated DirectInput, with canonical wasm and
original media referenced in place. It does not capture real user input.
No emulator repair, guest patch/write, forced call or extra attack was used.

## Personally inspected chronology

The inherited ordinary input prefix includes the already accepted earlier
route and its respawn; that earlier encounter was not reinvestigated. The
prior onward run's SIGTERM at 04:54:39 remains an interrupted harness result,
with sender UNKNOWN and no clean-quit claim. This separate authorized attempt
did not contact that closed endpoint or investigate the signal sender.

| Batch | Input and inspected capture | Observation |
| --- | --- | --- |
| 2172 | Exact inherited prefix; `reviewed2172.png` | Byte-identical to prior `sword2172.png`: Claw recoiling beside crate, figure low at left; HP75, lives2, ammo10, score24900. |
| 2178 | Released settle 6; `settle2178.png` | Figure airborne left of platform with yellow outline; bright orange burst beside Claw. HUD unchanged. |
| 2182 | Released settle 4; `reaction2182.png` | Figure farther down/left below platform edge; burst fading. Claw upright; HUD unchanged. |
| 2188 | Released settle 6; `fall2188.png` | Figure absent from platform and visible shaft. Claw remains upright; HUD unchanged. |
| 2198 | Released settle 10; `clear2198.png` | Figure still absent with the same stationary platform/camera view. Claw upright; HUD unchanged. Explicit quit requested immediately. |

The 2178/2182 reaction alone is not treated as defeat. Absence at 2188 and
again ten batches later at 2198 establishes **persistent visible removal**
from this view after the observed fall. Internal object deletion, numerical
enemy health/damage, a death flag, the precise cause of the burst/fall and the
figure's exact class remain UNKNOWN. The unchanged score does not establish
enemy damage. No claim is made for safe traversal beyond the encounter,
checkpoint activation, an exit or level completion. No new player damage,
death or life loss is visible during this continuation.

Only **26 of 200** permitted additional batches were used, with **zero of
eight** permitted deliberate input segments after 2172. All keys remained
released throughout these observations. No additional movement, sword or
pistol input was necessary. No concrete emulator defect was demonstrated.

## Build, identity and closure

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed,
with complete `build.log` and native receipt retained. Maintained
`test/test-control-session.js` and
`test/test-cli-tick-ms-input.js --source-only` passed under a weighted slot.
The latter executes actual CLI input-hook bodies with controlled queues;
it is not a native guest qualification. This single original-game execution
additionally supplied the inspected encounter. The build lock was released
before gameplay.

Installed absolute `/home/user/.nvm/versions/node/v24.18.1/bin/node`
(libuv 1.52.1) launched `captain_claw_demo` with canonical
`build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Configuration and issued non-capture prefix exactly match the later reviewed
2172 run: cooperative threads, 640×480, 10,000-block batches, explicit
100-ms batch ticks, entropy 42, calendar 946684800000, repaint interval
1000000, frozen stdin control. `preflight.json` holds exact arguments;
`config-verification.json`, `intents.jsonl`, `decisions.jsonl`,
`commands.jsonl` and `stdout.log` preserve verification, decisions, requests
and raw ACKs. No step exceeds 2000.

All **64 requests** have matching raw ACKs. Scheduled and live key edges
balance (**49 pairs** across the complete inherited route). Explicit quit
ACK, stdin finish, both output EOFs and actual CLI PID **3193832** close
**0** are retained. Game and outer native scopes exit **0**, signal null,
with `leaked:false`; all recorded descendants are independently absent.
Weighted slot **1** was released and free at the postflight probe. The finite
queue was not yielded. Independent limits were action 1800 s, ACK 180 s,
quit 90 s, CLI 1900 s, emergency TERM 1850 s, game native 2000 s plus
30 s cleanup; the outer scope also bounded the 1800-s slot queue.

The four original-media reads and **27 actual CLI-mounted standard inputs**
match their before/after hashes. All **134** protected media/perf pins,
the module and sampled source pins remain unchanged. Source pins are
observations, not a source lease or proof of complete runtime-read coverage.
Exact Git identity, relevant binary diff and untracked source patches are
retained. Recovery uses Git plus those diffs and the existing identical
module at `scratch/runs/20261202-claw-compact-checkpoint-snapshot/current.wasm`;
no new module/media copy was made.

Minimum sampled free disk was **6,037,266,432 bytes**, above the 6 GB floor;
space between samples is not proved. Prelaunch forecast reserved 30 MB for
evidence plus 50 MB margin. Evidence is below 30 MB. Only this note is
published; ignored evidence includes final publication and cleanup receipts,
with `result.json` written last. Historical global evidence-check failures
are disclosed without claiming a repository-wide pass.

No second boot, alternate route/config, snapshot, WARP, performance timing,
browser, download, media/module copy, hittest, rejected-action retry, worker,
deployment or automatic-review rejection occurred. No Boat box was created;
box ID, state, expiry, creation/deletion and stop receipt are all null.
