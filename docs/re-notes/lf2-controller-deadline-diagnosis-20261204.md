# LF2 observation controller deadline diagnosis, 2026-12-04

**No attack was delivered; deadline expiry does not explain the recorded early
child exit. Controller termination remains unknown.** This is original-game
guest Windows input/rendering compatibility engineering, not real-user input
capture. No game, emulator, browser, capture, replay, download, disassembly,
benchmark, Boat box or worker was launched for this diagnosis.

Read-only inputs are the canonical [LF2 note](little-fighter-2.md),
[failed observation note](lf2-complete-helper-single-attack-20261204.md), and
`scratch/runs/20261204-lf2-complete-helper-single-attack/`:
`run.cjs`, `attempt.json`, `native/receipt.json`,
`tool-process-observations.json`, `commands.ndjson`, `acks.ndjson`,
`stdout.log`, `stderr.log`, `retirement.json`, plus `admission.json` and
`consumed.ndjson` for source identities. No old rollout/session database or
unrelated process was inspected. New evidence is confined to
`scratch/runs/20261204-lf2-controller-deadline-diagnosis/`.

## What the times establish

| Observation or configured bound | UTC | Meaning |
| --- | --- | --- |
| Controller attempt timestamp | 04:59:07.006 | Absolute deadline origin |
| Native child started | 04:59:07.044 | Receipt's native scope start |
| Native child exit event | 04:59:38.165 | Exit 0, signal null |
| Native receipt finished | 04:59:38.169 | 31.125 s after native start |
| Attack request files written | 04:59:58.245 | 20.076 s after receipt completion |
| Controller quit check eligible | 05:00:04.006 | Start +57 s, conditional on no pending command/failure |
| Supervisor deadline | 05:00:31.006 | Start +84 s |
| Supervisor cleanup deadline | 05:00:37.006 | Start +90 s |

The receipt has `terminated:null`, only one `exit` event, no disk trigger or
monitor failure, and `leaked:false` for tracked identities. This is evidence
against a recorded supervisor deadline/disk termination. It does not establish
why the guest host exited. The requests arrived 51.239 s after attempt start,
before the 57 s controller check would become eligible, but after the endpoint
had gone. Waiting too long for this particular child is concrete; exhausting a
configured deadline is not. Receipt finish is slightly later than the exit
event; neither is the unobserved wrapper/controller close time.

The command and ACK streams contain exactly: before PNG at 1131, step 8 to
1139, opening PNG at 1139. All three ACKs are successful and frozen. There are
zero key commands and zero S edges. The intended attack request files are
undelivered inputs. No attack, damage, collision or KO conclusion follows.

## Active time, frozen time, and inspection

The reviewed `test/run.js` bytes match both its prelaunch pin and actual
consumed SHA-256
`b9c7833c45ee732c15ef938a42795d8504fdf591abf33bf2b4642463d3748f58`.
At lines 8079 and 8125–8134, `deadlineMs` starts at current time +60 s;
`waitForControlBatch()` adds each frozen parked interval to that deadline.
The check at line 8911 runs between batches. Thus `--max-seconds=60` bounds
non-parked wall time in this loop, not total elapsed launch time or CPU time;
it is not a timer that wakes the parked runner. Compilation/restore and other
setup must not be assumed to share the same origin as that local deadline.
Guest batch-clock time is another quantity entirely.

The controller's 200 ms poll uses `Date.now()/1000-start>=57`; it never
subtracts human inspection time. Native 84/90 s timers likewise keep running
while the game is frozen. Its 12 s pending-command timeout is elapsed wall
time too; with no pending command, it does not limit inspection waiting.

The prior note reports personal inspection of the full before/opening images,
followed by writing requests using stale progress. `run.cjs` waits for numbered
files and contains no visual readiness decision. The request files therefore
act as an external human decision gate. ACK lines lack timestamps, so the exact
inspection duration and the ordering of tool termination versus image viewing
cannot be reconstructed from these inputs. Frozen mode preserves the scene
while waiting; it preserves neither the outer deadline budget nor process
availability. The 31 s exit cannot be attributed to the 60 s CLI guard from
these times; stdout also contains no `[max-seconds]` stop message.

## Process ownership and gating gaps

The tool owns `run.cjs` (reported session 71434). The controller owns a flock
slot-holder pipe and spawns native supervisor **748445**, named `child` in its
code. The supervisor spawns detached native runner **748461**, sharing inherited
stdio, wrapped with `setpriv --pdeathsig KILL`. Slot holder **748433** is a
separate process. The supervisor source matches its prelaunch pin
`3f4a541a83ea73ffe57e579464fe0f07d5c48fb27652362b348fb781703e85bc`;
there is no consumed-source record for the supervisor in the child preloader.

The controller's `child.on('exit')` records only the supervisor's exit in memory.
It does not set `closed` or persist the event. `closed` changes only in the
supervisor `close` callback. `send()` checks `!closed&&!failure&&!pending`,
without checking `exit`, stream state, or the actual runner's terminal receipt.
That leaves an exit-to-close admission gap and no direct actual-child exit
gate. A successful old PNG ACK proves a past operation, not a live endpoint.
The command log is appended before `stdin.write`; a future log entry alone
would not establish queued or consumed input. Here even that entry is absent.

The source checks key commands against `keydown:83`/`keyup:83`, permits a
single balanced pair, bounds holding to two stepped batches, total work to
18 batches, and opening work to eight. These are useful input bounds, but
the visual decision and overall sequence are not precomputed in the controller.
Its 57 s guard precedes request handling and asserts if S is down; it is not a
guaranteed release sequence. This is a future design hazard, not a cause of
this run's failure: S was never forwarded.

Tool result **143** is compatible with the conventional 128+SIGTERM status,
but it is not a signal receipt. No sender, exact tool termination time, or
causal direction is established. The child's exit 0 does not prove a normal
guest quit or completion of main cleanup. The CLI's stdin EOF handler is a
no-op; EOF is not an explicit quit command. Pipe/parent loss or Node event-loop
quiescence is not proved here and must not be promoted into the explanation.
There is no `close.json`; supervisor exit status, both EOFs and stdin finish
remain **UNKNOWN**. Later PID absence/slot release proves retirement observations,
not those missing events. No endpoints were contacted during this diagnosis.

## Exact prerequisites for a separately authorized next attempt

No replacement executable controller is supplied: the failure's termination
cause is not concrete enough to claim a repair. No inert child controls were
needed to establish the arithmetic or source findings. Production, media and
all prior artifacts remain read only; no maintained tests or source edits.

Before a future launch, require all of the following in its run-local controller:

1. Retain `--max-seconds<=60`, start+84 supervisor and start+90 cleanup. Keep
   finite slot acquisition, disk minimum 6 GB and a bounded total of 18 batches.
   Distinguish active-loop time from elapsed launch time in its receipts;
   never extend an outer deadline to accommodate human review.
2. Precompute a single finite plan: before capture; released opening step 8;
   opening capture; visual decision; only on readiness, ordinary `keydown:83`,
   step 2, `keyup:83`, step 2, released capture, step 2, final capture, quit.
   This releases 14 batches in total. Require matching successful ACKs and exact
   batch increments between commands. No repeat attack, alternative route or
   unconditional input. A frozen key ACK means queued; the subsequent step
   must complete before claiming delivery. A balanced release still needs
   stepped consumption while the child is alive.
3. Keep the explicit human visual gate: current full HUD/arena, identified
   upright player and opponent, facing/contact opportunity and nonempty bars.
   Record the decision against the new capture/ACK identity. For a concrete
   finite envelope, close this gate at start+25 s; require PNG/key/quit ACKs
   within 2 s and each post-gate two-batch step within 4 s. The eight post-gate
   operations then reserve 22 s including quit, ending by start+47 s, before
   the existing 57 s policy. Opening work may retain its 12 s command bound;
   it and both opening captures must finish early enough for that review.
   If review/readiness is unavailable at the cutoff, skip the attack and quit;
   never widen deadlines. A missed intermediate bound retires the attempt,
   with any missing key consumption reported honestly. This envelope is a
   fail-closed planning requirement, not evidence that the game meets these
   latencies or a guarantee against the unknown early termination. The old
   images and intended requests cannot authorize input in a new scene.
4. Persist lifecycle events as they occur, outside the final close-only path:
   controller/tool ownership identifiers and termination observations when
   available; supervisor spawn/error/exit/close; actual native terminal receipt;
   stdin error/finish; stdout/stderr end/close. Use the existing supervisor.
   Ensure the command owner survives the intended inspection interval under
   its tool invocation contract. A new complete close receipt is a completion
   requirement, not something inferred from child exit 0.
5. Latch endpoint retirement immediately on observed wrapper exit/error,
   pipe failure, or actual-child terminal receipt, before any file dequeue,
   input-state mutation or write. Recheck at dispatch. Refuse all new commands
   after retirement; log the refusal and never reuse that endpoint. If a scope
   fails while S is held, retire it honestly and report missing release; do not
   send a cleanup key to a dead endpoint. Before S down, reserve the release
   and stepping budget; the time guard must not preempt a live planned release.

These prerequisites address demonstrated admission/evidence gaps without
claiming to cure the unknown 143 termination. They do not authorize a new run.
This task's static assertions verify command counts, batch delta, source pins,
deadline arithmetic and unchanged inputs. Recovery uses the recorded Git HEAD,
`reviewed-source-working-tree.patch` for the relevant foreign dirty source,
and `owned-note.patch` for this new note. No source tree or media was copied.
Only this note is published. Box ID/state/expiry/create/stop receipt are **null**;
owned runtime children, fixtures and timers are zero. The board watcher is
retired before final publication of `result.json`. Release ownership and stop.
