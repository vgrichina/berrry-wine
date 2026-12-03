# Control-session elapsed ACK deadline precedence — 2026-12-03

The two delayed-timer findings in published review `f9ba5a41474117dfbb7e67e5ad638d278623ec7b`
are fixed in `test/control-session.js`. This is the host control client used by
Wine Assembly emulator compatibility routes. The evidence here is authored fake
streams and a monotonic fake clock; it does not show that an earlier actual game
route encountered these synthetic orderings.

## Behavior

One shared `enforceElapsedDeadline` check selects the earliest pending original
start time, using the captured session allowance. It runs before accepting a
reply, before send admission, after caller-controlled payload construction and
JSON serialization (including their exceptions), in deadline callbacks, and
before child/stdin errors, close, write-callback failures or synchronous write
throws can remove pending requests or clear their timers. A newer matching
success or rejection cannot bypass an older elapsed deadline.

Expiry latches one error naming the original request ID, serialized command and
allowance, with completion UNKNOWN. Every pending request and future send/step
refuses with that same error. A transport/serialization failure encountered at
expiry is retained as `cause`; the first secondary cause is retained if later
failures also arrive. Failures before the deadline keep their existing errors
and terminal behavior. Omitted `ackTimeoutMs` keeps the unbounded contract.

The original start still follows serialization of that request, immediately
before waiter/timer installation. Serializing another command does not move an
older request's start. Progress, partial replies, backpressure and write
completion do not restart an allowance. Only the existing Node maximum-timeout
chunking rearms a timer against its original start.

No automatic retry, cancellation, kill or quit command is introduced. If quit
admission itself discovers elapsed UNKNOWN, it also avoids ending stdin. Actual
`close` and the `exited` promise remain independent of command completion:
expiry does not invent an exit, and a real exit code 0 cannot establish an ACK.

Timers cannot preempt synchronous JavaScript. These checks enforce precedence
when execution reaches a boundary; they cannot interrupt serialization or a
synchronous write already running, undo bytes already written, or force process
close. A write that consumes the remaining allowance and then throws is
classified UNKNOWN when its catch boundary is reached.

## Reproduction and validation

The maintained focused command runs only fake streams/clock tests:

```sh
node test/test-control-session.js --fake-clock-only
```

Eighteen authored cases cover newer success/rejection replies while an older
request is exactly due; direct new admission; serialization crossing the older
deadline with and without a throw; overdue stdin error, child error, close,
write-callback error and synchronous write throw; quit admission; unchanged
original allowance; all five corresponding before-deadline failure controls;
and a later timer callback that must still identify the oldest request. They
check shared error identity, original ID/command/allowance, secondary cause,
timer cleanup, refusal of future work and terminal quit, and real-close
independence. Backpressure returns false and delayed write callbacks are
explicitly authored. Timers dispatch only after the boundary under test, where
needed to expose an extra pre-fix write or an incorrectly accepted reply.

Against the unchanged production client, **12 of 18 fail**; all six positive
controls pass. After the shared fix, **18 of 18 pass**, together with all existing
fake-clock deadline controls (validation before spawn, framing, remote errors,
cyclic serialization, progress/partial replies, total timeout, terminal refusal,
omitted-option compatibility and maximum timer chunking). The ordinary full
`tools/build.sh` passes under the continuous `/tmp/wine-build.lock` source lease.
The existing real-child integration section remains in the suite, but was not
executed in this fake-only task. No emulator/game/browser, endpoint, snapshot,
replay, capsule, timing run, download, worker or remote box was used.

## Evidence and scope

Evidence is in `scratch/runs/20261203-control-session-elapsed-deadline-precedence-fix/`:
before/after regression logs, focused maintained log, full ordinary build log,
input identities before/read/after, exact Git identity and relevant binary diff,
and the owned new-note patch. Initial exploratory reads preceded input pinning;
this is recorded in `inputs-before.json`. After pinning, input rereads verify
unchanged hashes; the two intended source/test changes are recorded separately.
Git and the retained patches provide source recovery, without source archives.

Ownership is limited to the two client/test files, this note, and the ignored
run folder. Other agents' WIP is preserved. The normal source lock follows the
inventory helper release; a first queued non-TTY read exited on EOF without
edits, then a PTY holder acquired the ordinary lock for changes, tests, build
and publication. A board watcher is joined at completion. Heroes III retains
the next gameplay slot. Evidence artifact byte sizes, SHA-256 and real-path
containment are verified before `result.json` is written last. Evidence is below
20 MB and free disk remains above 6 GB. Box ID/state/expiry/create/delete/stop
receipt are all null.
