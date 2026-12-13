# CreateProcess A/W suspended primary threads (5280)

This repairs initial primary-thread suspension in the production browser child
launch path. It is authored public Windows API compatibility work: no original
game, private guest, real OS process target, Wine reference or Windows reference
run was used. OpenProcess(childPID) and cross-process named-event compatibility
from 5272 are not repaired or qualified by this task. Its named-event test remains
RED/outside this assignment; the local marker events here are never used as a
parent/child synchronization dependency.

Microsoft documents [CREATE_SUSPENDED](https://learn.microsoft.com/en-us/windows/win32/procthread/process-creation-flags)
and the [suspend-count model](https://learn.microsoft.com/en-us/windows/win32/procthread/suspending-thread-execution):
the initial primary count is one, execution requires count zero, and
[ResumeThread](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-resumethread)
reports the previous count. This is a qualification of the paths below, not a
claim of native Windows 98 parity or a new general access/ACL policy.

## Independent failure and repair

Evidence is ignored in
`scratch/runs/createprocess-aw-suspended-primary-contract-20261213T5280/`.
Before production edits, `baseline/` ran independent parent/child PEs through
ordinary Chromium `launchApp`, the real child shell launch and actual Workers.
The child reached its entry and ExitThread(37) before the parent's first resume.
The parent's public GetExitCodeProcess returned 37 where STILL_ACTIVE (259) was
required. The scope was stopped and closed; its endpoints were not reused.

CreateProcessA discarded dwCreationFlags on its pipe/host spawn path; W delegates
to that path. The newly published child primary record had no initial count.
Child init also copied its fresh default main-thread state over that durable
record. Setting a count only at spawn would therefore lose an early parent
SuspendThread/ResumeThread operation during asynchronous boot. Finally, the
Worker main scheduler did not check remote primary suspension.

The narrow implementation:

* Transports dwCreationFlags through CreateProcessA, pipe_create_process,
  pipe_spawn_child and process_spawn. ShellExecuteEx passes zero. A requested
  suspended launch uses the existing real browser child path even without the
  optional app spawnProcesses preference; flag-zero selection is unchanged.
* Publishes count one and process/primary handles plus PID/TID synchronously.
  Child init binds the same main-thread object while preserving its current
  count, including parent operations made before init completes.
* Allows PE image/TLS-data mapping, then parks one startup continuation before
  DLL/TLS initializer or guest-entry execution. load_pe itself executes no guest
  callback. loadDlls has the same admission gate. No guest initialization runs
  merely to announce readiness, and no raw-entry RET meaning is invented.
* ResumeThread wakes the parked continuation only on the one-to-zero transition.
  The ordinary main Worker scheduler also admits no main slice while remotely
  suspended. Existing self-suspension, secondary scheduling and explicit main
  ExitThread completion remain in place; a parked result is not an exit result.
* Stop wakes startup before ordinary retirement; launch cancellation uses that
  same Stop path. Termination before init cannot resurrect the published child
  as a new process identity. Existing E4/E5 completed-object retention remains.

`fixed-first/` exposed a second concrete prerequisite through public APIs:
DuplicateHandle(primary E5) returned the same numeric handle, so closing the
source invalidated the supposed duplicate. A dedicated browser import now issues
independent aliases of this child-primary record in the existing parent table.
Only same-process DUPLICATE_SAME_ACCESS (optionally CLOSE_SOURCE) is qualified;
unsupported cross-process/access-bearing issuance returns an error rather than
guessing rights. Closed issued primary aliases cannot fall through as unrelated
generic handles. Other duplicate kinds retain their existing path. No shared
CloseHandle branch, process issuer or event namespace was redesigned.

The public closed-primary control also exposed SuspendThread's private
self-suspend tag masking FFFFFFFF into 7FFFFFFF and yielding. The handler now
preserves the failure value and excludes it from the self-suspend tag case.

## Qualification

The authored helper uses CreateProcessA/W, DuplicateHandle, public sleeps,
SuspendThread/ResumeThread, WaitForSingleObject, GetExitCodeProcess and
GetExitCodeThread. Parent and child execute as ordinary browser Workers. Test
observers record literal markers and lifecycle receipts; they never release or
suspend the guest. The initial public sleeps are finite and unchanged between
baseline and candidate. Marker events are immediately closed, with no child
event opened or waited upon by the parent.

The A/W matrix covers flags zero and four and completed literal codes 37, 259
and 0xfedcba98. Before resume, both public objects report 259 and WAIT_TIMEOUT;
after resume, both signal and retain their exact completed DWORD, including
completed 259. Canonical primary closure, independent alias duplication and
CLOSE_SOURCE, invalid closed-handle suspension/resumption, nested counts,
repeated zero-count resume, early resume before init and a later remote
re-suspension are covered. Entry is admitted exactly once.

Controls cover TerminateProcess during suspended startup (including early
termination), ordinary Stop and launch Cancel while parked, a real imported
authored DLL's process-attach DllMain, and a suspended secondary thread whose
primary exits first. Main TID 1 and secondary TID 2 are checked by guest APIs.
The primary's completed code remains 37 while its live sibling keeps the process
at 259; the final sibling supplies process completion. Closing the process
handle leaves the primary's completed code queryable. Every browser case joins
Worker retirement and memory release, checks late replies cannot complete a
retired root, closes Chromium with code zero, and removes its owned profile.

The fixture load gate explicitly checks checkLoadPeEntry(e.load_pe(n)); it does
not execute the mapped guest. Browser observer-on/off public literals are
compared. Exact process_spawn function reversion and count-zero, init-count
reset, missing initializer gate and same-handle duplication mutations are served
only to fresh bounded browser scopes and must independently restore a public
failure. No source reversion is applied to the shared worktree.

Existing 5232 main/sibling, cancel and child-259 parent-wait browser checks and
5252's actual TIDs 1..16 matrix are retained controls. Focused child object,
thread priority, return sentinel/reference, query DWORD transport, main exit,
Stop, retirement, stack/heap, RPC reuse, public handoff and provenance checks
accompany the full Node 24.18.1 locked build and LoadPE caller gate. Exact
commands, pass/fail records and closure receipts are in the run.

Earlier build attempts are retained as failures, including own producer-review
updates and separately owned OpenEventW export/snapshot-coverage WIP. During the
final manager-only publication window, the snapshot gate correctly rejected the
other owner's two now-stale coverage rows; that owner temporarily removed only
their rows. No checker was weakened. The final window's locked full build and
23 focused checks pass. The final browser suite uses the separately retained
`publication.wasm` and matching facts; the earlier matrix/focused module remains
retained independently. Both include physical shared WIP, with exact pins.

Reproduce using Node 24, finite native-supervise custody and weighted
nonblocking emulator locks (two slots for parent/child or two memories):

```
EVIDENCE_DIR=<owned-output> node test/test-createprocess-suspended-browser.cjs
EVIDENCE_DIR=<owned-output> node test/test-createprocess-suspended-browser.cjs --off
node test/test-createprocess-suspended-loadpe.cjs
flock /tmp/wine-build.lock bash tools/build.sh
node tools/check-load-pe-callers.js
```

No retained run is a tracked-test dependency. Tests regenerate their own PEs.
The shared physical build includes other owners' WIP, including frozen scopes;
module/facts/source hashes and relevant diffs identify the actual tested inputs.
This is not a clean-published-tree build claim. Only 5280-owned paths/functions
are published. CLI/native process startup, arbitrary thread access masks,
cross-process handle transfer and broader TLS/native behavior are not qualified.
No Boat box was created (box ID/state/expiry/stop receipt: null).
