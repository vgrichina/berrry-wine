# Caesar III well footprint: disk admission refused, 2026-12-02

Run `scratch/runs/20261202-caesar3-well-footprint/`, task `T-c2cdfca7`.
**No game launched. A valid well footprint, functioning well, water coverage,
housing/service consequence and population 150 remain unproved.** This task
closed at its finite disk-admission boundary; it demonstrates no emulator defect.

The independent disk watcher sampled `/home` 300 times from
**17:21:41.131 to 17:26:41.629 UTC**. Admission required **1,800,000,000 free
bytes**. The observed range was **1,571,782,656–1,672,003,584 bytes**; the final
sample was **1,644,281,856 bytes**. Disk recovery completed during this wait,
but no sample admitted execution. `disk-admission.json` retains every sample.
The task's prospective runtime guard was 1,560,000,000 bytes and hard floor
1,500,000,000 bytes. Neither a runtime guard nor weighted slot admission was
started, because the disk prerequisite failed.

There was no fresh build, loaded module, emulator process, guest command,
current screenshot or restart. The required full flock build and the bounded
original Assignment 1 route were therefore not executed. No historical module,
snapshot, WARP, CPU measurement, download or box was used. All box identity,
state, expiry, creation/deletion and stop-receipt fields are null.

## Useful inspection within the storage boundary

All **114 registered media files** are present and match the original-media
manifest from the preceding service-mission investigation. This is a static
hash check, not proof of loading or gameplay in this task. `media-static.json`
retains the paths, sizes and SHA-256 values. The registered app does not request
`bigMemory`. No media or guest state was modified.

I personally viewed the previous run's
`09-exact-footprint-well-inspection.png` in place, without copying it. It shows
population 30, treasury 1916, April 500 BC, tents beside the diagonal road and
a red placement footprint appearing across the road edge. This historical
image proves neither a suitable tile nor construction. The previous
2000-to-1916 decrease combines housing and clearing; **an isolated 24-Dn
clearing charge was not established**. Bare patches cannot substitute for a
current valid placement preview and ordinary tool feedback. No tile was chosen
for a new placement in this task.

Read-only inspection of maintained `test/control-session.js` confirms that
`send` checks terminal errors, closure, exit code and signal before writing to
stdin. Pending requests reject on close, after final output can drain. Its
focused test passed, including post-exit rejection, signals, spawn failure and
a final reply preceding closure. This does not guard a separate file-queue
producer: it must check scope terminal/guard state before writing each request
file. The previous unprocessed request 8 is not executed evidence.

The maintained `tools/native-supervise.cjs` focused test also passed all five
groups: ordinary exit, deadline cleanup, escaped-child cleanup, CLI refusals
and process-identity reuse. The earlier scratch launcher's late subscription
to the guard's `close` event can miss an event that already fired. Future
ordinary launch code needs close promises attached immediately at spawn and
terminal checks before every request. These are lifecycle findings, not a
guest malfunction or a speculative emulator repair. No maintained code changed.
`source-observations.json`, `lifecycle-working.patch`, `lifecycle-review.json`
and the two focused-test logs retain the inspected source identities and results.

The canonical qualified performance capsule and prior preparations were
inventoried and preserved. The separate immutable preparation is
`scratch/perf-suite/caesar3_demo/well-footprint-20261202/caesar3_demo/recipe.json`.
The maintained loader **refuses by default** and passes only with explicit
`allowPreparations`. It explicitly lacks a new recording, exact restore,
presentation denominator and quiet V8/SpiderMonkey timing; no prior timing
is inherited.

Only this new note is published. Evidence is below the 6 MB limit and metadata
is written last in `result.json`. Caesar III has no candidate-manifest entry,
so `candidateId:null` leaves this note unlinked from a dashboard candidate card.
No worker was spawned, stale endpoint contacted, public deployment performed
or foreign work modified.
