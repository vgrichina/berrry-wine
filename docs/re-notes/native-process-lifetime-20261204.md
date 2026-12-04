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
