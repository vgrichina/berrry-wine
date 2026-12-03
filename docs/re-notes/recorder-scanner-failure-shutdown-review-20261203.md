# Recorder scanner failure and shutdown review, 2026-12-03

**Reproduced lifecycle defects; a focused-tested fix remains uncommitted because
the full build was stopped by its disk guard.** Only this note is published.
This is Windows 98 emulator recording compatibility engineering. It does not
identify the earlier GTA2 timeout cause or retry that producer.

Evidence: `scratch/runs/20261203-recorder-scanner-failure-shutdown-review/`.
The baseline is the exact Git identity in `source-identity.json`, including
b201086d and the later d79851ad review. Stage diagnostics already exist; the
completed exception-lifecycle review and boundary-append fix were not repeated.

## Reproductions

Tiny JS signatures and one 64 KiB shared memory replace the engine, while the
actual recorder and scanner execute. Each process has an independent finite
native supervisor and sampled disk guard. No Wasm is instantiated.

- **Inactive finish:** `from=10`, then `finish()` before activation. It returned
  with scanner generation 0 rather than -1. An independent synthetic generation
  was serviced afterward, proving the worker remained live. The fixture then
  published stop and explicitly joined the worker with exit 0.
- **Failed finish:** a directory at `.pages` causes the real final-file write
  to throw EISDIR. The scanner remained live and serviced generation 2 after
  the failure. Explicit fixture stop and joined exit 0 followed.
- **Comparison exception:** a single worker-side `Buffer.compare` exception
  escaped the actual scanner. Recorder finish entered its synchronous wait
  and did not return or deliver its Worker error callback before the independent
  three-second supervisor deadline. SIGTERM closed the process; no leak remained.
  Static inspection confirms no failure check or total bound in that wait.
- **Partial construction:** the second Worker constructor throws after one
  real scanner starts. Loading the baseline recorder directly from Git into
  memory reproduced generation 0 instead of a stop request. The assertion
  failed and the independently supervised process needed deadline cleanup.

The initial fixture mistakenly awaited an unref'ed worker without retaining a
ref; Node exited before the joined-exit assertion. That setup attempt is retained.
The corrected fixture keeps workers referenced through explicit joining. A
separate startup-initialization injection was stopped by the disk guard at
6,003,953,664 bytes free before its deadline; its Buffer.from override also
affected error formatting. It is limited evidence, not a clean startup-failure
baseline or timeout attribution. The comparison baseline is independently clean.

## Uncommitted fix and validation

Released WIP is confined to `tools/wasm-replay/record.js`,
`tools/wasm-replay/scan-worker.js` and `test/test-wasm-replay-progress.js`.
`owned-source.diff` preserves the exact patch; Git preserves its baseline.

The scanner publishes catchable initialization/comparison failure through the
existing control buffer's unused slot 2, requests peer stop and wakes the main
waiter. The recorder checks that failure before scans and within the existing
wait loop. Constructor failure stops workers already created. Finish always
requests stop, including inactive and throwing paths. An ordinary final-I/O
retry uses serial comparison; a scanner failure remains terminal.

The final focused JS suite passes on Node 20.20.2: inactive/failed finish,
initialization/compare exceptions, partial construction, explicit joined exits,
and successful parallel/serial byte identity for WARP, page hashes and final
memory with an actual host-byte difference. The existing diagnostic fixture
also passes. Each scanner case has a separate process deadline; no coordinator
thread performs an unbounded Atomics.wait. Final-I/O retry is checked for
completion, not claimed transactional or byte-identical after failure.

The full ordinary locked build was attempted once. Fresh in-lock forecast:
96,868,516 bytes; reserve 150,000,000 bytes; admission free 6,182,170,624 bytes.
Its independent 100 ms disk guard stopped the build at 6,009,196,544 bytes free
(threshold 6,010,000,000); native receipt reports SIGTERM and no leaks. The
build did **not** pass and was not retried. No source/test commit is authorized
by the focused pass alone. A later owner must inspect this WIP and complete
the full build with fresh admission before source publication.

## Limits and closure

Stop publication remains synchronous; production finish does not await a
Worker exit. Tests explicitly join real workers. Loader/bootstrap failure
before scanner control initialization, abrupt runtime termination and OOM are
not proven synchronously recoverable by this patch; event callbacks alone
cannot wake an already blocked main loop. No speculative timeout was added.
Failed-finish output/descriptor cleanup remains nontransactional.

Successful recording bytes, coverage, probes, FULL verification, guest state
and control deadlines are unchanged in the patch. No game, browser, emulator,
replay, timing benchmark, download, media/module/snapshot copy, Boat box,
deployment or child agent was used. The required build was attempted; no Wasm
ran. Owned process scopes and watchers are joined, temporary synthetic
outputs removed, evidence stays below 5 MB, and result.json is written last.
Box ID/state/expiry/create/delete/stop receipt are all null.
