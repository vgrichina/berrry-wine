# Cooperative I/O mock re-entry failure — 2026-12-04

Run: `20261204-refill-0933-mdk2-io-wait-cooperation`.
This is emulator compatibility engineering for cooperative game file reads.
The retained `re-entered thread must get its steps` failure (actual 0,
expected 1) is a mock setup defect, not evidence of a scheduler defect.
No production code or original MDK2 runtime was changed or executed.

The [public lock/read handoff note](mdk2-public-lock-read-handoff-20261204.md)
retains the original failure. A fresh diagnostic reproduces it unchanged:
the first two slices leave `ioFill` in flight and `_dllAttachOperation` present;
the completion slice consumes `ioFillDone`, clears the yield, and completes
the empty attach operation. It reports `threadsRun: 1, blocks: 0`, sets
`_dllAttachNotified: true`, and never calls the mock's `run` function.
The assertion counts calls to that function, rather than scheduler operations.

Current `ThreadManager._notifyThreadAttach` creates the notification when the
record has not been notified. `runSlice` advances `_dllAttachOperation` instead
of calling `e.run` in that turn; `beginDllThreadNotification` completes an empty
DLL list without executing guest blocks. The I/O completion branch itself
correctly clears the yield and falls through. There is no reason to change
that scheduling policy to satisfy a hand-inserted thread record.

The smallest fix marks the cooperative mock `_dllAttachNotified: true`.
It models a thread already inside ReadFile, whose attach notification has
necessarily preceded that call. The original exact one-call expectation stays.
Additional assertions require no guest run during an in-flight fill, exactly
one resumed scheduled operation, active state, consumed completion, and a
second immediate retry for a retired request without starting another fill.
Peer request isolation remains asserted in both backends. No Windows timing,
fairness or maximum-poll oracle is introduced.

Focused checks:

- `test/test-io-wait-threads.js`: both backend stand-ins pass after the fix.
- `test/test-main-io-wait.js` and `test/test-snapshot-io-fill.js`: pass.
- Unchanged `test/test-public-lock-read-handoff.js`: four public x86 cases
  pass (both modules, SleepEx 0/10), preserving recursive exclusion, exact
  seven-byte read, publication order and cleanup.
- Additional unchanged `test/test-nested-wait-io-park.js` fails its final
  `runs === 1` assertion (actual 0). Its manually inserted record likewise
  lacks the attach-notified flag. This separate harness is left unchanged;
  its failed finite process scope is closed and the failure retained.

Reproduce the changed test with `node test/test-io-wait-threads.js`.
The mandatory locked full build and a fresh final public fixture check are
recorded in the run evidence. The original public fixture is unchanged.
Original MDK2 startup/gameplay remains UNKNOWN.

Evidence includes the unchanged failing diagnostic, exact relevant Git diff,
owned new-file patch, test/build logs, module hashes and finite supervision
receipts. No game binaries, source trees or media were copied. No Boat box,
browser route, worker, Wine reference or deployment was used; final box
ID/state/expiry/create/stop receipt are null.
