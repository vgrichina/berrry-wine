# Native supervisor lifetime review, 2026-12-04

Evidence: `scratch/runs/20261204-native-process-lifetime/`. Only tiny authored
Node processes, each with a finite lifetime, plus independent outer deadlines.
No games, Wine, ptrace, seccomp, browser routes or remote boxes.

## Fixed: sleeping poll outlives cleanup

`tools/native-supervise.cjs` awaited its process-table poller in cleanup without
cancelling the current sleep. A normal exit with `pollMs: 1800` and a cleanup
deadline 1.3 seconds away returned after that deadline. The regression failed
on the original source; cancelling and waking the idle poll now permits prompt
completion. Discovery, identity checks and escalation remain unchanged.

`test/test-native-supervise-lifetime.cjs` also verifies deadline escalation
after a direct leader dies on TERM, and a normal leader exit leaving a
TERM-resistant child. Both cases retain inherited stdout/stderr, require
actual outer child close and both EOFs, and check tracked processes are dead.
The original implementation passed those two escalation controls.

## Open: children orphaned before discovery

At `pgid` isolation, a leader can create a child and exit between process-table
polls. Once the leader has been reaped, no pinned identity anchors the group.
`remember()` correctly refuses to discover members from an unanchored numeric
PGID, because that group number could have been reused. Consequently
`survivors()` can be empty although an undiscovered child still runs. The
receipt then says `leaked:false`, and inherited output pipes can remain open.

The retained `discovery-race.cjs` demonstrates this on the recorded original Git
source (`LIFETIME_BASELINE=1`): a finite 3-second child was alive at the receipt,
was absent from `tracked`, and held both pipes until its own timeout. The
receipt was observed at 1935 ms and both EOFs at 3232 ms. Polling was deliberately
1800 ms to make the scheduling race reproducible without load; the same missing
discovery window exists at the default 100 ms. The host's strongest available
level was `pdeathsig`; this reproduction explicitly selected `pgid`.

This is not repaired by cancelling idle polling, nor by shortening its interval.
Signalling an unverified numeric group would regress the existing PID/group
reuse protection. A complete repair needs stronger lifetime custody (for
example, a reliably retained group anchor or a supported PID namespace).
The source header now states the sampled-discovery limit rather than claiming
complete tree death. `leaked:false` alone is not proof of a finite route's pipe
EOF. The API observes direct-child `exit`, not `close`; with inherited output it
cannot directly certify the caller's pipe EOF. The new maintained tests certify
EOF through an outer process for their known finite fixtures only.

## Caller repair: bounded Blood2 output retention

Evidence: `scratch/runs/20261204-native-inherited-pipe-deadline/`.
Searching actual `native-supervise.cjs` callers found unbounded `close` waits
in the AoW2/NFS3 retainer, UT scope, ReVolt standby supervisor and the
Blood2/Drakan durable launchers. `route-scope.cjs` consumes the supervisor API
without an output-EOF observation. Blood2 was selected for its existing
per-stream drain-error/EOF receipt and aggregate `retainedActualWaits` contract;
maintained Blood2 loading and Drakan controllers actually call this launcher.
The other callers have not been repaired by this task.

The original Blood2 `runNative()` (Git source recorded in `base.txt`, loaded
with only a test export appended) took 2.542 seconds to return from an authored
leader/finite orphan with an independent cleanup deadline 1.4 seconds away.
Its direct-child watchdog could not release inherited pipes after the leader
exited. The original owner also derived its exit status solely from the
supervisor receipt even when `retainedActualWaits` was false.

The launcher now passes that absolute cleanup deadline to both output
retainers. A deadline, spawn error or stream error closes the local retention
scope, persists an `incomplete` receipt with the observed EOF flags and unknown
tree state, and fails the route. `actualWait` means an observed `close`; locally
destroying a stream never sets an EOF flag. Only the still-unreaped direct
ChildProcess may be killed; undiscovered descendants are not signalled.
The owner preserves the native receipt (including one attached to an error)
and rejects success when either retained wait is missing or incomplete.

`test/test-blood2-inherited-pipe-deadline.cjs` covers ordinary EOF, inherited
delayed EOF, hard deadline before EOF, the actual `runNative()` path, spawn and
stream errors, and actual owner CLI success/failure. Each scenario has an
independent outer watchdog and all authored descendants have finite lifetimes.
The inherited-output cases deliberately retain the original discovery race:
the actual supervisor reports `leaked:false` without tracking the orphan; the
hard-deadline caller returns incomplete while that known fixture is still
alive. Late close cannot rewrite the terminal receipt. This bounds caller
output waiting; it does not repair sampled discovery or establish tree custody.
