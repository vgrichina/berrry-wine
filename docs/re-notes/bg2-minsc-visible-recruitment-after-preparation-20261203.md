# BG2 Minsc continuation stopped by disk guard, 2026-12-03

One original-demo continuation reached Minsc's occupied cage and followed the
reviewed dialogue through MINSCA24 at batch19396. The independent disk monitor
then stopped the owned process group before the6GB floor. Release, recruitment
and Minsc movement remain **unobserved**. No dialogue mismatch was observed,
and no emulator code change was made. There was no retry or second boot.

Evidence: `scratch/runs/20261203-bg2-minsc-visible-recruitment-after-preparation/`.
This is compatibility engineering of ordinary Windows guest input inside the
WebAssembly emulator, not real-user input capture.

## Admission and required checks

The owner replaced the previous preparer's8GB gate with a forecast-reserved
6GB floor for this task. Initial free space was6230630400 bytes. The admission
requirement was6220000000:6GB floor,150MB build reserve,40MB evidence allowance,
and estimated incremental growth of20MB build,5MB focused tests and5MB other
run outputs. The immediate pre-build check also passed at6230564864 bytes.
No shell continuation bypassed a failed admission. No cleanup was attempted.

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed,
including its unchanged build budget. Native supervision reported exit0 and
no leaks. The build lock was released before tests and gameplay. Focused
control-session framing/ACK/deadline tests, snapshot-control/configuration and
session-preflight tests, and source-only production CLI input-hook checks
passed. The focused checks held one weighted slot and closed with no leaks.
Source-only input checks are not a separate native game input qualification.
The actual game command/ACKs and visible responses provide the guest-input
observations below.

Preflight matched645 installed original files,644 manifest entries and27
standard CLI-mounted inputs. Canonical module SHA256 remained
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
the maintained in-memory snapshot twin matched
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
The original14751 checkpoint was referenced in place at
`20261203-bg2-opening-beyond-11700-player-handoff/control-checkpoint.wasnap`,
SHA256 `4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`.
Ordinary restore passed module/configuration/schema/part-digest checks:
30720 pages, six instances and19 host parts. No override or alternate module,
clock, opening or snapshot was used.

The runtime was the exact absolute Node24.18.1 executable, libuv1.52.1,
800×600, default512MiB memory, batch100000, tick10, frozen snapshot-control
configuration. The game held one weighted emulator slot. It used the copied
owned helpers only; no prior controller/watcher was invoked. All output paths
were in the owned run. Before execution, a scratch-controller fence was
corrected to permit the exact prefix's final mousemove at18716: replay
completion now uses command count rather than the batch alone. The route
itself was unchanged; no failed runtime preceded this correction.

## Personally reviewed continuation

The preparer's `maintained-route.json` supplied the exact244 balanced
non-capture commands from14751 through18716. All244 match this run's actual
command ledger, including the final pointer move. No key/cage/Jaheira route
was reinvestigated. `scene18716.png` shows the expected three portraits,
Jaheira selected on the walkway, and the occupied right cage. Existing
XP3000 belongs to Jaheira and supplies no Minsc evidence.

Each dependent capture was personally inspected before the next action:

| Batch / capture | Observation and next ordinary action |
|---|---|
|18746 `hero-selected.png`|First portrait selected by click760,50; hero near380,125.|
|18896 `approach-one.png`|One ground approach526,258 moved the hero near498,240. Visible cage occupant remained around620,210; one talk click followed.|
|19046 `talk-entry.png`|MINSCA0: “AHHHH!! Minsc will be free!!”; selected response1 about his mighty warrior spirit, t0.|
|19096 `minsca1.png`|Selected visible response3, “I grow weary of your outbursts! If you continue I will leave you here!”, t6.|
|19146 `minsca8.png`|Expected reconsider/rage line; Continue t22.|
|19196 `minsca20.png`|Expected account of Dynaheir's death; Continue led to the mapped Imoen interjection, t40.|
|19246 `imoenj7.png`|Imoen: “Minsc, that is horrible! I am so sorry for you.” Continue t9.|
|19296 `minsca43.png`|Expected tears/righteous fury line; Continue t75.|
|19346 `minsca32.png`|Selected visible response3, “Your being here shows you are weak. I will leave you where you are.”, t56.|
|19396 `minsca24.png`|Minsc says the hero turns his back on those in need and offers Continue. This was the final acknowledged capture.|

These match the existing original MINSCA/IMOENJ route table in
[the static recruitment note](bg2-minsc-original-recruitment-dialogue-static-20261203.md).
Its resource analysis was reused, not repeated. The task stopped before t44,
well before release t46 (`Unlock/OpenDoor/StartDialogueNoSet`) and recruitment
t34 (`XP3000+JoinParty`). No changed cage geometry/free conversation, fourth
portrait, newly attributable award or Minsc displacement was observed.
No damage or death was visible in the reviewed captures.

## Disk stop, closure and limits

At2026-12-03T05:51:05.083Z the native monitor sampled6042157056 free bytes,
below its6050000000 stop threshold and still42157056 bytes above the owner's
floor. It signalled only the owned tracked process group. Native receipt:
`terminated: disk low space`, `signal: SIGTERM`, `leaked: false`.
The monitor sampled every100ms; this minimum is a sampled observation, not
proof of continuous free space between samples. Free space later recovered;
that did not authorize another game attempt.

The CLI child closed0 with both stdout/stderr EOF. **No quit ACK or stdin
finish was observed.** Normal quit is therefore unproven despite childcode0.
All four tracked PIDs were subsequently absent, and the held slot's free-lock
probe passed. The slot-wrapper close file was not produced because the group
was terminated; native receipt, PID absence and lock probe establish cleanup.

The next local request17 was written before its helper noticed the existing
`game-close.json`; it failed immediately with “scope closed; no endpoint
retries.” The controller sent none of that request's actions. It was never
retried, and the closed runtime was not contacted again.

There were325 commands and325 matching raw ACKs; all mouse/key releases are
balanced. Post18716 work was680/2000 batches, seven/24 dialogue selections,
and ten/32 deliberate interactions: hero selection, one/two approaches,
one/one talk and seven dialogue clicks. No Minsc selection/walk occurred.
Maxstep stayed220, below2000. Independent action/quit/CLI/native/cleanup
bounds were1380/1440/1500/1520/1540 seconds, with45s per-ACK limits;
the disk stop occurred earlier.

Postflight rechecks retain module/twin/checkpoint/media and actual-read
identity results. The historical Jaheira manifest still matches104/107
artifacts and resultSHA
`e5dc82844e4f87d3f9ee12e2beb4cd7d63db2244573fe7f655e899bd382e04ce`.
The previously overwritten `board-watch.log`, `watch-close.json` and
`watch-pids.json` pins remain unavailable. This worker did not overwrite
or recover them; all prior outputs were read only.

Only this note is committed with explicit paths and immediate strict-SSH
pull/push. Git identity, relevant source diffs/new-file patches, selected
captures, exact commands/ACKs and recovery references remain in ignored
evidence below40MB; result.json is written last. Foreign WIP, especially
host.js and the recorder worker's files, was not edited. Browser/audio and
later gameplay remain untested. No media/module/snapshot copy, new snapshot,
WARP, performance/timing run, Boat, download, guest write, forced call,
hittest, dismissal/combat branch, public deployment or worker spawning
occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
Owned watcher/processes and ownership are released at completion; this
single-task worker stops.
