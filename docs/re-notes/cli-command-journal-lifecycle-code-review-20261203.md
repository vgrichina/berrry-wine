# CLI command journal lifecycle code review, 2026-12-03

Found one reproducible integration defect: the ordinary missing pinned-module
preflight exits after reader READY without running journal retirement. Production
code and tracked tests remain unchanged. The reviewed implementation remains
released, tested **uncommitted WIP**, with its full build not admitted; this
review does not qualify it.

Evidence: `scratch/runs/20261203-cli-command-journal-lifecycle-code-review/`.
Read `source-pins.json`, `checks.json`, the two `*-native/receipt.json` files,
and the selected production seams in `*-seams.txt`. The starting Git identity
is in `initial.json`; `relevant-source.diff` archives the current tracked CLI
WIP. Untracked helper/test recovery patches remain in the implementation run
named below, with hashes verified in this review's recovery manifest.

## Finding: explicit preflight exit bypasses the new finalizer

`test/run.js:1828` awaits `progress.start()` before entering
`withCliFailureCleanup`. Its existing missing pinned-WASM branch at lines
1854–1858 logs the missing path and calls `process.exit(2)`. The journal close
at lines 14227–14230 is a Promise `finally` around `main()`. `process.exit`
does not reject or fulfill that promise: it terminates the process, including
the independent reader. Neither that finalizer nor the failure-cleanup wrapper
can run. The file can end with READY and no coverage-ended record even though
the triggering failure is an ordinary, detected CLI configuration error and
the main event loop is not blocked.

This is a diagnostic closure gap, not an ACK/guest execution defect or a leaked
OS process. It leaves the reader's last published coverage active. A consumer
must treat absent terminal metadata as incomplete; it cannot infer a command
stall or successful join. There were no command invocations in this preflight
reproduction.

The run-local `preflight.cjs` selects, verbatim from current `test/run.js`, the
new journal startup, the missing-pin guard, and the outer journal finalizer.
It uses the actual maintained helper, reader and failure-cleanup module. Only
unneeded CLI setup and the final error reporter are replaced by small authored
bindings; the pinned path is intentionally absent. This is a reachable
production guard, not an injected impossible worker or fabricated ACK error.
The complete CLI was not launched. No WASM was read, built, compiled or run.

`node scratch/runs/20261203-cli-command-journal-lifecycle-code-review/check.cjs`
ran two sequential native-supervised child scopes, each with a 10-second
runtime deadline, 15-second cleanup deadline, one-second grace, and disk guard:

| Scope | Selected behavior | Exit | Retained JSONL types | Native leak check |
|---|---|---:|---|---|
| `exit` | Actual missing-pin guard | 2 | `READY` only | false |
| `throw` | Authored rejected preflight, same startup/finalizer | 2 | `READY`, `coverage-ended` | false |

The control's last record has reason `shutdown` and `snapshot.terminal: true`.
Both children were explicitly joined by `supervise`; no timers, endpoints,
locks or child processes were retained. This demonstrates that ordinary Promise
failure reaches the new close path, while the actual explicit-exit branch
bypasses it. It is not a full-CLI end-to-end test or a timing/concurrency proof.
No additional runtime cases were run after confirming this finding.

**Exact repair scope for an implementer:** own the missing pinned-module guard
in `test/run.js` and one focused lifecycle regression in
`test/test-cli-command-progress.cjs`. Preserve exit status 2 while routing this
detected error through rejection so the existing outer finalizer can await
`commandProgress.close()`; alternatively reject this missing-pin preflight
before starting the journal. Keep the disabled protocol and failure diagnostics
compatible. No helper, reader, recorder, scanner, guest input or game fix is
established by this reproduction. Other explicit `process.exit` sites warrant
separate admission-path review, but were not exercised here and are not claimed
as additional reproduced defects. No repair was applied.

## Source review of identity and bounded publication

Reviewed all eleven existing focused groups in
`test/test-cli-command-progress.cjs`, without rerunning them. Their prior PASS
is the implementation worker's evidence, not a result of this task:
`scratch/runs/20261203-cli-command-ack-progress-implementation/result.json`.
Read the implementation note and relevant workflow/control documentation. Only
the integration surrounding startup, command queue/handler/waiters and close
was traced in `test/run.js`.

- `createJournal().admit` assigns lifetime tokens 1–32 under a fresh 128-bit
  nonce. Duplicate wire IDs do not merge. The UTF-8 roundtrip and byte-length
  checks reject rather than truncate oversized or invalid labels; 128-byte
  labels occupy exactly cell words 16–47. There is no truncated-ID join.
  Unlisted action names become `unknown`. Parsed stdin commands are ordinary
  JSON values, so reentrant getters during admission are not an established
  CLI path.
- `enqueue` captures a separate token in each Promise/ACK closure. Direct
  handler entry, return and throw surround the actual invocation. Promise
  resolution still adopts the returned value/thenable; `result-settled` occurs
  in its continuation. Waiter wrappers capture their own token and original
  method. The step install, N-batch completion and both actual reject sites
  retain that saved waiter, including when nested handler work intervenes.
  No ambient current-command variable is used. A nested enqueue or synchronous
  write callback executes on the same writer thread; it does not create
  simultaneous writers. No new nested-call runtime control was run after the
  lifecycle finding.
- Response encoding uses the same command ID as the existing disabled reply
  path. A write callback is tied to that invocation, independent of subsequent
  admission. Write return, callback completion and client matching/parsing are
  different facts. A synchronous callback may precede write-return. There is
  no client ACK receipt or recorder join in this implementation. Synthetic
  callback receipts do not prove external delivery, guest success or a game
  cause. Independent reader observations remain **UNCORRELATED**.
- The layout is 16 header words + 32 cells of 64 words + 128 ring entries of
  8 words = 12,352 bytes. Cell milestones survive ring replacement; ring slots
  use `(sequence-1)%128`, and `overwritten` counts discarded transition
  history. Sequence and suppression saturation prevent wrap/recycled tokens.
  Enter/complete/throw bits are historical receipts; per-event status retains
  only the latest status, not a complete event history.
- Each cell/slot is invalidated, updated and published through Atomics; readers
  compare guards before and after the copied fields. Nonrecycled sequence
  guards avoid replacement ABA within the writer's lifetime. ID bytes are
  written once before their first publication. Count can become visible before
  the initial queued guard; that cut reports unavailable. Identity, ring and
  header snapshots are not one transaction: an identity may be newer than the
  initially sampled global sequence. None of these guarantees prove when a
  reader event loop ran, or establish concurrent multiwriter correctness.

## Reader and close limitations

`read()` validates version, SAB type and exact allocation size. It does not
validate every header/cell enum, nonce, count or label length. Malformed contents
can yield undefined labels, omitted cells or a thrown range error; there is no
supported guarantee of a coherent snapshot from arbitrary corrupted memory.
This is not established as reachable from JSON command data: only the
maintained writer and reader receive this process-local descriptor. A wrong
descriptor is rejected; a retained valid descriptor keeps its old nonce/state
and cannot attach itself to a newly created journal. No runtime corruption or
stale-descriptor injection was performed or represented as a CLI defect.

The reader exclusively creates its output file, limits samples with a 64-KiB
terminal reserve, removes transitions from its final snapshot, and closes on
shutdown/expiry/output cap/failure. Fixed cells, ID bounds and fixed enum fields
bound ordinary serialized records. Partial I/O failure or forced termination
can still leave incomplete JSONL; the file itself is not a durability receipt.
The READY record precedes the posted READY message. Main startup listens for
READY/error/exit and a five-second timeout; termination then has a bounded
join. After READY, an error/exit marks diagnostics unavailable without settling
a command. A READY followed immediately by expiry/exit can legitimately return
a journal whose coverage has already ended. This timing is distinct from
shared-memory ordering. These paths were source-reviewed; their existing
focused controls were not repeated or promoted to exhaustive race coverage.

On an ordinary fulfilled/rejected main Promise, the new outer finalizer calls
`close()`, which sets terminal, posts stop, waits one second, and if needed
requests termination with a further one-second join bound. `join-deadline`
never proves a closed file. A file's final snapshot can still say retirement
`requested`: only main can record a joined worker after that worker exits.
Expiry may precede close, and late callback milestones can update retained
shared state after file coverage ends. Neither absence of those milestones nor
a READY-only file proves blocked execution. The reproduced explicit-exit path
above is an additional avoidable bypass, separate from unavoidable OS kill or
permanent main-thread block.

This review stopped at one finite lifecycle finding. It supplies no clean bill
for untested interleavings, arbitrary malformed shared memory, OS/storage
failures, or complete CLI/game shutdown. No full suite, build admission,
build/WASM/emulator/browser/replay/performance/Boat run, downloads, source or
tracked-test edits, cleanup mutations, workers, scanner rework, or recorder
correlation assumption occurred. GTA2 ctl10 attribution remains UNKNOWN. The
retained rejected-deletion temporary path was not accessed. No Boat box was
created: ID/state/expiry/create/delete/stop receipt are all null.
