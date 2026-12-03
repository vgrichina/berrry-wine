# Recorder progress exception and lifecycle review, 2026-12-03

No new defect reproduced in **b201086d7660270bb5826db01839e851cc0ef57a**.
This is guest emulator recording compatibility work. The review covers
`tools/wasm-replay/{record,progress}.js` and the focused progress test;
foreign host, CLI and clock sources remain untouched. Only this note is
published; no source/tracked-test change or full build was needed.

The failed-boundary append regression was already fixed in b201086d and is
not a new finding. The [stage documentation](recorder-stage-progress-20261203.md)
and its finish run record the earlier full build and focused suites. This
review checks those completion artifact hashes without repeating the suites.

## Code paths and additional checks

- Crossing `finally` blocks close export/import/constructor observations.
  Native throws close `native-call` before existing post-call scans; operation
  catches close abandoned child stages before restoring the parent. A caught
  nested instance failure resumes the original outer native stage and owner;
  the eventual outer terminal record correctly supersedes the inner one.
- SNAP, scan/search/diff/serialization, flush, MARK and finish failures unwind
  their diagnostic stage tree. Constructor failure, argument-coercion failure,
  boundary-observer failure and final-file write failure all leave null current
  at top level. A successful retry after the synthetic final-file obstruction
  closes cleanly. Finish inside a host call resumes the enclosing observation,
  whose eventual return restores null; later finish/mark calls stay inert.
- Each slot invalidates before atomic field replacement and publishes last.
  Readers validate the guard twice, make one bounded pass and expose loss.
  Resuming an older parent publishes with the latest transition guard, avoiding
  reuse of its entry sequence during ordinary operation. Ring retention,
  future/invalid cursors and crossing retention satisfy the public contract.
- Exhaustion was exercised by accelerating only the private initial sequence
  in an in-memory helper load, leaving the actual limit/branches unchanged.
  It saturates, sets exhausted on the next attempted event and still restores
  null current. Ordering and replacement detection after exhaustion are
  expressly unavailable; this is not evidence of full-lifetime ordering.
- Disabled false never loads the helper in the added fixture. Enabled/disabled
  successful output bytes and non-timing reports match. Source inspection finds
  no diagnostic authority over coverage, purity, FULL hashes, guest state,
  scanner synchronization or timeouts; enabled overhead is not quantified.

Nine independent behavioral contract groups passed on **Node 20.20.2 and
24.18.1**, using small JS synthetic signatures/instances with the real recorder
wrappers. The run-local fixture adds the cases above instead of repeating the
published focused suite. No Wasm instantiation, actual scanner Worker, game,
browser, replay, timing experiment, download or Boat box was used.

## Limits

Snapshots of the ring, current/last slots and scanner control are separate
observations, not a transaction. They are **UNCORRELATED** with CLI request
admission/ACKs or clock diagnostics; the descriptor contains no request join.
Transitions may already be overwritten or become unavailable during a read;
an empty cursor result/null current cannot prove all intervening work completed.
Last crossing terminal includes throws and post-call recorder work, and can
name an inner crossing while an outer one is active.

The helper has no timers, files or Workers to dispose. Its SAB/name tables
remain readable while readers retain the descriptor; finish does not revoke it.
Scanner lifecycle remains the existing recorder's responsibility: generation
-1 is a stop request, not a joined-exit receipt. The inactive finish early return
and failed finish paths do not guarantee that stop publication; these paths
predate this diagnostic change. No new failure-cleanup guarantee is inferred.
The added fixtures use scanThreads=0; the earlier independent blocked-reader
test is reviewed as prior evidence, not rerun or promoted to real-worker proof.

The sealed GTA2 capture **57d27f214** remains ctl-10 completion UNKNOWN,
without END, proof or queue qualification. Its endpoint was never contacted;
no cause is inferred from partial WARP length. See the
[static diagnosis](gta2-2708-recording-ack-static-diagnosis-20261203.md).

Evidence: `scratch/runs/20261203-recorder-progress-exception-lifecycle-code-review/`.
Finite independent process supervision enforced a sampled 6 GB disk floor;
small synthetic WARP scratch outputs were removed and processes joined.
Evidence is capped at 5 MB; result.json is sealed last after publication.
External box ID/state/expiry/create/delete/stop receipt are all null.
