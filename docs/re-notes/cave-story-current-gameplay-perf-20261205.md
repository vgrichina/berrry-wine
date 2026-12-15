# Cave Story current gameplay and recorder stop fix, 2026-12-05

Tasks `T-c2cdfca7` and `T-797f7d86`. Evidence:
`scratch/runs/cavestory-current-gameplay-perf-20261205T182441/`.
**Responding Start Point gameplay and exact snapshot restore pass. First Cave
entry and a qualified current-main performance window remain incomplete.
CPU_NULL.** The original canonical recipe and every historical capsule file
remain byte-exact, with their previous status preserved.

This is Windows 98 emulator compatibility/performance work. Ordinary guest
arrow/Z input controls the original Japanese game; it does not collect host
input. Registered app `cave_story` uses original executable SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
No media was fetched or copied, and no rejected historical scope was resumed.

The full locked build passed. Its retained base module is SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`;
the snapshot twin is
`2fa03638a32a877666560cfa724ade244d9e9de4fffa9a438c3798d51036d277`.
The tested source is Git `9da62a68f26c711b622a8022d786a56974a39fe4`, plus
`source.patch` and `runtime-new.patch`. Compiler facts, source/read/media pins,
the region mirror and exact input remain in the run. The old clean snapshot's
module hash differs, so it was inspected but never restored with this build.
The run-local read inventory is incomplete for the recording process: scanner
threads share its PID and their exit handlers can overwrite that inventory.
It is not a complete actual-read qualification. Source/media pins, patches,
module identities, commands and the fail-closed read gate remain retained.

## Actual gameplay and snapshot

Two finite original-game processes used normal 100,000-block cooperative
execution, explicit batch clock at 20 ms, seed 42, and an 800×600 viewport.
Each had 180-second global one-slot admission and a 600-second native deadline,
with a sampled 1.5 GB disk guard. Both exited 0 without tracked leaks. There
was no third Cave Story process.

I personally viewed `start.png`, `jump.png`, `return.png` and `A.png`.
The character begins on the central platform, jumps airborne to the right,
and moves into the lower water. The visible consequence is the air counter
at 97 while health remains 3. This room is **Start Point**, before the door
to First Cave. The older starting-room movement recipe does not contain that
door transition; this task does not repeat its First Cave label.

The fresh snapshot saves at batch 2700. The boot and restored runs agree at
3200 on memory `5fa5b352:2ba935fd`, 374,313 guest-caused crossings and their
digest, all 19 host parts, and the final PNG. Saving the restored snapshot
immediately at 2700 reproduces every non-META chunk exactly. `S.wasnap`,
`R.wasnap`, `A/C.json`, their part reports and `static-audit.json` retain this
evidence. The exact commands are `boot-command.json` and `record-command.json`;
the ordinary key schedule is `input.txt`.

## Concrete recorder defect and repair

Combining `--snapshot-verify-at=3200:...` with
`--replay-window=2700:3200` exposed a maintained CLI ordering bug. The
snapshot loop returned `stop`, and the CLI broke before calling the recorder's
batch-3200 `mark`. Shutdown then finalized a different, post-loop memory state.

The retained WARP is grammatically complete and its strict full-memory replay
matches its own hash `1780832090:587938837`. However, the task correctness
check exits 1 because that hash differs from the verified endpoint. Static
inspection proves 624 run calls, two instances, 500 batch marks from 2700
through **3199**, and only the original start boundary (guest ms 54,060;
main presentations 2,099; sibling 0). The requested original END clock and
presentation count were never observed. Duration and presentation delta stay
null; planned 10 seconds, marks or calls cannot supply them. The WARP remains
**EXCLUDED_INCOMPLETE** and must not be timed or promoted.

`test/run.js` now defers the snapshot stop until after the recorder's loop-top
mark and before desktop servicing or guest execution. The authored Sleep(0)
PE regression `test/test-cli-snapshot-replay-end.js` reproduces the missing
boundary before the fix. Afterward it observes both requested boundaries,
the exact final mark and strict full-memory equality with the verifier's
endpoint. It uses no retained game or scratch inputs. The existing terminal
boundary tests pass all 215 checks, snapshot input-transport tests pass, and
the full locked build passes after the change. Peer runner hunks are preserved
byte-for-byte; only the two stop-ordering hunks belong to this task.

The two-game-session limit was already consumed, so the repair has authored
regression coverage, not a repaired Cave Story recording. A run-local static
auditor also had a syntax-only preflight failure; its original script/log are
retained separately. No failed endpoint was contacted again.

## Recovery and remaining work

Recover the exact tested source with the recorded Git revision and patches,
then require the retained module/mirror, original media and source hashes.
`recover.cjs plan` prints a fresh-output restore/record command and the
required pins without launching a game. The existing incomplete WARP is
diagnostic evidence only. A future authorized recording needs the fixed
runner, an observed door transition into First Cave, both original boundary
observations and a strict endpoint check before quiet-box admission.

The supplemental preparation recipe is
`scratch/perf-suite/cave_story/current-gameplay-perf-20261205.json`.
It does not replace `recipe.json`. No CPU measurement was run on the shared
ops box or elsewhere. No benchmark box was created: box ID/state/expiry,
creation/deletion times and stop receipt are all null. No public deployment,
source-tree/media archive, worker launch or release promotion occurred.

2026-12-14 browser fps (M1 Chrome 158 headful, Threads, origin/main 9d8fe856b, 1-min load < 10; median/p10 over 2 s intervals of 30-60 s play, run scratch/runs/20261214T2040Z-fps-sweep): Cave Story median 49.5 fps, p10 49.0 (native 50, so full speed); guest 3.0 ms/present, rpcWait 6 ms/s, at Start Point. Ready for desktop.
