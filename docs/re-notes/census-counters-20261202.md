# Fixed-window cooperative counters (2026-12-02)

`test/run.js --handler-hist-thread=all --handler-hist-start=A
--handler-hist-stop=B --hist-json=FILE --hist-json-blocks=0` collects one
simultaneous **[A,B)** window across cooperative instances. Set max-batches
above B so the runner observes the stop boundary. Numeric thread lists retain
their historical sequential slices. Real Worker mode is explicitly refused:
the shared histogram increments are not atomic.

The collector resets shared handler/block memory once, enables each instance,
and disables all participants before reading it. JSON retains every nonzero
handler, independently of the console row limit. Block rows remain subject to
the explicit `--hist-json-blocks` limit; zero retains all rows. Per-instance
block-table drops are retained and make the collection incomplete.

API name deltas use the same boundaries and include both main and cooperative
guest-thread loggers. The requested API logging flag is reapplied after startup
snapshot restore, including restored thread instances. Per-instance runtime
API call deltas must sum to the name total; missing logs make the collection
incomplete. The embedded `api` object is the window source. The console's
traditional top-N API table still describes the entire invocation and must
not replace these deltas.

Snapshot fingerprints now classify `--hist-json`, `--hist-json-blocks` and
`--hot-block-dump` as diagnostic output settings, alongside the existing
handler-window flags. Changing the output filename or retaining all rows no
longer prevents restoring a gameplay snapshot. Execution settings still refuse
on mismatch; unknown histogram-like options are not exempted.

Uop execution is preserved. `uop.byInstance` records each participant's actual
block/enter deltas, with their sum in `uop.blocks/enters`. Internal attribution
is explicitly `unknown`. A new participant, a missed boundary, or an in-window
snapshot restore makes completeness false; a late instance's baseline and
aggregate uop totals are null rather than zero. New or recycled thread
lifetimes are detected by the runner's thread-event callback, including those
that start and disappear within a batch. Stable instances that exit remain
referenced until collection stops.

`tools/perf-census.cjs` validates coverage, all per-instance sums, complete
handler/block rows, API boundaries/totals and drops before using the new
format. It still refuses executed uop work without internal attribution.
Consequently this change cannot produce a complete CPU census or a top-15
optimization list. Handler/block/API counts are not CPU shares.

Remaining work: add opt-in internal uop attribution in the original runtime,
with a defined counted unit and complete per-program/block or operation
coverage, preserving ordinary execution and proving its sums against these
per-instance totals. Then extend the census source contract without weakening
its rejection of omitted execution. Changing thread membership currently
requires a separate collector extension to establish baselines before a new
instance's first execution; such windows remain explicitly incomplete.

Evidence and validation receipts: `scratch/runs/20261202-census-counters/`.
This task creates no benchmark box and measures no local CPU performance.

The generated PE/x86 fixture uses two actual production runtime instances over
one shared memory. Each executes 1,999 uop blocks, two uop entries and two
`GetLastError` calls in [10,12). T1 increases the shared handler counters;
post-stop execution leaves them unchanged. Removing names, altering totals,
missing boundaries and introducing an unobserved instance are rejected or
explicitly incomplete. The retained fixture module and source patches bind
that result to its executed runtime, independently of any game artifacts.

The original block table stopped after four probes even when it had free
capacity. The restored Claw window exposed one dropped entry with only 1,066
distinct retained blocks. The diagnostic recorder now probes with wraparound
through the bounded 32,768-slot table. A production-function fixture forces
collisions through the last bucket into the first slots, and separately fills
the entire table to prove misses terminate and increment the loss counter.
Execution outside histogram collection is unchanged.

Actual Claw correctness evidence covers two explicitly separate executions:

- Restored original S1500, original retained module: [1500,1501) reproduces
  main uop 32,971 blocks / 615 entries and T1 5,200 / 218. All 101 nonzero
  handlers sum to 34,833; all 389 named API calls equal runtime deltas
  (main 354, T1 35), proving logging survives restore. Its one block-table
  loss remains recorded and the collection remains incomplete.
- Fresh cold route with the repaired module: the same requested window has
  112 handlers summing to 32,416, 9,205 retained block hits / 1,253 distinct
  blocks and zero losses. API names total 574, exactly main 518 + T1 56.
  Uop deltas are main 32,533 / 789 and T1 5,505 / 221, both preserved and
  included. Collection completeness passes; census still refuses internal
  uop attribution. This different runtime/route state is not an A/B timing
  comparison or a claim that the historical counts changed.

Both ending images were inspected: Claw running right in the La Roca corridor
with coins, HUD and water visible. These finite windows prove collector
correctness, not combat or game completion. Native supervisors report normal
exit and no leaked descendants for both accepted original runs and generated
runtime fixtures. No WARP or new benchmark recipe was produced.

Two earlier scopes closed before guest execution: a shared-sync module/mirror
mismatch, then the snapshot diagnostic-output fingerprint defect fixed here.
The first raw log was accidentally overwritten by the second launcher's shared
log name; its command, supervisor receipt and observed mismatch summary remain,
and this missing raw evidence is disclosed rather than reconstructed. The
first restored-window audit correctly failed on the block loss and is retained.
Subsequent scopes and logs use distinct names.

Validation: 136 focused counter/census/suite/snapshot checks, the generated
production runtime fixture, actual finite Claw captures, and the locked full
build pass. Retained modules, matching region maps, exact Git identities and
relevant binary source patches are in the run folder. No CPU-weighted census
or top-15 claim follows from these counts.
