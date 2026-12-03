# Diablo II fresh current route: town reached, field consequence unproved

Run: `scratch/runs/20261203-diablo2-current-town-to-field-consequence/`.
This is ordinary guest gameplay compatibility testing of the original demo
inside the Windows 98 WebAssembly emulator.

**The requested Blood Moor enemy consequence was not reached.** One fresh
original launch reached Rogue Encampment and passed the maintained ground-click
control check. The outer execution tool subsequently returned status143 while
a movement step was outstanding. Its termination sender/cause is **UNKNOWN**;
this does not demonstrate a game hang or a concrete emulator bug. No second
run, stale-session command, input variant or speculative fix followed.

## Tested identity and bounds

The exact ordinary `flock /tmp/wine-build.lock bash tools/build.sh` completed
with exit0; its lock was released before gameplay. Build provenance verified
152 compiler inputs. Current canonical `build/wine-assembly.wasm` was
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The actual CLI read agrees. `preflight.json` records the tested Git commit;
`source-pins.json`, `source.diff.gz` and `new-source.patch.gz` retain the shared
tree identities and relevant binary/new-file diffs. No source drift was found
at postflight; this is a sampled observation, not an immutable source lease.

All25 installed files matched `diablo2-fixtures-20261019.json` before and after.
The original EXE SHA-256 is
`d0aa0d30b55f8313e04026cca560ef0d178ee76b2ece6c3ccdc1fca4af46b3f1`.
No fetch was needed. The27 actual CLI-mounted standard inputs include
`fonts/System.fon` (13,456 bytes, SHA-256
`2f41afc0ea1d2ac4361fea4bfe4cd4eac5cb99627f1e7ee185ec9f5d1980f94b`).
Its actual CLI read was observed. All201 captured synchronous file reads
matched their files at postflight; this observer does not claim exhaustive
asynchronous/native dependency coverage.

Node24.18.1/libuv1.52.1 positively reported the Linux monotonic clock domain.
The CLI used registered `diablo2_demo`, canonical module, software rendering,
cooperative threads, frozen stdin control, 50,000 blocks/batch and the ordinary
default200ms guest tick. No historical module, restored snapshot or character
save was supplied. `game-start.json` retains the exact argument vector.

One native-supervised scope acquired ordinary weighted slot1 at
02:42:29.312UTC, weight1 (`bigMemory` false). Predeclared bounds were: queue3600s,
action2400s, each ACK90s, independent quit2400s, quit grace60s, CLI2520s,
native2580s and cleanup2600s. The native supervisor included the6GB disk guard;
its terminal receipt is unavailable. Initial forecast reserved25MB for this
workspace and275MB peer margin. Postflight free space was7,683,682,304 bytes;
continuous minimum cannot be claimed without that receipt. The queue/slot was
retained for the scope, with no build lock held during gameplay.

## Observed route

The scratch controller derives the ordinary event-first route from
`test/test-diablo2-demo-gameplay.js`, with `DIABLO2_FULL_ROUTE=1`, ordinary TEST
WM_CHAR name entry and an extended finite guard. After the maintained town
movement check, it accepts sequential ordinary input requests. Captures used
rolling filenames rather than a frame series.

- Personally reviewed `01-main-menu.png`: original Shareware v1.04 menu.
- Personally reviewed `04-character-named.png`: Barbarian and visible TEST.
  The Act I portal passed at batch874. Runtime import/DllMain logs satisfy the
  maintained Direct3D selection check.
- `06-rogue-encampment.png`, personally reviewed, shows original hero, NPC,
  wagon, grass, wall and both HUD orbs at batch3994.
- The equal44-batch idle/input check ended4084: movement changed250,595 pixels
  versus4,617 idle pixels. Reviewed `08-after-ground-click.png` shows camera
  and scenery displacement with intact HUD. This proves town control only.
- Ordinary balanced Tab input exposed the town automap after guest processing.
  Short southeast ground presses followed the inspected river/bridge approach.
  The last personally reviewed `navigation.png` is batch4532, still explicitly
  **Rogue Encampment**. No Blood Moor entry, targeted enemy, hit, damage, corpse
  or earned XP was observed.

The final request433 (`step180`) was submitted02:47:18.213UTC after the
acknowledged mouse down at batch4534. The outer tool session33862 returned143;
its exact signal receipt is unavailable. There were432 ACKs for433 requests.
Six mouse pairs and five physical key pairs had completed; four name characters
used the maintained WM_CHAR path. The final mouse down was outstanding at the
last ACK: its planned release was never submitted. Do not claim final balanced
inputs or a completed attack from this interrupted movement.

## Closure and limits

No explicit quit ACK, stdin EOF, actual child-close/both-output-EOF observation,
or native noLeaks receipt survived. Those are **UNKNOWN/unavailable**, even
though independent postflight found game PID2975295 absent, no task runtime
processes, watcher2972238 absent and slot1 immediately acquirable. No retired
endpoint was contacted after learning that the outer scope had failed.

The concrete execution blocker is unexplained external interruption before
the new field consequence and before complete shutdown receipts. A scene that
remained in town is not evidence of an exit collision or input bug. The prior
20261202 interruption likewise remains causeUNKNOWN; this run does not explain
it. No production source changes, direct guest-state/media/save edits, forced
calls, patched saves, synthetic progress, browser, WARP, performance measurement, downloads, Boat boxes,
workers or deployment occurred. Box ID/state/expiry/create/delete/stop receipt
are all null.

`checks.json` and `cleanup-validation.json` retain the assertions and limits;
the unique command/stdio logs, selected captures and identity recovery records
remain in the ignored run folder. Only this note is published. `result.json`
is sealed last after publication, with the actual partial outcome and missing
closure evidence explicit.
