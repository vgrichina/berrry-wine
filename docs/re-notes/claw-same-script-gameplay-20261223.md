# Captain Claw: fresh task stopped at native disk admission

Run: `scratch/runs/P1-claw-same-script-gameplay-20261223/`.
One bounded native admission attempt exits **2 before Chrome, the queue,
controller, client or Claw is spawned**. Actual free disk is 6,216,036,352 B;
the inherited caller requires 6,268,435,456 B: the owner's 6 GB floor plus its
256 MiB complete-output reservation. The shortfall is 52,399,104 B. This is
an admission blocker, not a game crash or a live resource-stop result.
**Zero original game runs occur.** No retry, manual disk recovery, smaller
reservation, benchmark box or game-state change follows.

There is also an authored preflight error: `freeze.cjs` uses `vm.Script` to
parse CommonJS files as plain scripts. It rejects the legal top-level module
`return` in `native-owner.cjs`. The launcher incorrectly proceeds after that
failure. The declaration files and caller-freeze manifest are consequently
**not written**. Disk admission then prevents the original from starting.
This sequencing failure is preserved separately; no predeclared game window,
frozen live caller or successful affected-game profiler test is claimed.

Guest input and read-only state observations are intended for Windows98
emulator compatibility. This attempt sends no guest input and performs no
guest-state reads. Original EXE/media/health/actors/state, clocks, rendering,
audio and quality remain untouched. No shared implementation is changed.

## Published provenance and reused controls

Strict pull reaches published main
`1b196a7073aea512b331b792328271e93e6430f4`, including the same-script profiler
repair `cf052af94`. The physical helper and current published helper both
match that repair byte-for-byte. The existing actual same-script control is
authenticated by reference: **1,288 samples / 706 expected-loop samples**,
actual Chrome join0 and both EOFs. Its normal physical locked FULL receipt
and complete log hash match. The fixture matrix and FULL are not rerun;
no new tracked code needs building.

All 188 actual compiler reads, 176 distinct inputs and 165 facts inputs
authenticate against the existing canonical 2,950,067-byte module, SHA256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Seven media inputs authenticate. These are preparation proofs, **not browser
compilation or served-response proofs**, since no browser starts. The dirty
physical WASM and foreign source changes are excluded. All 16 foreign files
and their exact binary diff remain unchanged at closeout.

Source review confirms that `host.js:_readLogicalFrameCount` sums the main
instance and every guest-thread instance. The unexecuted scratch caller is
prepared to read the main owning link plus
`threadManager.readWasmExportAll('get_logical_frame_count')`, retain adjacent
per-instance deltas, and select each positive contributor by exact
endpoint/slot/memory inspector identity using the published helper. It does
not establish which instance owns GAME in an actual encounter. No target
inventory, runtime candidate proof, CPU profile or sampled top cost exists
for this task. The predecessor's lower-platform image remains below a folded
flag; this task earns no checkpoint or onward progress.

## Dispatch, actual admission and closure

ROOT's dispatch registers sole model804446/launcher804436. Own checks verify
guardian766284/start187911261, its one current row, self-test and
22:11:13.560Z expiry covering the full two-original allowance. The disk
watchdog is live. Four held lock FDs are forwarded through the unchanged
proven helper; the native owner asserts all actual leases before admission.
Actual native TTY63292 has a 2400s runtime / 20s cleanup bound and an
independent finite watchdog. Runtime admission records RAM3,962,957,824 B
and sole worker model804446. The independent watcher observes disk no lower
than6,179,348,480 B and RAM3,774,357,504 B; it never triggers.

The native admission child exits2 with no signal or leaked descendants;
the actual outer tool joins2. The independent watcher joins0. All six known
PIDs and both owned PGIDs are absent; all four leases are independently free.
The short socket/output probe and idle-client cancellation fixture remove
their private disk-backed TMP directories. No browser workspace is created.
No closed endpoint is contacted. `closed-scope.json` proves this admission
scope's physical closure, **not normal game release**. Controller EOF/gzip/
fsync, Chrome joins, audio, guest ExitProcess, retirement and queue completion
are null because those components never start.

The correct future ordering remains natural guest Quit and full retirement,
then `{"finish":true}` to the owned queue client, without first sending
controller `{"action":"quit"}`. Finish has no success ACK; actual joined
reports must prove completion. That ordering is not exercised here.

Upperflag/onward play, an actual contributing-Worker profile within a
completed continuous25s+ encounter, normal Quit/finish, busy consistency and
perf entry remain **OPEN**. The second-original exception is unused; this
task makes no published defect fix and performs no resource retry. All box
fields are null. The author publishes this note and recipe, seals evidence,
writes `result.json` last, releases ownership and stops.

Recipe: [same-script-gameplay-20261223](../perf/recipes/captain_claw_demo/same-script-gameplay-20261223/README.md).
