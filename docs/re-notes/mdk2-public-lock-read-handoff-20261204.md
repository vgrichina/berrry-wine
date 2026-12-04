# Public recursive lock / read / completion fixture — 2026-12-04

The tiny authored x86 integration fixture passes the emulator contract on both
shipped WASM variants with `SleepEx(0,TRUE)` and `SleepEx(10,TRUE)` polling.
No production defect was demonstrated and no emulator repair was made.
The original MDK2's legitimate waiting versus emulator defect remains **UNKNOWN**.
This is original game compatibility engineering on emulated Windows threads
and memory; no original game bytes, input capture, disassembly or game route ran.

Run: `20261204-mdk2-public-lock-read-handoff`, evidence in
`scratch/runs/20261204-mdk2-public-lock-read-handoff/`.
Reproduce after `flock /tmp/wine-build.lock bash tools/build.sh`:
`node test/test-public-lock-read-handoff.js` (take an available emulator slot).

## Coverage check and scope

The prior [static note](mdk2-archive-poll-synchronization-20261204.md),
`docs/messages.md`, threading design and CLI scheduling guidance were read.
`test-critical-section-threading.js` calls exported helpers and includes heavy
Worker loops; it is not this public integration and those loops were not run.
`test-thread-resource-sync.js` tests PE resources. `test-io-wait-threads.js`
uses scheduler stand-ins; `test-worker-resource-read.js` dispatches APIs through
test exports; `test-readfile-native-retry.js` tests public read continuations
without the recursive-lock/publication handoff. `test-mm-timer-handoff.js`
tests timer callbacks/lock contention, without this read and separate completion.
No equivalent combined public fixture was found.

The new test uses the existing `MiniPe` assembler and production cooperative
`ThreadManager` instance harness. All tested Win32 operations traverse real PE
imports and the shipped decoder/dispatch/handlers. No test-only WAT export,
production instrumentation or replacement lock/scheduler is added. A seven-byte
in-memory synthetic VFS file contains `00 81 7f 22 fe 13 a5`.

## Assertions

- Main initializes and recursively enters one section twice, queues a request,
  and starts a guest ThreadProc through public `CreateThread`.
- Worker clears request before attempting entry. While main owns recursion two,
  the real scheduler parks it at the resolved public EnterCriticalSection thunk
  with its original argument/return frame. Another scheduled retry preserves
  EIP/ESP and cannot read or publish. Main leaves once; owner remains main,
  recursion stays one, and another worker slice still cannot pass.
- Main's final leave permits worker entry exactly once. Worker reads the exact
  seven bytes/count with BOOL success under the same section; nine suffix guard
  bytes remain untouched. A finite SleepEx(0,TRUE) under worker ownership makes
  the read-before-release boundary observable with completion still zero.
- Worker leaves, records free lock state `lock=-1, recursion=0, owner=0`, then
  separately publishes completion. Main's public alertable polling observes it.
  Guest sequence counters establish read, leave, completion, observation order
  `1,2,3,4`; request-zero alone is never treated as completion.
- The parked import frame is consumed exactly once, ReadFile restores the
  ThreadProc stack, and main/worker ESP and EBX/ESI/EDI/EBP are preserved.
  SleepEx returns zero separately from the completion word and byte count.
- Public zero-time wait joins actual ThreadProc retirement (exit code `0x42`),
  then CloseHandle and DeleteCriticalSection run. The ordinary scheduler's
  reclamation frees the thread stack, with no live threads or file handle and
  zero worker bad-leaves/forced steals.

The host deliberately schedules the finite contention checkpoints. Execution
guards bound fixture cleanup; neither their counts nor the manual guest clock
assert a Win32 fairness guarantee, wall-clock deadline or maximum poll count.
This covers cooperative scheduling only, not OS Worker concurrency, lazy I/O,
APCs or original MDK2 startup/gameplay.

## Verification and closeout

Mandatory locked full build and the focused fixture pass (four cases: two
modules × two SleepEx values). Initial fixture-authoring failures are retained:
explicit main entry setup was needed; scheduler-handled critical-section parks
are observed via the existing park counter/thunk because runSlice clears yield;
the harness uses the ordinary context CloseHandle adapter rather than an
incorrect test adapter treating thread handles as sync slots. These were test
setup corrections, not production defects.

An additional existing `node test/test-io-wait-threads.js` check passed its
Worker stand-in arm but failed its cooperative stand-in assertion
`the re-entered thread must get its steps` (actual 0, expected 1). The test
and production scheduler were unchanged by this task; no cause or repair is
claimed. This separate failure does not invalidate the new real-x86 fixture's
four passing cases and is retained in `io-wait-regression.log`.

Exact relevant Git diff, owned new-file patches, build log/facts, module hashes,
tested modules and finite supervisor receipts are retained. Foreign WIP remains
untouched. No workers, game/browser route, Wine reference, deployment or Boat
box was used; final box ID/state/expiry/create/stop receipt are null. Claims and
the board watcher are released before `result.json` is written last.
