# Pending native QueueUserAPC snapshot, 5736

This is Windows 98 emulator guest APC/wait compatibility work. The independent
MiniPe guest uses public imports; no installed game, host input, Wine reference,
network target or security experiment is involved.

The single actual native CPUWorker is public TID2. It parks in an owned,
unsignaled manual-reset event's nonalertable WaitForSingleObject. A passive
scheduler observer recognizes the parked native record (no cooperative instance)
and releases the guest's ready event through SetEvent. Primary uses a valid
DuplicateHandle alias to QueueUserAPC with DWORD 0x5736abcd. Notification
publication is observed with pending=true and the existing 12-byte parked frame.
The ordinary scheduler acknowledges that notification through the native
nonalertable preflight without delivery. At bounded batch 16+16, the live WRKR,
unchanged nonalertable logical wait, single shared TID2 APC node and callback
count zero are saved. The saved scheduler notification flag is **false**: the
pending guest APC and the acknowledged scheduler wake are distinct states.
This task does not claim capture of an unacknowledged true wake flag.

Primary later calls SetEvent. The original nonalertable wait returns OBJECT_0
without invoking the callback. A distinct unsignaled probe's later alertable
WaitForSingleObjectEx returns WAIT_IO_COMPLETION, with exactly one callback,
public TID2, the exact DWORD, a balanced stdcall frame and intact stack sentinel.
The probe remains TIMEOUT. Subsequent public SetEvent and alertable wait yield
OBJECT_0 without duplication. ExitThread returns 0x57360002, GetExitCodeThread
observes it, every owned reference closes through CloseHandle, and primary
exits 37. The same saved PE/module and continuation run in a fresh process only
after the original's actual Worker exits, terminate promises join, both outer
pipes reach EOF and pinned process identities disappear.

Both serial and actual parallel modes pass. No production fix or source
reversion was warranted. All restored main and actual Worker mutable globals,
Worker JS state, complete logical thread state and public suffix agree. Every
physical memory word is compared without changing either image. The retained
raw differences are finite native wait-entry SHA words in THREAD_RPC, verified
against the exact observed messages, plus one MAIL increment from the extra
read-only adopted Worker SNAP observation. Physical registrations and module-local
endpoint counters are retained separately; endpointSequence is not serialized.
No physical identity equality or inequality is forced, and no optional
callExport metadata is treated as a credential contract.

Six independently checksummed snapshot controls produce public guest FAIL/254:
omission, duplicate, wrong target, wrong data, damaged saved wait continuation,
and premature nonalertable callback state. They change retained container data,
not the runtime APC inbox, scheduler or callback implementation. The positive
probe uses timeout zero so omission fails promptly at alertable entry.

Evidence: `scratch/runs/native-apc-snapshot-20261214T5736/`. Initial harness
checkpoint/decoder/assertion scopes and the admission-only 75 are retained;
they are not production regressions. Native-supervise receipts describe sampled
process-group custody, not a complete fork census. CI, Windows parity and
performance are not established. Remote box ID/state/expiry/stop receipt are null.

Validation completed: serial and parallel positive captures/restores, six
checksummed controls in each mode, 21 focused regressions (including the two
5732 positive modes without their controls), and Node24 PATH locked full build.
Final-source parallel positives completed before a control admission-only WAIT75.
A separate control attempt correctly rejected a different --exe fingerprint;
its closed scope is preserved. Fresh controls using the original identical
executable path passed under actual parallel execution. No deadline was extended.
