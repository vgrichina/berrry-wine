# GuestRPC clock observation review, 2026-12-03

No concrete correctness defect reproduced in
`38c4feff54850a2f508ad2ca05f4d27b6eb66800`. No source or tracked test changes.
This is Windows 98 emulator diagnostic compatibility review, with authored
synthetic JavaScript only. The prior c295975 hidden/frozen lifecycle repairs
were not modified or reinvestigated. No gameplay or performance conclusion.

## Reviewed boundaries

- `lib/guest-rpc.js`: `get_ticks` keeps one existing tick load, then copies
  that signed i32 into the diagnostic. `publish` coerces once for the store
  and record; input-only publication adds none. `serveClockAdvance` preserves
  its request-status guard, conversion/fallback, store, result and wake order.
  The new record is between store and response, without another tick read.
- Timestamp failures are contained by the existing recorder's `try/catch`.
  The focused failure control proves ordinary publication still stores and
  `get_ticks` still returns its tick when `performance.now` throws. Failed
  read records consume budget. Explicit advance uses the same recorder
  containment, checked by source inspection; the maintained failure control
  does not inject a timestamp failure specifically during explicit advance.
  Header operations in `clockRead` are outside that catch, but operate on
  fixed valid indices of a validated, non-detachable SharedArrayBuffer.
  No production exception from those operations was reproduced; this review
  makes no claim about replaced Atomics methods or externally corrupted rings.
- With diagnostics disabled, no recorder is constructed and the new
  load/store paths do not call performance. The maintained disabled control
  constructs broker/link/imports under throwing SharedArrayBuffer and
  performance replacements and exercises publication, reading and advancement.
  This proves no diagnostic buffer/timestamp use along those paths, not zero
  allocations throughout ordinary RPC construction or dispatch.
- The read budget is stored in shared header word 3, independent of record
  sequence and ring overwrite. It reaches capacity (at most 4096) and stops;
  observed reads stop at 2147483646 in word 2. Subsequent reads neither
  timestamp nor replenish the budget. The saturation control seeds the cap;
  it does not execute billions of reads. Sequence exhaustion leaves existing
  recorder error/loss behavior; it does not grant another read budget.
- `lib/guest-thread-host.js`: explicit advancement records the receiving
  link's endpoint identity, not echoed metadata. Owner stop retires broker
  observation before teardown. Retirement prevents new diagnostic records,
  not stale callers' existing guest-memory writes. A fresh owner over the
  same guest memory allocates a fresh broker ring; fresh endpoint rings have
  fresh read budgets. Worker retirement still requires its ordinary join.
- `WorkerLink` passes the existing buffer/capacity descriptor;
  `guest-worker.js` reconstructs it with `createTimingRecorder`. Reconstruction
  preserves shared header counters and records, while `scope` is local to the
  recorder object. The actual Worker sets scope at slice entry and clears it
  on exit/error. The synthetic descriptor control supplies scope 42 and
  proves it reaches read records; it does not run an actual Worker.

## Snapshot and interpretation limits

`timingSnapshot()` copies each ring separately. Its endpoint/slot and function
names give context, and read records retain existing slice scope. It is not a
coherent cut of producer, consumer and counters. Ring generation checks can
reject overwritten slots; missing entries and error counts cannot identify a
publication consumed by a read. Equal ticks and timestamp proximity never
authenticate a join: every clock record remains explicitly `uncorrelated`.

The diagnostic SharedArrayBuffers are separate from guest memory. Inspection
of Worker `snapshotSave`/`snapshotAdopt` found no serialization or restoration
of typed-timing rings, read budgets or scope. A saved guest tick therefore
does not carry a durable diagnostic publication identity. Fresh runtime
owners get fresh diagnostic state; these observations do not establish
continuity across a guest snapshot restore. No snapshot was instantiated or
restored in this review.

Initial-only bounded sampling, failed attempts, ring overwrite, counter
saturation and separate live snapshots are deliberate coverage limits. This
review supplies no browser cadence, publication age, causal read/store join,
Heroes III scheduling, audio, FPS or performance result. Cooperative direct
readers and the Node CPU-service override remain outside coverage.

## Validation and publication

Existing synthetic suites passed: 14 typed service/clock timing groups,
GuestRPC import-throw controls, 21 error-observer checks and 51 inert bootstrap
cleanup checks. No new tests were added. Source hashes are retained with
logs in `scratch/runs/20261203-clock-observation-lifecycle-code-review/`.
Only this note is committed. No full build was run: there is no code change,
and recovery worker3224509 owns disk cleanup while free space remains below
the required 8 GB build threshold. No browser/emulator/WASM instance,
replay, timing experiment, download, media copy, Boat box or child worker.
Box ID/state/expiry/create/delete/stop receipt are all null. `result.json`,
written last, records actual publication and resource limits.
