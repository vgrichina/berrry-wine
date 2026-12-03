# Caesar III route terminal cleanup review — 2026-12-03

**No active Caesar caller defect from the opted-in ACK deadline was demonstrated.**
None of the five direct maintained Caesar stdio session constructions supplies
`ackTimeoutMs`. The recent ordinary routes use separate local ACK races and an
independent native supervisor. Their teardown does not call `session.quit()`
after a failed command. The shared `quit()` API nevertheless has an unbounded
child-close wait: enabling the option alone would not give a caller finite
teardown or preserve an already latched timeout as its return value.

This is a static review of Windows 98 emulator compatibility route control and
host process cleanup. No guest input, callbacks or original game behavior were
remapped; no real user input was captured. No emulator, browser, game, snapshot,
replay, timing, download, box or worker ran. H3 remains the next gameplay priority;
the existing stdole32 laptop request is unchanged. No authored control establishes
game progress or original-route success.

## Reviewed identity and scope

Committed dependency anchor: `c597d41a2e76c18f8a6edf51430a963e88f5fab7`.
Its `test/control-session.js` is byte-identical to the shared deadline fix
`af350a1764ab95dcd27a6c13ff2ce7fbdb449b2e`. Production dependencies were read
from immutable Git blobs, including `test/run.js`, which another worker owns.
Working source was not adopted. Initial exploratory reads preceded formal pins;
the evidence records that limitation and subsequent identity checks explicitly.
The main Caesar note was also initially read from the shared working tree;
its working and committed hashes are recorded separately. It remains owned by
another worker and was not edited.

Evidence: `scratch/runs/20261203-caesar3-route-terminal-cleanup-review/`.
`source-pins.json` identifies 24 committed inputs and seven retained historical
caller scripts by Git blob and/or SHA-256. `callsite-index.json` indexes the actual
session constructions and quit calls. `relevant.diff` records relevant working
differences from the reviewed anchor; Git supplies the source bodies. The old
run scripts were read in place and hashed, never relaunched or changed.

Context read: [main Caesar note](caesar3-demo.md),
[sampled-release failure](caesar3-sampled-release-diagnostic-20261202.md),
[ordinary cancellation observation](caesar3-ordinary-cancel-consumer-observation-20261202.md),
[sidebar route](caesar3-sidebar-cancel-house-panel-20261202.md), and
[latest pump note](caesar3-message-pump-sampler-order-static-20261203.md).
Their gameplay uncertainties and the closed step-720 failure remain unchanged.

## Shared-client boundary, without re-reviewing the deadline algorithm

At the anchor, `test/control-session.js:35–90,164–185` separates request
completion from process closure:

1. An opted-in elapsed deadline rejects pending requests with the latched
   `CONTROL_ACK_TIMEOUT`, naming completion UNKNOWN. Later `send`/`step` calls
   refuse; late replies cannot restore the session. Expiry itself neither
   cancels guest work nor kills the child.
2. `exited` resolves from the ChildProcess **close** event, after its stdio
   channels close. A command ACK, process exit event or deadline callback does
   not resolve it. The promise returns the close code; the signal is available
   separately on the child. Descendant absence is outside this promise.
3. If `quit()` starts with `terminalError` already set, it sends nothing and
   does not end stdin. It waits for `exited`, without its own timer or signal
   escalation. It can then return 0 despite the earlier UNKNOWN. The caller
   must retain the original failure independently.
4. If quit admission/send itself encounters the timeout, `quit()` records that
   reply error, still waits for close, and only then throws unless
   `ignoreReplyError` is true. That flag neither terminates the child nor bounds
   the wait. Successful quit ACK leads to stdin end and the same close wait.

The server confirms these distinctions: `test/run.js:8594` returns
`{quitting:true}` after setting `stopped` and waking the loop; it does not wait
for teardown. Its stdin EOF handler is deliberately empty (`8742–8744`).
The max-seconds check runs between batches (`8857–8861`), and TERM/INT request
orderly cleanup (`5809–5825`). None preempts a stuck synchronous batch or proves
all native descendants are gone.

## Actual callers and their cleanup owners

| Caller at the anchor | ACK failure / termination contract |
| --- | --- |
| `test/test-caesar3-current-native.cjs:42,106,475,550` | Four direct sessions, no `ackTimeoutMs`, no `s.quit()` call. Fixture finally blocks TERM the detached CLI group if live and await `s.exited`, then join release/watchdog children and retain EOF fields. |
| `test/test-caesar3-gameplay.js:83,157,164` | No `ackTimeoutMs`. Normal path awaits quit; catch awaits `quit({ignoreReplyError:true})` before rethrowing. CLI defaults to 90 seconds, with an environment override. No independent finite OS teardown exists in this file. This is a pre-existing standalone limitation, not an exercised opted-in regression. |
| Retained sampled-release `controller.cjs` | Local 30-second `Promise.race`, no shared option. Sequential command failure reaches catch: log error, set exit code 1, send CLI TERM if not closed, await actual close. No terminal `quit()` call. |
| Retained ordinary-cancel `controller.cjs` | Local 15-second race, no shared option; same failure catch. Predeclared 180-command cap and 330-second work budget require a full ACK allowance before admitting non-quit work. Long steps are partitioned before sending. |
| `tools/caesar3-current-native.js:410–557` | Maintained reviewed controller uses the published VB HTTP control helper, not the shared stdio client. Its finite-intent failure catch latches `PERMANENT-UNKNOWN.json`; parent runtime observes it and begins cleanup. |

The retained local races do **not** install the new client's terminal latch.
They must not be described as having its error-identity or late-reply guarantees.
In particular, the sampled controller's autoquit timer is cleared on close,
not in the error catch; a child still alive at its 220-second tick could encounter
that legacy callback. These are historical run-specific scripts, not a migrated
maintained opted-in route. No such callback was exercised in this task.

### Recent ordinary route: independent finite native scope

The sampled `locked.cjs` calls `tools/native-supervise.cjs` with runtime
**270 s**, cleanup **280 s**, grace **2 s**. The ordinary-cancel `locked.cjs`
uses **380 s / 390 s / 2 s**. These clocks begin immediately before supervisor
launch, after preparation; they are not total build/lock-wait bounds.
Each supervises `slot.cjs → flock → controller.cjs → CLI`.

`native-supervise.cjs:139–297` spawns a detached scope, records direct-child exit,
and polls process identities. Runtime expiry or a caught supervisor signal
starts TERM; KILL is scheduled at the earlier of grace expiry and cleanup
deadline. Direct-wrapper exit also causes a descendant sweep. Known matching
descendants receive TERM then KILL, with survivor checks bounded by the cleanup
deadline. Surviving identities cause a retained leak receipt and a thrown failure;
the timer firing itself is never reported as absence. Poller/timers are joined
or cleared. A final short exit-settlement allowance can follow the deadline.

The supervisor receipt reports wrapper **exit**, scope level, tracked identities,
signals and survivors; it does not itself certify the CLI's pipe EOFs. The
controller's separate close listener records CLI code, signal and stdout/stderr
end observations. Its error exit stays 1 even if the CLI handles TERM and closes
0. `exitStatus` propagates wrapper/signal/leak/disk failure. No successful ACK
overrides that failure.

At pidns levels, namespace teardown covers members even if they leave the
original process group. At fallback levels, scope discovery is sampled:
an unobserved short-lived ancestor and an escaped, reparented descendant can
escape discovery. `leaked:false` means no live matching **known** identities;
it is not a kernel fork/exit journal or universal proof of native absence.
The historical notes separately report their postflight PID checks. This task
does not repeat those observations or claim a new real-child qualification.

### Maintained reviewed route: inner waits and outer supervisor

`tools/vb5cce-reviewed-control.js:37–50,83–124` refuses later HTTP calls once
the permanent UNKNOWN file exists. `tools/caesar3-current-native.js:543–556`
publishes that latch after handling its release helper. `execute_native`
(`310–372`) checks the latch every 20 ms while the CLI is live, records host
cancellation, sends group TERM, allows **10 s**, then KILLs and awaits actual
exit. It drains both output pipes and records native-wait identity, disposition
and EOFs. Its finally path also TERM/KILLs after 10 s; watchdog close gets 10 s,
then TERM and another 5 s before an explicit timeout error.

The independent native watchdog is armed first. At its immutable native
deadline it verifies the saved start token, sends group TERM, waits **3 s**,
then KILLs. It may stop when a native-wait record exists; that record alone
does not prove descendants absent. Some inner post-KILL exit/drain waits are
unbounded locally. The authored fixture watchdogs likewise send TERM only
(25/30/35/120-second variants); standalone fixture invocation is not a hard
KILL-and-descendant guarantee.

The supported `supervised()` entry (`147–178`) supplies the separate outer
boundary: published `gltron-current-supervise.js` imports a private
`boids-current-supervise.js` lifecycle. It uses **240 s** preparation / **260 s**
preparation watchdog; native runtime **600 or 1200 s**, runtime watchdog
**runtime+20 s**, grace **5 s**. The base cleanup (`251–318`) repeatedly signals
the owned scope TERM then KILL, stops its native wait/EOF loop at grace+5 s,
and records failure if wait, either EOF or scope emptiness is missing. Watchdog
joins have their own finite allowances; this is not a single ten-second total
cleanup promise. Independent watchdogs remain armed until native wait, both
EOFs and empty observed scope are established. On failure it can return an
explicit incomplete/remaining-scope receipt rather than assert absence.

The qualification helper's `checked()` path
(`tools/vb5cce-original-runtime.js:268–289`) similarly has a 180-second
communication timeout, TERM/10 s, then KILL; its last communicate has no local
timeout. The outer supervisor, when used, is the independent boundary for that
wait too. The standalone adapter/fixture is therefore weaker than the complete
supervised route. No unconditional close guarantee is inferred from its name.

## Disposition

No source or maintained tests changed; no new tests were added or run. Static
call-site and teardown inspection found no active opted-in Caesar path requiring
a caller fix. No build was needed for this note-only publication. The shared
deadline algorithm and its tests remain untouched. Existing authored deadline
and native-control test results are historical, not rerun or promoted here.

A future caller opting in must catch and preserve the original UNKNOWN, stop
all command producers, and retain an independently finite TERM/KILL/scope-cleanup
owner through actual close/EOF observation. Awaiting `quit()` after terminalError
alone supplies none of those teardown guarantees. No route retry is authorized
by this review. Evidence is below 10 MB, /home free space remains above 6 GB,
and box ID/state/expiry/create/delete/stop receipt are all null.
