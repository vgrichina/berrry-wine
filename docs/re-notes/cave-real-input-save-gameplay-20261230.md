# Cave Story: new save exported and First Cave reached

The fresh original reached healthy StartPoint, acknowledged an ordinary save,
exported the exact 1,540-byte Profile with provenance, and entered First Cave
at 3 HP. Its later movement request exceeded an existing spike-approach cap
and closed the caller. Polar Star, combat, ordinary Quit, both final retirement
censuses, actual client finish and normal whole closure remain unproved.

Tested source: 6c671f90747dd17fc22a490b7e9671afe8387056. The current P0
tail module was 80c8ef8a08d1bdffdf73a614c4d7778d4d8be790ed654cee52401a74efb06a17;
the retained release is P0-after-d3d-merge-20261230T1449. This report adds
no emulator source change, new FULL result, speed measurement or release claim.

## Checkpoint repair and actual save

The actual input projector returns a numeric pending count and a queue.
The checkpoint previously tested pending.length, so an actual empty queue
was refused before its VFS read. The run-local repair changes only that
predicate to:

    before.input?.pending === 0 &&
    Array.isArray(before.input.queue) &&
    before.input.queue.length === 0

Confirmation text/name, capture SHA, healthy stage, fresh-game provenance,
save bytes and once-only export checks remain intact. Candidate SHA-256:
21ac8d1706e35022ea606e4e2a77651ebdf8973a4029c93c3df82e959f2ee166.
On pinned Node 24.18.1, 26 offline cases exercised the actual projector,
browser factory/dispatcher, checkpoint, evaluated VFS reader and real export
callback. Their data were explicitly synthetic, with no earned-game credit.
The fresh worker authenticated these exact sources and reused their coverage;
its binder, composed authority controls and 74 caller syntax checks passed.

The original then exercised the repair with actual ctl-26 transport
metadata. ROOT and the operator personally viewed **Game saved.** at stage 13,
3 HP, weapon 0. Both coupled states had numeric pending: 0 and queue: [].

- Capture SHA: 55b6b04b13dcb69bdc60dee747c5ffd019a92645ef03be1cc20169d8c08add0b.
- Coupled JSON SHA: f8ef6c535e3e7864a23b400319e2157dc562215e0db9984866ab1f3cfff726e6.
- Newly earned Profile: **1,540 bytes**,
  SHA 9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c.

All four original files were returned before First Cave: the Profile,
fresh-earned-save.json, fresh-save-raw.json and fresh-save-verified.json.
ROOT independently compared the payload to the raw byte array and all three
SHA records, then retained a second byte-exact, fsynced copy under
P1-cave-real-input-root-20261230T1535/earned-save/.
No missing historical Profile was reconstructed.

## First Cave and the failed approach

ROOT viewed the retained 09-firstcave-entry.png: the player and 3 HP HUD
were visible in First Cave. Its coupled states were stage 12, 3 HP, weapon 0,
x592/y176; the frame counter advanced 23818→23822.
The operator later observed x407.6367/y256, still at 3 HP.

Actual ctl-45, phase LOWER_LAUNCH_APPROACH, requested:

    {"segments":[{"keys":["ArrowLeft"],"steps":14},{"keys":[],"steps":30}]}

The unchanged route-safety.cjs refused it with
"spike approach requires short movement bracket or reviewed held lower jump".
Within its guarded stage-12 approach, left movement is capped at 12 steps.
A longer held jump is permitted only from the already defined, reviewed,
dry lower-launch position and retains its 40-step bound. The 14-step request
did not meet this contract. The evidence establishes a caller-plan refusal;
it does not establish an emulator defect or justify widening the guard.

Whole handle 17854 ended **exit 1, signal null**, at
2026-12-30T16:04:57.628Z; owner 17866 joined 1 and watchdog 17867
joined 0, with actual waits and absence reported. No failed endpoint was
retried, no caller was hot-edited and no second original was started.

## Retention and closeout

The installed Node copy remained a regular, boot-bound, exact 123,656,816-byte
copy with SHA f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a.
Staging transferred about 7.4 MB while preserving all 767 manifest entries.
The stage and native fixture handles joined normally; native normal/refusal
and actual HTTP-client/awaited-finish controls passed. These were fixture
results, not original-game Quit or finish results.

Closed-scope, file-only custody returned all **158 selected/structured
original files, 15,818,877 bytes** before diagnosis. ROOT independently
verified the complete local manifest: **15,394 files, 160,861,822 bytes and
5,464 valid gzip streams**. Requested PNG names absent from the actual
inventory are recorded as missing; no missing frame is credited.
An actual OS audit found all 28 observed scoped PIDs absent, all seven locks
simultaneously free, all 767 pins unchanged and the temporary workspace absent.

Separately, the ops disk guard stopped the author at
2026-12-30T16:14:19.386Z, reporting 5,996,474,368 free bytes below the
unchanged 6 GB floor. This interrupted publication after the game had already
failed and its evidence had returned. The launcher retained gzip/EOF/fsync
receipts; its child was SIGTERM and its completion flag remains false.
ROOT did not relabel this as normal author completion.

The original lifecycle API refused the absent worker before sending the
archive request. ROOT issued a distinct metadata-only closeout authority,
permitting archive/status calls and no executable, input or runtime commands.
Box bx_2nvsm5af is **archived**. Its nonforced stop
stop_f47925be00928651 completed at 2026-12-30T16:19:26.953Z;
the original fixed expiry was 2026-12-30T17:06:17.517Z.

Evidence:

- Author run: scratch/runs/P1-cave-real-input-save-gameplay-20261230T1525/.
- ROOT lifecycle/review/recovery: scratch/runs/P1-cave-real-input-root-20261230T1535/.
- Exact offline repair and recovery recipe:
  scratch/runs/P1-cave-real-input-root-repair-20261230T1530/.

The next original can load this legitimately earned Profile through the
ordinary game/VFS path, clearly recording an imported earned checkpoint.
It must use the exact bytes and provenance, not old grants or reconstructed
saves. Prevalidate approach plans against the actual unchanged route guard
before publishing input, then continue toward Polar Star, original enemy
damage and normal Quit/retirement/finish. Reload itself is still unproved.

## Closed transport archive recovery

After closure, ROOT consolidated this run's `caller-v1/api-response-raw` and
`caller-v1/api-transport` spools. Their byte-exact contents are retained beside
the original paths as `<directory>.archived-20261230T1710.tar.gz`, with a
`.index.json.gz` listing every original file's size and SHA-256 and a
`.RECOVERY.txt` recipe. Every file was verified in the durable archive before
its unpacked copy was removed; selective recovery was then checked again.
To restore a spool when needed, run `tar -xzf ARCHIVE -C CALLER_DIRECTORY`.
Individual members can be read with `tar -xOf ARCHIVE MEMBER`, avoiding a full
unpack. Caller code, ordinary saves, captures, modules and game assets remain
unpacked and unchanged. This storage change does not revise the run outcome.

The six-archive verification and recovery records are in
`scratch/runs/P0-cave-own-spool-archive-20261230T1710/`. Fresh callers should
derive required scripts and immutable inputs, without copying historical
transport spools or archives into a new run.
