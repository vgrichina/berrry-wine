# Mixed enumeration and exit-preparation census race, 2026-12-27

This repairs the shared process observation gate used to supervise emulator
compatibility runs for SimCity, Cave Story and Captain Claw. Evidence is in
`scratch/runs/P2-census-mixed-exit-race-20261227/`. No game, browser or native
runtime qualification was performed, and no old endpoint was contacted.

Work began read-only on published `214ac4605946140d947d8fcd101cc3de6dc1a167`.
SimCity's `terminal-fresh-runtime-closure.json` records all 787 reported PIDs
absent, all seven leases reacquired/released, whole-stream EOF and fsynced gzip
receipts. Actual PID absence was independently rechecked. The author released
SOURCEFREEZE at 07:16:51.503Z and ROOT confirmed at 07:16:55. An earlier board
line's future literal 07:20 timestamp was explicitly corrected; it was not used
as the release time. The failed run and its immutable authority remain failed.

The original saved inputs are in `P1-simcity-runtime-history-20261227`:

- `watchdog-raw-2832044-2181533400241365-0.json` contains 18 ENOENT errors for
  three wholly missing rows and passes enumeration reconciliation to resample.
- `watchdog-raw-2832044-2181533400241365-1.json` contains six ENOENT errors for
  PID 2832085, plus a fully read unrelated PID 2832084/start 218153348,
  parent 2832075, executing docker-buildx `docker-cli-plugin-metadata`.
- `watchdog-bridge-join-2825223-2181533569586325.json` records child 2832044
  exiting 1 at the `enumerationRace → decode` flags assertion.

Both raw envelopes' decoded byte counts and SHA-256 hashes were verified.
PID 2832084 retains start, parent, UID, argv and R-to-R state; flags change
4194304 to 4194312, exactly XOR 8. CWD was not collected for this unrelated
row. It is not registered watchdog 94040, its child, or a watchdog-like argv.
The [earlier exit-preparation investigation](census-row-transition-20261227.md)
documents the matching Linux PF_POSTCOREDUMP semantics. This task adds no flag
class or mask.

Independent actual-body replay reproduces the old refusal on the exact pair
of saved observations. The no-error path already passes `{expected, children}`
to `decode`; `enumerationRace` omitted that context when decoding its complete
surviving rows. Consequently the existing narrowly guarded exit-preparation
case could not mark a mixed scan incomplete. Passing that same context fixes
the asymmetry. The existing all-six-ENOENT checks still run first, and all
survivors and the fresh authenticated boundary still validate. Any eligible
exit-preparation row invalidates the entire scan as an acceptance source.

With the repair, the exact historical pair still refuses at its observation
bound, now as incomplete/timeout. The second raw alone also refuses with one
observation allowed. An explicitly authored offline successor proves that only
a new complete-current observation can succeed; it is not historical evidence
or a retrospective game PASS. No absence or fork-transition credit carries
from the unstable raw.

`node test/test-watchdog-census.js` passes 356 checks and confirms normal unit
tier discovery. Tracked controls use authored procfs observations and read no
run evidence. Mixed-path positive and negative controls cover new scans,
unchanged count/time bounds, durable recording, resampling guards, registered
and boundary authentication, watchdog candidates, inherited/tracked forks,
identity changes, exact flag direction, partial reads, I/O errors, directory
absence and duplicate rows. The actual saved-raw controls live only in the run.
The required normal Node v24.18.1 locked FULL build passed; `full.log` retains
the build and budget-gate output.

Initial read-only diagnostic mistakes are retained honestly: one inspection
treated a compressed envelope as a decoded observation and stopped; another
VM diagnostic compared arrays from different realms and refused before the
intended decoder assertion. Decoding the envelope and constructing diagnostic
inputs inside the VM corrected those inspection errors without changing any
raw input. The retained actual-body controls use the ordinary CommonJS realm.

Git plus the run's explicit owned binary diff and new-file patches recover the
source change. Foreign tracked WIP is recorded and preserved. Publication and
final evidence hashes are recorded in `result.json`, written last. No box was
created: box ID, state, expiry and stop receipt are all null. Runtime acceptance
and normal game shutdown remain unproved by this task.
