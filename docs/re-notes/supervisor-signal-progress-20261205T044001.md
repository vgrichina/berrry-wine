# TA0433 incoming SIGTERM investigation, 2026-12-05

Sender and cancellation reason remain **unknown**. No causal defect is proved,
so no production change, owned-child regression or build is justified. No game
was run, failed route retried, cancellation masked, custody changed or deadline
extended. Original guest controls and inspection serve Windows 98 emulator
compatibility.

Evidence: `scratch/runs/supervisor-signal-progress-20261205T044001/`.
Read `AGENTS.md`, `CLAUDE.md`, `docs/agent-workflow.md`, the ops evidence
workflow, the canonical Total Annihilation note, the 0359/0433 progress notes,
and the supervisor-receipts 0416 note and commit `c09136a7c`.

## Established sequence

The retained TA receipt records receiver PID 3753674, start token `27129816`,
parent 3743388, process group/session 3753674, boot ID
`9873bc0e-e995-4daa-a028-8adb73bf2add`. Its separate target root is PID
3753687, start token `27129822`, in the TA0433 `ordinary/native` scope.

At 04:35:37.104 UTC the receiver was observed during an incoming SIGTERM
callback; the event timestamp is 04:35:37.113. Prior termination reason is
null. The first termination cause is `incoming-signal`, followed by outgoing
SIGTERM at 04:35:37.122 to tracked descendants and root exit by SIGTERM at
04:35:37.130. Receipt completion is 04:35:37.202, wrapper status 143, with
`leaked:false`. This proves the supervisor's immediate cleanup trigger, not
the originating sender or its reason.

The runtime deadline was 05:04:19 UTC, 1721.887 seconds after delivery.
The disk guard sampled minimum 6377738240 bytes against the unchanged
6000000000-byte floor; its last sample was 6478790656 at 04:35:37.086.
Neither disk trigger nor monitor failure is recorded. Runtime deadline and
the supervisor disk guard therefore did not initiate this termination.

The TA session launch retained tool session 71294 with a 1000 ms initial
yield. This is a tool handle, not an OS sender PID or a timeout receipt.
The session shows image inspection at 04:35:26.758, then the next command
at 04:35:43.549, after signal delivery. No explicit cancellation/signal call
appears before delivery in that worker's retained tool calls. The later
04:36:03.708 empty `write_stdin` poll merely retrieved exit143. The outer
worker's retained close receipt identifies parent 3743388 as its Codex child,
which exited normally at 04:37:48.268. Parent identity does not identify a
sender. A bounded search of retained 04:26/04:33 worker tool calls from
04:35:20 through 04:35:45 found no kill/terminate/cancel/SIGTERM/pkill/killall
command. This search cannot exclude actors outside those retained calls.

## Exact missing evidence

1. Delivery siginfo (`si_pid`, `si_uid`, `si_code`), or a sender-side signal
   receipt joined to receiver boot/start identity and this run path. Node
   callbacks expose no siginfo; the new receipt explicitly stores null.
2. An outer execution-service cancellation/timeout/eviction receipt for tool
   session 71294 containing target OS identity, event time, actor and reason.
   No such receipt is retained here; no tool-lifetime defect is inferred.
3. TA's exact historical loaded supervisor byte hash. The current tracked
   supervisor equals `c09136a7c`, and the receipt has its new schema, but TA
   did not retain a loaded supervisor hash. These facts do not close that gap.

The prospective instrumentation successfully separates incoming delivery,
receiver identity, target scope and outgoing cleanup. It was never a sender
audit. Altering cancellation handling or deadlines on this evidence would
not repair an established cause.

## Preservation and closure

The read-only `audit.cjs` passes receipt chronology assertions, verifies the
retained exact module, qualified S25896 checkpoint and pinned Node executable
hash, and reconstructs all 115 host hashes from current bytes or the recorded
Git recovery commit. Historical preflight recorded Node v24.18.1 argv0 at
`/home/user/.nvm/versions/node/v24.18.1/bin/node`; no new guest is created.
An initial audit used the loaded commit for the separately recovered thread
manager and correctly refused its hash; using the preflight's explicit
`git show eb6108b0a071ee3df644ae0ba01dce9a0abc5239` recovery passed. This
was an offline audit preparation error, not a runtime retry.

Receipts, bounded session excerpts, search scope, input hashes and analysis
are retained without source-tree or media copies. Git plus the relevant
binary diff and owned new-note patch preserve source provenance. The source
diff for supervisor/process helpers is empty. No qualified/open pin is
removed or archived. Before-write guards preserve the 30 MB cap including
4.5 MB final reserve, the assigned unchanged 380 MB whole reservation and
6 GB free-disk floor. No emulator slots, native fixtures, workers or boxes
are used. Box ID/state/expiry/stop receipt are all null. Only this note is
committed and immediately published; evidence `result.json` is written last,
ownership released and this single task stops.
