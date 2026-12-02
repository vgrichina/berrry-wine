# Premature native cancellation, 2026-12-02

Bounded harness investigation for the interrupted AoE I, Caesar III and
Elasto gameplay tasks. Evidence:
`scratch/runs/20261202-native-early-cancellation/`.
No original game, media, WASM, benchmark box or worker was executed.

The upstream signal sender remains **UNKNOWN**. No maintained harness bug
was demonstrated, so no harness or emulator code was changed. The evidence
does establish that these were supervisor cancellation paths, not their
declared runtime deadlines. AoE's supervisor cancellation was an explicit
worker cleanup action after a separate controller failure; its initial
controller failure remains unexplained.

## Retained chronology

These are UTC event times from the original native receipts, read without
modification. All four used `pdeathsig`, recorded `leaked:false` and no poll
error. `historical-receipts.json` retains exact events and source hashes.

| Scope | Start | Supervisor receives TERM | Runtime deadline | Seconds remaining |
|---|---|---|---|---:|
| AoE I | 16:42:19.681 | 16:44:24.239 | 17:12:49.665 | 1705.426 |
| Caesar III first | 16:42:35.150 | 16:46:33.407 | 17:11:35.000 | 1501.593 |
| Caesar III fresh | 16:47:32.750 | 16:48:53.401 | 16:52:02.000 | 188.599 |
| Elasto | 16:44:25.184 | 16:46:58.003 | 17:00:25.000 | 806.997 |

The cleanup deadlines were respectively 17:13:09.665, 17:12:05.000,
16:52:22.000 and 17:00:55.000. No receipt has `terminated: deadline`.
The first, second and fourth commands ended by SIGTERM; Caesar's fresh
controller handled TERM and exited 0. That zero is not normal gameplay
completion or evidence against cancellation.

Retained Codex rollouts identify the actual invocation and polling pattern
(`invocation-extracts.json` records path, SHA-256, ordinal, call ID and selected
literal calls/results):

- AoE launcher session 54513 started via `exec_command` at 16:42:19.503,
  `yield_time_ms:1000`, redirected to `launcher.log`. Its imported supervisor
  owned detached `setpriv -> bash -> flock -> node` execution. Separate
  control-client session 14293 started at 16:42:45.694, also with a 1000-ms
  yield. Polling first returned **143 at 16:43:47.307**; no controller error
  text or sender accompanied it. The controller's retained HTTP timeout
  branch would write CLOSED and send TERM to the launcher, but this status
  alone does not prove that branch ran. At 16:44:24.039 the worker explicitly
  invoked code to record UNKNOWN, close the endpoint and send SIGTERM to
  `launcher.pid`. The native TERM event followed at 16:44:24.239. This proves
  the later requested shutdown, not the sender of the initial controller
  interruption. The disk guard retained no firing event.
- Caesar sessions 13935 and 25192 directly `exec`ed native-supervise from
  slot-holding shells. Start calls were 16:42:34.835 and 16:47:32.563, each
  yielding after 1000 ms. Both were polled repeatedly, including shortly
  before cancellation. First-session polling reported 143 at 16:46:38.544.
  The first controller file was later edited; the retained first-version
  reconstruction is labelled as such, not an immutable execution seal.
  Both versions spawn through `test/control-session.js`. Its pending-request
  teardown does not send TERM to the outer supervisor. The fresh controller
  logs TERM and propagates it to its child. No retained worker call supplies
  the missing upstream sender.
- Elasto session 47221 began its finite slot search at 16:44:13.916 and
  yielded after 1000 ms; the supervisor started once a slot became free.
  The shell `exec`ed native-supervise, which spawned `drive.cjs` and its
  child. The session was polled at 16:44:42.039 and returned still running
  at 16:44:47.112; terminal polling at 16:47:14.607 returned 143. The
  retained driver has a child-only disk guard; no guard log was retained.
  The native receipt proves TERM reached the supervisor, without naming
  who sent it.

Neither a short tool yield nor a later terminal status identifies a timeout
owner. Node's ordinary signal callback records the signal name, not sender
PID/UID or signal cause. No retained sender-aware signal record or upstream
cancellation receipt bridges that gap. The worker wrappers completed normally;
their retained stderr provides no cancellation discriminator. No common sender,
fixed session expiry, process-group cancellation or emulator cause is proved.

## Bounded synthetic discriminator

Reproduce the seven short cases with:

```sh
node scratch/runs/20261202-native-early-cancellation/synthetic.cjs
```

Use a new empty run directory/script copy for a subsequent investigation:
the supervisor refuses existing receipts. The retained script has a 25-second
own-PID watchdog, token-checked signals, finite native deadlines and disk-backed
private locks. It runs only tiny Node children, sequentially. Results and
actual direct-child close/EOF records are in `synthetic-results.json`.

| Controlled cause | Observed receipt/status |
|---|---|
| Ordinary child completion | exit 0, no termination reason |
| Native deadline expires | `terminated: deadline`, status 143 |
| Explicit caller TERM to shell-execed supervisor | `supervisor SIGTERM`, status 143, before deadline |
| TERM to child only | no supervisor termination reason, status 143 |
| Caller TERM, child handles TERM and exits 0 | `supervisor SIGTERM`, status 0 |
| Invoking shell exits normally, supervisor remains alive | child completes normally; no TERM event |
| Supervisor killed with KILL | direct child becomes nonrunning via pdeathsig; no final receipt |

The historical receipts match the supervisor-TERM branch, including Caesar's
handled exit 0. Status 143 alone cannot distinguish the deadline, supervisor
TERM and child-only TERM cases. Normal parent exit does not reproduce TERM;
supervisor death produces a different signature. These are discriminators,
not evidence that any synthetic sender acted historically.

A separate actual `exec_command` invocation used the same shell `exec`,
flock and native-supervisor CLI pattern, with a private task lock. It yielded
after 1000 ms, then received no `write_stdin` poll until after completion.
Its tiny child exited 0 after its declared 145-second lifetime, before the
160-second native deadline; the receipt records no termination reason and
no leaks. Session 15641 was actually reaped with tool exit 0. This rules out
an unconditional short-yield/idle cancellation in that bounded invocation;
it does not recreate historical tool load or prove a session can never be
cancelled. The exact command and receipt are in `tool-idle/receipt.json` and
`tool-idle-invocation.json`.

`node test/test-native-supervise.js` also passed all five existing groups,
including deadline escalation, escaped descendants and PID/group reuse.
No oldFAIL/newPASS maintained-code defect was found, and no repair is warranted
on this evidence. Increasing deadlines, ignoring TERM or weakening cleanup
would not resolve the missing sender evidence.

This publication changes documentation only; no code commit or full build
was needed. All synthetic children and the board watcher were nonrunning at
closure; direct child processes were waited. New evidence is below 20 MB and
the observed free disk stayed above 1.5 GB. Box ID/state/expiry/create/delete/
stop receipt are all null. No automatic-review-rejected action was attempted.

The remaining discriminator is an upstream cancellation record correlated to
the exact invocation/PID/start identity, or sender-aware signal evidence
collected during a separately authorized future scope. Historical endpoints
remain retired. No historical receipt or gameplay claim was rewritten.
