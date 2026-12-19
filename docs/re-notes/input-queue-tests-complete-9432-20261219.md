# Input queue extraction harness completion, 2026-12-19 (9432)

Historical handoff record. Task 9488 completed and published the four repaired
suites and compatibility wrappers after fresh unit, retrieval/timer, mutation
and locked full-build checks. Current publication status and the preserved
neighbor limitations are recorded in [the family completion note](input-queue-family-9456-20261219.md).
The storage block and failures below describe the earlier 9432 run.

**Uncommitted workspace WIP; publication blocked by storage.** The required
new full build was not launched. At 12:39:57 UTC, available space was
1,500,839,936 bytes, leaving 839,936 bytes above the unchanged 1.5 GB floor.
The full build must transiently write the 3,722,501-byte facts file in addition
to build/audit output; the planned whole-operation reserve is 8 MB. SC9416
released heavy priority at 12:33:30 and safely retained its diagnostic module
at 12:34:59. No commit, pull or push is claimed for this task.

The released 5500/5512 four-test workspace repairs now have discoverable
`test-*.js` entry points in the unit tier; the normal unit runner discovers
and passes all four. The original `.cjs` paths are small
compatibility entries so existing neighboring extraction tests still import
these closures. This exercises input delivered inside emulated Windows 98;
no real user input is captured. Production source and API semantics are unchanged.

The fixtures extract real GetMessage/PeekMessage public wrappers, fetch/pump,
queue metadata/status/newness publication, hardware routing and timer bodies.
Independent literal inputs and expected MSG, FIFO, metadata, callback frame,
lock and stack results remain in the tests. Explicit absent-subsystem seams,
deterministic memory/clock/allocation and synchronous callback reentry delimit
these small closures; they do not prove whole-module scheduling, x86 callback
execution, Windows parity, gameplay or performance.

Current-source runs pass all 328 cases: hardware 236, posted 36, timer Peek 29,
timer Get 27. All original 313 groups' meaningful test bodies are retained
verbatim. Fifteen additions check flags/token and extra-info planes, ring and
overflow retrieval, foreign-owner publication, observed transfer, FIFO refill,
occupancy versus newness, POSTMESSAGE versus ALLPOSTMESSAGE acknowledgement,
late/idle-boundary publication, public extra-info reset and timer observation
before consumption. Unknown globals and nonallowlisted imports still fail
closed; explicit negative controls exercise the actual seam dispatchers.

Four exact pre-repair family reversions fail against current canonical source.
Twelve current semantic mutations fail assertions, covering metadata loss,
status publication/observation, public extra-info and timer observation order.
No production file is mutated for controls. The 47-group retrieval suite and
clock/lock, starvation, capacity, foreign SetTimer/KillTimer and invalid-window
timer tests pass.

The untouched neighboring interval test has 41 passing characterization groups
and 16 passing / 18 failing modern-contract groups. The untouched queued-Quit
test has 60 passing / 14 failing groups: three GetMessage ordinary-excluded
idle-EAX expectations (0 versus 0xdead), six PeekMessage ordinary-excluded
HWND-selection expectations (1 versus 0), and five wrong-thread/late/idle
epoch expectations (4 versus 5). These are current results, not the historical 5512 65/9 result.
Their expected results are preserved; this change claims no repair of those
separate contracts.

Evidence is in `scratch/runs/input-queue-tests-complete-9432-20261219/`.
Canonical Git source plus explicit owned-test reads exclude foreign workspace
WIP and untracked foreign callback reviews. Source identities, focused logs,
mutation results and exact patches are retained; `result.json` is written last.
No game, browser, performance run, Windows/Wine reference or Boat box is used;
box ID/state/expiry/stop receipt are null.

The passing source pin is `d1fabbcc0e275f4c290fc76803764eab1db72729`.
Two runner launch mistakes (unsupported output option, then a regex selecting
zero tests) were retained and excluded; the corrected normal runner executes
four tests and reports four PASS. Staging these nine owned paths temporarily
prevented the peer docs merge; all nine were explicitly unstaged with their
workspace contents intact. No foreign path or index entry was repaired.

Closing resource correction: the final sampled available space fell to
1,499,627,520 bytes, below the floor by 372,480 bytes. The closing resource
assertion failed and is retained as a failure; no build/game scope started.
Concurrent disk growth has no established attribution. Capacity must be restored
before heavy work. Ownership is released and this task stops with WIP preserved.
