# Dungeon Keeper: one grounded rim excavation, 2026-12-06

Run: `scratch/runs/dungeon-keeper-fixture-save-and-rim-dig-20261206T021738/`.
This is Windows98 emulator compatibility engineering on the original demo.
Guest input and selective binary inspection concern only the emulated game.
No guest memory, code, queue or objective was patched.

One ordinary balanced left designation excavated rim slab50,60 and the game
then claimed its floor. At1234 the live selected subtile151,181 identified
type5/owner0; eligibility and highlight were both1, all nine subtiles were
revealed, and the task queue was empty. After the sole press/release, at1240
the queue contained one kind1 task packed46487 (=181*256+151), all nine flags
changed0x30→0x34, and a yellow striped designation was visible. At1400 the
record became type10/owner5, the queue emptied, and all nine flags cleared.
At1431 it was type11/owner0, matching the neighboring claimed-floor type.
The reviewed final capture visibly shows the opening and floor. Direct imp
approach/work animation was not independently resolved between selected
captures. No Portal access, Portal claim or tutorial advancement is claimed.

## Fresh fixture and grounded route

The preceding task's UNKNOWN fixture remains closed. Its error was queuing
snapshot-save at frozen35 and quitting without loop-top credit. This fresh
harmless fixture queued the save at35, supplied one credit, received
snapshot-status done:true/batch36, verified the file, then quit normally.
Numeric37/38/39, balanced left/right buttons, relative movement, PNG, eval,
read-only action:snapshot, save/status and quit all qualified. Input dequeue
and dispatch checks passed; this fixture was one instance, not a game restore.

ONE original restored the exact S1135 checkpoint-resume-args.json from the
preplanned-east-portal-dig run. Full512MiB and all4411 saved globals in each
of three instances matched at wasm and host boundaries; wrapper depth0 and
the normal session's19 host-part checks passed. Fresh room40,65 and39,65
picks matched the integer height-layer family. A short Up probe changed the
origin2161→2182 after settling. A fresh projected room-center candidate
actually selected39,65 at another height layer; its filename is not a claim
that it selected40,65. A measured25-held-batch Up pan reached origin2989.

The rim point was computed from those current coefficients, not copied from
an older cursor. At1225 the live picker selected50,60 with eligibility1 but
highlight0; a local pre-input assertion stopped without any left edge or
designation intent. This was an ACKed diagnostic read, not an uncertain
transport. Recentring using the current matching height5 family selected
151,181 at1234 with both fields1. Exactly one designation then followed.

## Checkpoint, verification and recovery

One normal checkpoint completed at1401, after excavation and before the
later claim: `ordinary/designated-rim.wasnap`. Its misleadingly conservative
filename does not mean the save still contains a wall: selected saved bytes
verify type10/owner5. `checkpoint-resume-args.json` gives the exact recipe;
`checkpoint-verification.json` records its SHA, size,23 validated chunks,
512MiB memory extent, three arrays of4411 globals and19 host parts. No second
restore was used to verify it. `RECOVERY.txt` records source/media recovery.

Absolute Node24.18.1 executable SHA and native zstd round trip passed before
transport. Module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Matching facts and all153 compiler inputs,170 input pins and the same230
frozen runtime pins were checked;137 fixture and139 original actual loads
include MIDI. Fixture66 and original462 wire requests all ACKed; immutable
atomic publications had at most5 TOTAL steps each. The sole original advanced
296 batches, including160 observation batches to excavation and30 subsequent
settle batches. The task used fewer than12 gameplay decisions and15 minutes.

Both scopes quit ordinarily with exit0/bothEOF, no incoming signal, no leaks,
and both weighted slots released. Minimum sampled /home free space exceeded
3.65GB. Historical UNKNOWN scopes and external senders remain unchanged;
no retries, stale endpoint contact or second original occurred. No emulator
fix, WARP, full dumps, module/media copies, workers or boxes were used.
Box ID/state/expiry/stop receipt are null. The maintained change is this
standalone note; focused evidence/restore/input/checkpoint/cleanup audits
passed, so no code build was applicable.

Selected evidence: fixture/proof.json, fixture/save-status-0.json,
ordinary/strict-restore.json, projection-plans.jsonl, live-validation files,
ordinary/first-pre-read-no-click.json, ordinary/designation-before.json,
ordinary/designation-after.json, ordinary/observations.json,
ordinary/post-transition-settled.json and PNG, both native receipts,
checkpoint-verification.json, verification.json, cleanup.json and result.json.
