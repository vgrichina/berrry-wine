# Caesar III: Market unlock, failed placement and fire losses

**The requested Market/food service and positive housing consequence were not achieved.** The single original continuation unlocked Markets through the first-fire tutorial, but both attempted purchases failed. Population fell from the inherited 14 to seven, then zero in a second fire. No new Market, stock, trader service, food delivery or housing evolution is credited. The untouched **0620 S6012** remains the recommended recovery point; this run's later snapshots retain failure evidence, not improved city progress.

Run: `scratch/runs/caesar3-market-service-and-housing-progress-20261207T0660/`. Original-game inspection and ordinary guest input were Windows 98 emulator compatibility engineering. No emulator defect was established and no production source changed.

The original started directly from `caesar3-fixed-runtime-water-service-and-save-20261207T0620/native-v3/original-best.wasnap`, 11173227 bytes, SHA-256 `5af0cbf65e3b2c5b96d8ed93acb004934640571790289309a5fd35ef2305e911`. Before the first step, read-only hooks proved equality of every byte of full 512 MiB memory, both instances' 4417 globals, and all 19 native canonical host-part digests at batch 6012. No replacement snapshot or metadata edits were used.

## What the city actually did

The inherited Large Tent information panel was dismissed. Industrial structures were initially unavailable. A 1500-batch wait did not advance the paused city; ordinary Space then resumed it. The reviewed third image shows **First fire**, May 500 BC, population seven. Dismissing that tutorial made **Market, 30 Dn** available in the industrial menu (image 04).

The first Market preview was red. A later southern preview was also red; an intermediate hover supplied no positive valid-placement proof. Two ordinary placement clicks, at `(350,535)` and later `(321,580)`, did not buy a Market. Both were construction failures. The treasury stayed 1975 in all eight reviewed images. Read-only saved-building inspection independently finds no new building record: the original two housing slots become type-99 fire ruins, while the inherited type-92 Well survives. The first saved state still has one type-11 house; the final saved state has none. These observations do not diagnose an input or rendering defect.

The final intended house inspection instead encountered **Fire in the city**, June 500 BC, population zero. It is not a house needs/occupancy panel. The eight-image review limit was exhausted, so no further placement, service or housing claim followed. Failure to establish fire protection before further simulation contributed to the lost city; this run does not isolate a simulator defect or a Market staffing rule.

The installed original `readme.txt`, Markets section, explains that sufficiently staffed Markets send traders past houses. Its Assignment 2 briefing introduces fertile-land farms and granaries. That is documentary route guidance, not proof that this Assignment 1 city had a food supply. The next separately authorized attempt should recover S6012, address fire protection and safe housing frontage at the unlock, and obtain a genuinely accepted Market footprint and actual trader/house response before spending the review budget on food progression. This task did not reach Assignment 2.

## Checkpoints and bounds

| File in `native-v4/` | Batch | Bytes | SHA-256 | Meaning |
|---|---:|---:|---|---|
| `original-first-milestone.wasnap` | 10053 | 10654053 | `8a659be181627d5c7b20aebd84bef4148f5eed34ca7c23bd8bdd508102463f94` | Market unlocked; one surviving house; no Market |
| `original-best.wasnap` | 11734 | 11208354 | `00a4e710d86d5e145543b7a94b829b8698d59514dbb34bdc04f550ac4a510544` | Final failure state; zero population; **not recommended** |

Both saves reached quiet state in one of the allowed 40 batches. The first save was refreshed and play continued; the final save was refreshed and followed by five actual steps, then normal control quit at 11739. The legacy filename `original-best` means the second chronological save here, not a better recovery state. Both containers pass the maintained 4096-byte sparse-page reader with full memory, two sets of globals and all 19 host parts. No earned checkpoint was restored again.

The original used 5727 advances, 14 balanced click/key choices plus three hovers (17 conservatively), eight reviewed PNGs and two saves. It remained inside 8000 advances, 20 choices and 50 minutes. Its detached controller survived foreground returns and held one weighted slot from a finite 900-second admission queue. No preemption occurred.

## Qualification and preserved preparation failures

Actual successful controller is `native-v4`. Before the original launched, decorated and 1000×750-presented-at-800×600 native fixtures passed the serialized query, independent authored-layout oracle, twelve-coordinate parameter family, right/left/Space edges at Dequeue and Dispatch, CRC-checked bounded PNGs, 8192-byte ACK bound, and save–refresh–continue–later-save–normal-quit sequence. A separate restored fixture proved full 512 MiB, one-instance 4417-global and all-19-part equality before stepping. Its one instance is the authored fixture's actual shape; the original's two instances were required separately. Six fixture containers were validated by the maintained reader **before original launch**, and all six fixture PNGs were personally reviewed.

Native reader checks ignored a partial temporary command file until fsync/rename/directory-fsync final publication, executed the resulting ping once and rejected duplicate final publication. No original command used an unqualified serialized query. Successful-stage source seals remained unchanged.

Earlier scopes are closed and preserved unchanged: v1 failed before PE loading because the owned TMPDIR did not exist; v2's restored-fixture checker incorrectly required two instances after actual one-instance equality passed; v3 replayed the full input family after restore and hit the authored fixture's finite 1000-batch exit. Each correction used a new fixture directory. No failed endpoint was contacted again, no original ran in v1–v3, and no automatic-review rejection was retried. The predecessor's withdrawn optional-container-gate claim remains unchanged; it supplies no pre-launch credit to this task.

## Runtime, closure and recovery

The exact fixed runtime reconstructs Git `8608516c04b0bc394c9ad661ff84eb1bd0bc41a3` plus retained 0600 source/new-file patches and the 0620 dependency patch in memory. Worker source transfers remain verified. The module is the retained `e16b50ee4e20e58d9c4d792d97ba0243bbd41f91aa4a7066925ca58266cff9e2`, with matching facts and 114 verified original media files. Current shared `test/run.js`, foreign WIP, LF20320 frozen producers, rejected actions and protected parts were not edited.

The original, both input fixtures and restored fixture quit normally. All successful and failed scopes finished both output EOFs, gzip finish and fsync, joined their supervised children and released their slots. Offline closure checked 228 recorded PIDs with none remaining other than the auditor while it ran; final closure also checks the auditor, publication children and board watcher. Minimum observed home free space was 9496702976 bytes. No Boat box, WARP, profile, heavy capture, benchmark, Wine, Python, workers or worktrees were used. CPU/FPS and box ID/state/expiry/create/delete/stop receipt are null.

Recovery recipes and the task-owned input patch are in run `RECOVERY.txt`, `native-v4/recipe.json`, source seals, receipts and offline audits. The unique per-app entry is `scratch/perf-suite/caesar3_demo/market-service-and-housing-progress-20261207T0660.json`. Only this note is committed. Result publication follows all artifact, cleanup and publication checks.
