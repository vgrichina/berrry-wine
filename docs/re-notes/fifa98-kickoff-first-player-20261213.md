# FIFA98 kickoff action attempt: controller startup failure, 2026-12-13

Run `fifa98-kickoff-first-player-20261213T4920` does not start Chrome or FIFA.
The sole supervised controller invocation exits 1 at its top-level require:
`Cannot find module './controller-state.cjs'`. That unchanged 4908 dependency
was omitted when preparing the new run. This is a run-helper packaging error,
not a reproduced emulator blocker. No kickoff, keyboard assignment or first
player response is tested. No production fix or second supervised attempt runs.

The task concerns ordinary guest Windows 98 game/input compatibility inside
the emulator. The owner's new scope permits one balanced S pulse at actual
England/Italy centre kickoff without requiring an already visible selected
ring, followed by one direction pulse only for an identified England player
in live play. Historical ordinary-action evidence from 2026-10-18 and the
successful 4908 route (`03778ae29`) were read. Screen advance remains
insufficient to prove assignment. No game input, guest writes, private
controller-array reads, broad heap walks or real-user capture occurs here.
WarcraftObjective4916, CaretPoint4912 and every frozen rejection, including
4896's entire rejected cleanup batch and the 4840 cleanup, are untouched.

The run-only stages reuse 4908's integrated route, visual classifiers, stable
waits and renderer inverse. A new helper permits exactly one 90 ms S pulse,
retains before/held/released observations, then requests comparison captures
at 0.1, 0.5, 2 and 3.5 seconds and a bounded player review. The menu route is
limited to one first-row left arrow; no Digit1 or forced Ready is added. No
mandatory hover/hit/reader/RET proof or 1800 ms gate is reintroduced.

The finite replay executes the actual exported route and stages using
retained real menu and kickoff frames and empty low-level observer receipts.
It reaches one simulated S down/up after Play and stops without direction.
This verifies that route seam, not the complete controller bootstrap: its
check of `original.cjs` only verifies the exported-route call text and never
loads the original module. Consequently it misses the absent top-level
dependency. Node 24 syntax, published source/compiler/module/media pins and
`check-load-pe-callers` also pass without detecting that missing dependency.
These checks do not establish original gameplay or complete startup readiness.

The prepared original pins published commit
`4c2df224259331e1091794d016e07a4cd5f3b371`, canonical module
`1ecf77bea01016b54175d1571c51cf152c6fd6c0a3971eaa199de92eb3aefc00`,
160 source inputs, published compiler inputs, all 231 media files and their
manifest. No source tree or media copy is retained; Git identity, relevant
foreign-WIP diff, helper patches and recovery recipe remain in the ignored
run. The intended default viewport, audio, clock/CPU, mapping and run VFS are
only prepared configuration; none is observed in an actual browser.

Two initial slot-3 acquisitions expire with status 75 before any supervisor
or runtime starts. A shell probe's status was initially masked by a following
successful `stat`; the board explicitly corrects the false availability claim.
Read-only inspection identifies Warcraft's slot-3 ownership. A slot-1
acquisition then starts the sole supervised attempt, which fails before the
controller creates its output directory or browser. Both acquisition receipts
remain separate from the failed runtime receipt; no foreign process is touched.

Native and outer exit 1 with null signals, no termination cause and no tracked
leak; both outer streams reach EOF. Recorded owned process absence is checked.
There is no browser, host, render/audio endpoint, key receipt, raw final frame,
closing observer or Stop ACK to collect: execution never reaches creation of
those objects. No stale endpoint is contacted. The finite board watcher is
stopped by its own stop file. No Boat box is created; ID/state/expiry/create/
delete/stop receipt are all null. Documentation-only publication requires no
fresh full production build; CI remains unverified. Evidence is sealed with
`result.json` written last. The kickoff and first-player goal remains unmet.
