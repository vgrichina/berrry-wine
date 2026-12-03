# Explicit ACK deadline terminal-state review — 2026-12-03

Two related P2 findings in the published `0ced49f11cb4aa20dfe09a6b83c3f7bae307e23d`
client: elapsed deadline enforcement depends on which callback runs first. The
matching-reply guard correctly handles a delayed timer, but admission and other
settlement paths do not apply that same elapsed-time rule.

This reviews the host client for Wine Assembly emulator compatibility routes;
there is no real user input capture. Only independently authored fake streams
and a fake monotonic clock were executed. No child was spawned, no endpoint was
contacted, and no existing closed route was retried or given more time.

## Finding 1: a delayed timer permits a new write after an older deadline

Locations: [test/control-session.js:53](../../test/control-session.js#L53)
through line 58, and [test/control-session.js:93](../../test/control-session.js#L93)
through line 99; actual write at line 127.

With `ackTimeoutMs: 100`, send a step at fake time 0 and a ping at time 20.
Advance to 110 without dispatching timers. Deliver the ping's matching reply:
line 56 checks only the ping, whose deadline is 120, so it resolves while the
step is overdue. A subsequent `send()` passes line 93 because `terminalError`
is still null and writes a third command at time 110. Dispatching the original
timer then rejects the step and third request with UNKNOWN, but cannot undo
that third write. This contradicts terminal refusal at the total elapsed
deadline and can admit additional guest work after the oldest allowance ends.

This uses normal request objects, unique IDs, matching replies and the supported
multiple-pending API; no stream contract violation is needed. A ready stdout
callback executing before a delayed timeout is the scheduling premise, the
same premise already supported for overdue matching replies. A caller promise
continuation can issue the third send. The witness invokes these callbacks
directly; it does not establish a particular Node/libuv version's live event
ordering or show that an existing route encountered this race. Once UNKNOWN
has actually latched, future sends are correctly refused.

Recommendation: before admitting another write or accepting any reply, check
the earliest pending total deadline against the monotonic clock and latch
UNKNOWN if it has passed. Check again after caller-controlled serialization,
which can consume synchronous time. Preserve the existing deadline start for
the new request; do not extend or restart any allowance.

## Finding 2: delayed failure/close can erase elapsed-expiry UNKNOWN

Locations: [test/control-session.js:63](../../test/control-session.js#L63)
through line 84, and [test/control-session.js:127](../../test/control-session.js#L127)
through line 134; timer cancellation at lines 101–103.

Send a step at time 0 with a 100 ms allowance. At time 110, with its timeout
callback still undispatched, deliver a stdin error, child error, close(0), or
write callback error. Each path rejects without calling `expired()`, clears
the deadline timer, and permanently loses the elapsed expiry's request ID,
command, allowance and completion UNKNOWN diagnosis. Observed errors were
`synthetic EPIPE`, `synthetic child error`, `run.js exited before replying to
ctl-1 (exit 0)`, and `synthetic write failure`. In the write-callback-only case
the session also has no terminal error until a subsequent stream error/close.

The close and stdin-error cases are ordinary transport events, conditional on
their handlers preceding a delayed timer. The write callback is exercised in
isolation to identify its local behavior; a real failing Node Writable normally
also emits an error, so this is not evidence that real stdin stays usable after
EPIPE. No case claims process close proves command completion. No case changes
an already-latched UNKNOWN into success: the narrower defect is failure to
classify an already elapsed deadline before a different settlement cancels it.

Recommendation: apply elapsed-deadline precedence before failure/close cleanup,
including synchronous write throws. Preserve the underlying error as secondary
diagnostic context and preserve `exited` as an independent actual-close promise.
Failures before the deadline should retain their current errors.

## Independent reproduction and review limits

Run from the repository root:

```sh
node scratch/runs/20261203-control-session-ack-terminal-code-review/witness.cjs
```

The witness evaluates the pinned production client in a VM with authored
EventEmitters, a write method returning false and retaining callbacks, and a
bounded fake timer queue. It imports no existing test fixture. It asserts the
two findings plus positive controls for overdue matching-reply rejection,
successful reply under backpressure, omitted-option compatibility, maximum
timer chunking, timer cleanup, and terminal quit versus actual close. All ten
cases pass. `witness-results.json` records exact requests and outcomes. No real
timers, guest code, builds, emulator/browser/game/module runs, WARP/replays,
performance measurements, workers or boxes were used. Existing successful tests
were read as coverage information, not used as review evidence.

Static review also covered configuration capture/validation before spawn;
serialization before waiter installation; synchronous serialization/write
failure; remote errors; late write callbacks; all-pending teardown; monotonic
elapsed arithmetic; and chunking against the original start. Ignoring write's
false return does not postpone the allowance: queued bytes are already covered.
There is no new drain/admission queue in this client. No bounded-buffer guarantee
is claimed. Timers cannot preempt synchronous JavaScript. No separate defect
was established in those paths within ordinary JSON command/reply contracts.
Arbitrary custom getters/toJSON/proxies and malformed peer schema violations
were not qualified as reachable production failures.

Evidence: `scratch/runs/20261203-control-session-ack-terminal-code-review/`.
Input identities are recorded before, during and after the pinned reread;
the initial exploratory read preceded pinning and is disclosed in
`inputs-before.json`. The reviewed source and test match their published
0ced49f11 blobs; relevant dirty diff is empty. Git supplies source recovery,
and the owned new note patch is retained. The final artifact manifest records
SHA-256, byte sizes and real-path containment; `result.json` is written last.
Evidence is under 10 MB and free disk remains above 6 GB. This task changes no
shared source or tests and publishes only this note. Box ID/state/expiry/create/
delete/stop receipt are all null. These findings do not establish guest failure,
authorize route retries, or relax completion UNKNOWN after expiry.
