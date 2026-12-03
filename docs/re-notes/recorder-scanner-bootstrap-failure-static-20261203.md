# Recorder scanner bootstrap failure: static contract, 2026-12-03

**The released WIP does not cover failure before worker control attachment.
A synchronous recorder scan can remain parked if that worker never increments
done or publishes failure and the parent has not serviced its error/exit event.**
This is a source-supported reachable failure schedule, not a new runtime
reproduction or attribution of the earlier GTA2 timeout. The smallest proposed
repair is a bounded shared startup-ready handshake before any scan generation.
No production/test code was changed, built or executed in this assignment.

Evidence: `scratch/runs/20261203-recorder-scanner-bootstrap-failure-static/`.
`identity.json` pins the inputs and prior receipts; `relevant-source.diff`
preserves the relevant uncommitted patch against the Git baseline below.
This is Windows 98 emulator recording-tool reliability work.

## Exact source under review

Read-time HEAD: `94feee5e7a5943ede53719d2c907917a767a86c5`, branch `main`.
Line references below describe the **working files**, not HEAD's older code.
The three released files match both prior workers' sourceWip hashes and their
`owned-source.diff` byte for byte (diff SHA-256
`a838f2a04946f23ace54784047c1072ae74db22cbc50f7748916d5a691371f04`).

| Working path | SHA-256 |
| --- | --- |
| `tools/wasm-replay/record.js` | `5700e33495be839cf3f329a48eb7e37cd8994404542df6f13aaa1df2c3574289` |
| `tools/wasm-replay/scan-worker.js` | `fe83ba1b709e133ba0ca426ae4dbbebd8ba1166fff862f3b8b8da017ba5b306c` |
| `test/test-wasm-replay-progress.js` | `82bfbe1bcaaf1e9ae76d8d9d5e6a1a61e82ec1ee3a8a54c7bbff06ce76fa1051` |

Their HEAD Git blobs, in the same order, are
`04b10971ed8b772a98bc1852cdf91c970d4520d4`,
`079463e8ea51079875dafbbd827a6cb1b8168274`, and
`298e690e62f1c01821777ba65ca2f5dea221f8a6`.
`identity.json` also records their baseline SHA-256 values. Git plus the
retained diff recovers these exact reviewed sources; no tree snapshot is needed.

## Ordering before a worker can publish failure

1. In `tools/wasm-replay/record.js:269-272`, the parent creates its memory view,
   allocates shared shadow memory and creates its shadow view. These happen
   before any scanner exists; a synchronous exception here cannot strand a
   scanner wait. The same applies to requiring Worker, allocating `ctlBuf`,
   attaching the parent control view, assigning progress metadata and attaching
   flags at `record.js:289-296`, all before the constructor loop.
2. The parent starts each scanner at `record.js:301-302`, passing the real shared
   `ctlBuf` in workerData. Synchronous constructor failure is already handled by
   `record.js:317-320`. Successful construction establishes neither readiness
   nor completion of worker JavaScript. Parent error/exit listeners and unref
   are installed at `record.js:306-315`; no readiness barrier follows the loop.
3. Before any scanner source statement executes, Node must bootstrap the
   worker, make workerData available, resolve/read the entry file and compile
   it. Entry loading/syntax errors are outside that file's own try block. This
   list identifies phases, not an asserted Node-internal instruction ordering
   or a demonstrated failure in this installation.
4. In `tools/wasm-replay/scan-worker.js:9`, the scanner requires
   `worker_threads` and retrieves workerData. Line 10 destructures **all** data
   fields before attaching control; line 11 constructs `Int32Array(ctlBuf,0,4)`.
   The variable `ctl` only becomes usable after this construction succeeds.
   None of lines 9-11 is inside the try beginning on line 12. A missing or
   malformed workerData/control buffer is therefore unprotected, although the
   current parent normally supplies the valid object and buffer. The source
   does not establish that ordinary valid inputs will throw at these steps.
5. Buffer view creation at `scan-worker.js:13`, flags at line 14, generation
   initialization at line 15, and the wait/compare loop at lines 16-25 are
   protected. Their catch publishes `ctl[2]=1`, then generation -1 and notifies
   generation/done at lines 31-34. This is the existing post-attachment fix.
   Control memory exists in the parent earlier; that does not make it usable
   by a worker whose bootstrap never reaches line 11.

Moving `try` up a few lines cannot make an unavailable `ctl` publish an error.
Checking the entry file in the parent cannot prove the worker subsequently
loaded or attached it. A Worker `online` event or parent timer also needs the
parent event loop; none is a synchronous readiness proof.

## Why the current wait can remain parked

`record.js:335-338` checks shared failure, and lines 355-357 reset done,
advance generation and wake scanners. Lines 359-367 then repeatedly check
failure, read done, and wait for exactly `workers.length` completions. The
1000 ms argument to `Atomics.wait` at line 366 bounds **one sleep**, not the
loop. There is no total deadline, startup-ready field or worker-liveness
condition. Timing out returns directly to this same synchronous JavaScript.

An admissible schedule is: create returns with all Worker constructors having
succeeded; main enters its first parallel scan without yielding; one scanner
fails loading the entry or at lines 9-11; surviving scanners increment done,
but it remains below the original worker count; `ctl[2]` remains zero because
the failed scanner never reached the publisher. The queued parent callback at
`record.js:306-313` cannot run until main returns to its event loop. Repeated
one-second wakeups never return there. `wk.unref()` changes process liveness,
not the done count or callback delivery. Finish's finally at
`record.js:747-750` cannot execute while the nested scan never returns/throws.

If the parent services an error before scanning, its callback can publish
failure and the existing shared check throws. Thus parking is conditional on
ordering, not guaranteed for every startup failure. External process death
can end the scope but is not recorder error completion. No new runtime result
establishes how often this schedule occurs, or whether the earlier GTA2
failure took it.

## Smallest proposed code and test change (not implemented)

Use the unused fourth control word `ctl[3]` as a monotonic startup-ready count.
Keep `ctl[1]` exclusively the per-generation done count and `ctl[2]` sticky
failure. This needs only the two scanner source files and the existing focused
test; no new worker launcher, message round trip or control allocation.

1. Parent allocates valid shared control before launching workers, as today.
   Start one monotonic **total startup deadline** before launching the pool.
   A concrete proposed policy is `scanStartupTimeoutMs=5000`, validated finite
   and positive, with a shorter override for focused tests. This is an
   unmeasured policy proposal, not a claim that five seconds is sufficient on
   every host. Reject invalid/infinite values; do not renew the deadline on
   notifications, partial readiness or spurious wakeups.
2. Worker attaches control as early as feasible, then enters the protected
   initialization. After both memory views, flags and generation state are
   ready (currently just after line 15), it checks stop/failure, increments
   ready exactly once, and notifies `ctl[3]`. It then enters its existing
   generation loop. It must not publish readiness before initialization or
   manufacture a done completion on failure. A late worker sees the parent's
   -1 stop and exits without comparing or clearing failure.
3. Inside the parent's existing construction try/catch, after the last
   constructor and **before returning create or advancing any generation**,
   synchronously await `ready===nThreads`. Each iteration checks sticky
   failure, remaining monotonic time and the ready count. Wait on `ctl[3]`
   with at most the remaining budget, then recheck; do not use setTimeout.
   The ordering is essential: a worker must still see generation zero when
   it publishes ready. Otherwise its initial `gen=0` can miss a prepublished
   first generation if the protocol is changed incorrectly.
4. For catchable attached initialization failures, publish sticky failure
   **before** stop and notify ready as well as generation/done. Main must
   check failure again when accepting full readiness. For failures before
   control attachment, no worker publication is possible: when the deadline
   expires, the **parent** synchronously publishes sticky failure, stop -1
   and wakes ready/generation/done, then throws a bootstrap-specific error.
   Route through constructor cleanup, closing the recorder fd and requesting
   stop for any successfully created peers. Keep failure terminal; never
   reset it or fall back to serial after this error. Parent error callbacks
   remain supplementary. This is bounded failure **publication**, with no
   promise of synchronous Worker joining.

The parent deadline is the necessary extra mechanism for the pre-attachment
case. A trusted bootstrap wrapper that attaches control before requiring the
scanner could catch scanner load/parse errors sooner, but can itself fail
before attachment; it cannot replace the bound. Such a wrapper is unnecessary
for the minimal handshake proposal above.

Extend `test/test-wasm-replay-progress.js:113-197` in a future implementation
task with a separate pre-attachment case: successfully construct one Worker
whose entry fails before reading/attaching control, leave the recorder child
on the same synchronous call stack, and require it to throw its startup error
without an intervening parent callback. Assert sticky failure, ready below
pool size, generation -1, no scan dispatched, and finite peer exit/join.
Retain an **independent parent process watchdog**, longer than the configured
internal startup budget, so a regression is a failed finite child test rather
than a parked suite. Add a no-ready/early-exit variant and a delayed successful
ready variant to prove absence of READY is bounded and first generation is
not lost. In the failure fixture, handle expected Worker error events while
joining; the current join promise rejects on error at line 127. Preserve the
existing successful serial/parallel byte-identity and post-attachment checks.
These are test specifications only; no fixture was run here.

## Existing evidence and limits

The [shutdown review](recorder-scanner-failure-shutdown-review-20261203.md)
published in `b0f427ce3cced8714787e6697ce65b9319471ac8` already covers
comparison throw, partial construction and finish final-I/O failures. Those
reviews were not repeated. Its 48 retained artifact pins verified against
the finish worker's `identity.json`.

The current startup fixture replaces Buffer.from at
`test/test-wasm-replay-progress.js:119-123`, so the injected exception occurs
at `scan-worker.js:13`, **after** control attachment and inside try.
Historical `focused-final.log`/`focused-final-native/receipt.json` record the
prior Node 20 pass; they cannot prove the pre-attachment case. The earlier
`startup.events.jsonl` and `startup-native/receipt.json` show entry to finish
and a disk-guard SIGTERM at 6,003,953,664 bytes free, not clean bootstrap
recovery. Its fixture also affected error formatting, as already disclosed.

The [finish note](recorder-scanner-failure-finish-20261203.md), published in
`f0f70cc1d2abf044967318bc83b38dc5f6787fbb`, and its result/receipts record a
fresh focused disk stop and failed build admission; no full build ran in that
task. Source publication remains undone. This assignment publishes only this
note and preserves all three released WIP files unchanged.

The proposed startup handshake does not bound a worker dying/hanging **after
ready**, OS scheduling pauses, a blocking Worker constructor, process-wide
OOM, or arbitrary hangs inside comparison. Those require a separate total
per-scan bound or independent supervisor; no such recovery is proved here.
A deadline is an algorithmic bound on waits when the parent gets CPU, not a
hard real-time guarantee. Production stop requests do not prove joined worker
exit, descriptor/output handling remains nontransactional, and no new runtime
or performance claim follows from this static review.

No worker/test/game/browser/build/replay, Boat box, download, binary/module/
snapshot copy, guest write, forced call, cleanup mutation or deployment was
performed. Box ID/state/expiry/create/delete/stop receipt are all null. Evidence
is capped at 1 MB; result.json is sealed last with hash readbacks. Free disk
checks gate dependent work at the 6,000,000,000-byte floor; they are discrete
observations, not a guarantee about concurrent writers between observations.
