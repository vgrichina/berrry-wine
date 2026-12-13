# Process/thread exit-code query contracts (5252, 2026-12-13)

GetExitCodeProcess and GetExitCodeThread now distinguish handle validity from the
reported DWORD, resolve current-thread pseudo handles in the calling thread, and
write the complete DWORD through admitted shared/sparse output storage. This is
public Windows API compatibility work using independently authored literal PE
programs. No original game, private binary, Wine reference, or Windows reference
run was used. MainExitThread5232's explicit main ExitThread and parent E5 lifecycle
behavior is unchanged.

## Contract and limits

Microsoft's [GetExitCodeProcess](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodeprocess)
and [GetExitCodeThread](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodethread)
contracts separate a nonzero success BOOL from the DWORD stored through the
output pointer. A live object reports STILL_ACTIVE (259). A completed object may
also have code 259: the public wait result establishes completion. These APIs
require the corresponding query access right. The fixtures use valid output
storage for invalid-handle and access-denial controls, avoiding mixed-invalid
pointer/handle precedence assumptions.

[GetCurrentProcess](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getcurrentprocess)
documents the current-process pseudo handle as -1.
[GetCurrentThread](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getcurrentthread)
documents the contextual calling-thread pseudo handle; both the returned value
and literal -2 are exercised independently. Microsoft’s
[.NET runtime source](https://source.dot.net/System.Private.CoreLib/src/runtime/src/libraries/System.Private.CoreLib/src/System/Threading/LowLevelLifoSemaphore.cs.html)
also identifies -2 as the pseudo handle valid only on the calling thread. A duplicated pseudo handle becomes
an ordinary real handle. Microsoft documents that the
[thread object survives until its last handle is closed](https://learn.microsoft.com/en-us/windows/win32/procthread/terminating-a-thread).
An open handle must therefore retain its completed exit code after Worker slot
reuse, independently of the scheduler's storage retirement.

Success LastError is unspecified by these query contracts. The patch preserves
existing success paths' error policy rather than making a native-behavior claim:
current-process/OpenProcess identity and thread query success preserve it; the
existing real-process registry path clears it. Failure records the existing
host validity/access error before returning FALSE and leaves valid output and
canaries unchanged. No mixed-invalid-pointer precedence is claimed.

NULL output is a separate unresolved reference question: the public parameter is
a required output pointer, but these pages do not specify a precise Win98 NULL
failure/exception contract. Existing NULL behavior is unchanged and unqualified;
no invented expected result or native parity assertion was added. If that
behavior is required, request a real Windows 98 VM run with a valid current,
opened and duplicated process/thread handle, separately call each query with
NULL under an exception boundary, seed LastError, and record BOOL/exception code,
LastError, OS build, handle source and granted rights. Do not mix invalid handles
into this probe. No request was sent by this task.

Access coverage follows the existing issuance model: a restricted duplicated
real process handle denies QUERY_INFORMATION with error 5; invalid and closed
real registry process/thread handles deny with error 6. OpenProcess's existing
E2 identity shortcut and the absence of an OpenThread/access-bearing thread
issuer were not redesigned. This is not a qualification of unimplemented global
handle issuance/access semantics or native Windows 98 parity.

## Independent failures and root cause

Evidence is ignored under
`scratch/runs/process-thread-exitcode-query-contract-20261213T5252/`.
Before production edits, actual Chromium production launchApp/Workers ran compact
PE controls with only public KERNEL32 imports. `baseline/` and `baseline-pair/`
showed live literal -1 and -2 returning BOOL 1 with DWORD 0; unknown process and
thread handles also returned success. The separate pseudo-process failure
retained in the 5232 note is therefore reproduced without its real-process-handle
workaround. The original handler wrote 0 for -1 unless it matched the internal
OpenProcess identity. Both handlers conflated an absent object with a successful
query yielding 0; thread resolution did not carry the actual calling TID.

The first wider fixed run, retained as `fixed-pair/`, exposed another public
failure: CloseHandle on a canonical CreateThread handle left it queryable because
the scheduler record remained. Close now marks that canonical handle closed,
including a pending handle closed before Worker boot, while independent aliases
and contextual pseudo handles remain usable. This preserves scheduler lifetime.

A separate pre-fix `reuse-baseline/` PE created/joined three generations in the
same retired Worker slot/TID 2 (distinct Worker endpoints). The first still-open
handle then returned FALSE. `_dropExitedSlotHandles` had deleted its only record.
The narrow fix retains that record in the existing alias map while open; the
slot, stack and heap retirement sequence is unchanged. `reuse-fixed/` qualifies
querying and closing the retained handle after actual slot reuse.

`transport-baseline-split/` independently demonstrates the original scalar
DWORD store failing on valid adjacent shared grants. The query pair reuses the
existing checked LONG store (`getcursorpos_store_long`) without modifying that
helper, guest readers, span admission or shared authority. Both query handlers
retain their import signatures, dispatch and stdcall register/stack ABI.

## Implementation

* Process query recognizes the executing process's -1 and existing E2 identity
  as live. Other handles first use existing process_ctl validity/access status,
  then fetch a separate DWORD. Host process queries return 259 until the object
  has actually exited and never complete a live object as a query side effect.
* Thread query uses process_ctl operations 13 (validity) and 14 (DWORD) over the
  existing ABI, carrying the caller's actual TID. ThreadManager uses its existing
  contextual resolver and separate closed-handle state; every unsigned exit code
  remains data, including 0, 259 and 0xfedcba98. Default host imports and the CLI
  query wiring implement the same pair.
* Existing handoff, terminal provenance and authored return fixtures receive
  only the new query import wiring. Their lifecycle/return semantics are intact. The prototype-only exit-cleanup
  fixture initializes its existing alias map, matching the real constructor.

## Qualification and recovery

The new authored PE helper and browser test cover current API-returned and
literal pseudo handles, opened/duplicated process handles, main/secondary/child
primary handles, running objects, completed 0/37/259/high DWORDs, and querying a
child primary handle before and after the parent's process handle is closed.
Actual initialized TIDs 1..16 run, including simultaneous secondary own-current
queries after main has exited with a distinct code. The parent's current process
and its real alias remain live after child completion. Public waits distinguish
completed 259 from STILL_ACTIVE. A separate reuse case proves an open completed
thread handle survives actual Worker replacement.

Public HeapCreate/HeapAlloc output tests cut each DWORD after byte 1, 2 and 3
between adjacent shared grants and check all 128 surrounding bytes. Child process
and primary-thread completed codes and secondary-thread codes use these seams.
`test-exitcode-query-contract.cjs` adds 72 positive sparse/shared/rejoin/cross-
authority cases with full output, stack, register and guard checks across actual
TIDs 1..16 and two 512 MiB memories. Twelve isolated denied-authority cases
(2 APIs x 3 byte cuts x tail/pool) verify the original first-denied-byte fault
order and unchanged admitted prefix; each fault ends its runtime scope.

Exact per-function reversions of each WAT query independently restore the
public baseline failure. Meaningful mutants substituting global main TID,
truncating completed DWORDs, ignoring canonical closure, and replacing the
checked store with scalar gs32 all fail. Observer-on/off browser matrix results
agree on public literals and exit code. Existing 5232 main/sibling, cancel and
ordinary child-code-259 browser controls pass. Focused registry, query/priority,
child object, parent wait, return sentinel, public handoff, retirement/heap/stack,
Stop, RPC reuse and terminal provenance checks pass, as does the full Node
24.18.1 locked build and LoadPe-caller gate. See the run's qualification and
terminal receipts for exact command/result records.

Reproduce with Node 24, a finite native-supervise scope, and the repository's
weighted nonblocking emulator locks (two slots for children/two memories):

```
EVIDENCE_DIR=<owned-output-directory> node test/test-exitcode-query-browser.cjs
EVIDENCE_DIR=<owned-output-directory> node test/test-exitcode-query-browser.cjs --children
EVIDENCE_DIR=<owned-output-directory> node test/test-exitcode-query-browser.cjs --off --case=matrix
node test/test-exitcode-query-contract.cjs
node test/test-exitcode-query-contract.cjs --api=GetExitCodeProcess --kind=tail --cut=1
flock /tmp/wine-build.lock bash tools/build.sh
node tools/check-load-pe-callers.js
```

The tests generate their authored PE files; no binary download or retained run is
needed. EVIDENCE_DIR is required for browser inputs/receipts. QUERY_WASM and
WINE_TEST_WASM select a precompiled module for exact-function mutation controls.
Tracked tests never read scratch/runs. Run evidence retains unique baseline,
final and control modules with source/compiler hashes and generated-input
recovery. The physical build includes unrelated frozen shared-tree WIP; exact
source hashes are retained and no clean published-tree module identity is
claimed. No original game fix, Tresp4092 entry-return fix, native CI parity,
performance result, public deployment or Boat box is claimed.
