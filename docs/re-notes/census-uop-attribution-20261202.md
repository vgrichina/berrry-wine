# Actual uop dispatch attribution (2026-12-02)

The all-instance cooperative collector described in
[census-counters-20261202.md](census-counters-20261202.md) now records actual
internal execution as `uop.attribution: "dispatch-visits-v1"`. The existing
`test/run.js --handler-hist-thread=all --handler-hist-start=A
--handler-hist-stop=B --hist-json=FILE --hist-json-blocks=0` path collects it
without a new flag. It preserves the configured uop engine and optimizer mask.

One **uop-dispatch-visit** is one arrival at `uop_fast`'s dispatch-loop head,
before the encoded operation's arm executes. Every arrival increments an
independent total and exactly one operation-ID bucket (0 through 150):

- Exit and budget/clock operations count, including deoptimization stubs.
- Services handled by `uop_run` (flags, guards, pending seams, x87, SSE,
  bulk helpers and call chains) continue the original visit; the service
  handoff itself does not count a second time.
- A memory miss followed by a retry counts both dispatch visits. A failed
  re-guard counts the missed visit and the subsequent deoptimization ops.
  A TLB-assisted retry within the fast loop also counts again.
- Chained programs continue through the same dispatch point. Embedded loops
  within an operation, bytes copied, x86 instructions implemented inside a
  helper, and host work are not extra dispatch visits.

These are attempted encoded operations, not retired x86 instructions, block
entries, bytes, samples or CPU time. In particular a bulk-copy visit and an
integer-add visit can cost very different amounts. Never combine this
histogram's denominator with handler, block or API denominators. Operation
IDs refer to the retained runtime's `07d-uop-engine.wat` dispatch table;
retain the module identity alongside every collection.

Counters are instance-private mutable i64 Wasm globals, disabled by default.
The collector resets each instance's counters at the same [A,B) boundary as
shared handler/block memory and API baselines, and disables collection at B.
It retains every nonzero operation, per instance and summed, independent of
console or block row limits. No shared-memory allocation or atomic increment
is needed. Snapshot's existing mutable-global codec captures each histogram,
its total, its enable switch and its entry/block totals. Arming after startup
restore explicitly resets and enables all participants. An in-window restore
remains an invalid collection because it rewinds the observation window.
There are no edits to `snapshot/session.js`. Historical snapshots remain
bound to their original module; a module without the new counter exports is
refused explicitly, and existing capsule files are not upgraded or rewritten.

Both original and optimized uop entry handlers independently accumulate their
completed entry count and their actual budget charge while collection is on.
Each must exactly equal the existing instance's `uop_stats` window delta.
Histogram rows must sum to the independent dispatch total, and the per-instance
histograms must sum bucket-for-bucket to the aggregate. Visits and charged
blocks are different units; no fixed ratio is assumed. The diagnostic
`uop_run` export has no guest entry handler and thus records visits but no
entry/block charges; ordinary CLI execution uses the entry handlers.

Operation IDs outside 0..150 are retained in an invalid bucket and make the
collection incomplete. Dispatch, entry and budget-charge counters saturate at 2^53, the first unsafe
JSON integer, rather than wrapping. The reader rejects unsafe/negative i64
values; the source validator rejects unsafe sums, duplicate/invalid/missing
rows, omitted instances and mismatched totals. The original 32-bit block/entry
statistics are reconciled against the independent i64 window charges, so a
window too large for their deltas fails rather than silently wrapping. A late,
recycled or otherwise unobserved instance, a missed boundary, block-table
loss, or unmatched API names still fails collection. Unknown baselines and
attribution remain null/`unknown`, never fabricated zeroes. Real Worker mode
is still refused by the runner; this does not add atomic shared histograms or
support dynamic thread membership.

`perf-census.cjs` accepts this contract only for a complete all-instance
cooperative source. It adds a separate `uop` count-proxy view when visits are
nonzero. Sources with executed uop work and absent/unknown internal attribution
still fail. Counts cannot establish actual CPU shares: actual CPU attribution
fields remain null, the proxy denominators remain separate, and no top-15
optimization list follows from this feature.

Armed diagnostics perturb execution cost. Even the disabled conditional call
may affect engine code generation. This change contains no optimization,
benchmark, throughput result or gameplay-capsule update. A performance claim
requires the separate quiet-box method; this task takes no CPU/wall timing
measurements and creates no benchmark box.

Validation evidence, exact module identity, commands and source diffs are in
`scratch/runs/20261202-uop-attribution/`. The tracked generated fixture requires
no game files or retained scratch artifacts. It executes two production Wasm
instances sharing memory, checks their original x86 loop/API results, exercises
snapshot memory/global restore, and checks service, retry, deoptimization,
invalid-op, overflow, boundary and incomplete-source cases. See that run's
`result.json` for final test/build/publication status.

The generated [10,12) window executed 8,004 dispatch visits, 1,999 charged
blocks and two entries **per instance** (T0 and T1), with four GetLastError
calls in total. The six nonzero operation buckets summed to 16,008 visits
across both instances, with zero invalid operations or block drops. The
ordinary mask-zero entry path also reconciled. The finite native supervisor
reported exit 0 and no leaked descendants. The full locked build and 65
source-contract/snapshot-option tests passed. No original-game run was needed;
existing capsules were left byte-for-byte untouched by this task.
