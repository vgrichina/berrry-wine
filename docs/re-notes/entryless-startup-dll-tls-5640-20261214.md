# 5640: singleton entryless startup DLL TLS

This is guest Windows 98 PE loader compatibility, using an independently
authored PE32 EXE/DLL pair and real public imports/exports. No original game,
Wine run, host input interception or new Windows reference was used.

The [Microsoft PE/COFF specification](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#optional-header-standard-fields-image-only)
says: “An entry point is optional for DLLs. When no entry point is present,
this field must be zero.” Its separate
[TLS callback definition](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#tls-callback-functions)
defines a void NTAPI callback, module/reason/reserved arguments, reserved zero,
and process/thread notifications independently of an optional DLL entry point.
This bounded extension uses that format contract. It establishes no historical
cross-module ordering or Windows parity.

## Implementation

One startup-imported DLL may have static TLS and a terminated callback array
with AddressOfEntryPoint zero; the main EXE must have no TLS. The startup guard
no longer requires DllMain. The existing immutable recipe, generation, slot
binding, clone construction, callback frames and pins remain the authorities.
The normal thread-notification snapshot admits a live entryless DLL without
requiring a successful DllMain transaction. Its actual sealed callbacks alone
create rows and pins. Empty arrays, data-only TLS and no-TLS DLLs add no rows.

The existing no-entry lifecycle completion runs only after a callback has
completed; an incomplete callback is quarantined first. A stale completion is
rejected. No DllMain invocation, entry-zero execution, BOOL result or successful
DllMain attach flag is invented. A callback returning EAX zero succeeds.
Normal created-thread attach precedes ThreadProc; detach precedes public wait
completion and DWORD result publication. Module pins balance without DllMain.

5592's native profile-2 validator is retained: exact sealed callback ordinal,
generation, startup ownership, slot recipe, invocation owner and epoch determine
admission. Neither a null entry point nor an arbitrary in-image target grants
authority. Its existing negative controls are preserved. No new WAT change is
needed for entryless targets.

## Tests and recovery

Evidence: `scratch/runs/entryless-startup-dll-tls-20261214T5640/` (ignored).
Generate the independent inputs with
`test/helpers/entryless-startup-dll-tls-5640.cjs`. Run
`node test/test-entryless-startup-dll-tls-5640.cjs` with Node 24 and the normal
built module. `QUERY_WASM` selects an explicit module. Optional modes:

* `TLS5640_PRIMARY=1`: actual primary CPU Worker, armed profile 2.
* `TLS5640_ARMED_SNAPSHOT=1`: native-frame Sleep continuation and epoch/token/
  parent/reason controls. Primary reason2 here is diagnostic setup, with the
  authored template and counters reset; it is no primary lifecycle claim.
* `TLS5640_NATIVE=serial|parallel|child-normal|child-suspended`: actual guest
  Worker runs and public CreateProcess routes. Supply `EVIDENCE_DIR` and
  `DLL_TLS_WORKER_RECEIPTS`; the caller owns two emulator slots and a finite
  native-supervise scope. The child CLI primary is cooperative, separately
  from the actual primary CPU Worker test.

The initial valid fixture was rejected after checked EXE loading. Exact reversal
of all three 5640 loader edits reconstructs the pre-change 5592 loader hash
`9424ea96635c2d81f1b4bef6cabf8257de89d3899052f6bc29ac385e547e5baa`
in memory and reproduces rejection. Additional causal controls detect omitted
thread admission, entry-zero invocation, treating a void callback as BOOL,
skipped/duplicate callbacks, wrong slot/template/zero fill and premature public
completion. Forged in-image targets, generation, owner, cursor, callback kind,
context, reason/reserved and native epoch fail closed.

The guest checks actual TIDs 1..16 and DWORD ThreadProc returns. A sleeping TLS
callback resumes in a fresh snapshot with exact public suffix, complete memory
and mutable globals; once-only counters prohibit prefix replay. Mutating the
original template/callback array after sealing does not change fresh clones.
Slot exhaustion and malformed recipes roll back; invalid clone generation/slot
ownership leaves no partial owned blocks. Native runs retain labelled actual
Worker exit events and resolved terminate Promises; public child runs retain
actual wait/close and both pipe EOFs.

The final result records the locked Node24 full build, checked callers, 5624
controlled race proof, all four native 5548 attempts, 5516/5576, all 25 native
5592 cases, DLL lifecycle/notifications and snapshot/refusal checks. The five
retained Win98 oracle/probe/parser files remain byte unchanged. The inherited
5624 readiness repair and 5592 validator remain uncommitted with this extension.
The historical 5592 timeout remains unresolved: the proven readiness lost
update does not establish its cause. Existing evidence and failed scopes remain.

Dynamic LoadLibrary TLS, multiple TLS modules, unload/process-detach, abnormal
termination, sparse images and Characteristics expansion remain outside scope.
No CI, performance, clean-module or Windows-parity claim is made. Local commit
status are recorded in `result.json`; foreign publication blockers are preserved.
No remote box was created.

## Required regression blocker

The final-source native 5548 `parallel-2-true` attempt reached its unchanged
30-second CLI limit without `5548:PASS`. Its final reused thread was reported
active (T2, slot8, handle `0xe100f`) and sleeping after the first creation round
completed. The CLI itself exited zero; the maintained test correctly failed
on the timeout/missing completion. Both nested and outer scopes closed with
both pipe EOFs. This scope was not retried, inspected through a stale endpoint,
given a longer deadline, or run with reduced parallelism. No causal inference
about this failure or the historical 5592 timeout is established.

This is the exact prerequisite to committing: resolve the required 5548
parallel two-DLL/main-EXE-TLS completion failure with causal evidence and pass
the required gates. Passing independent entryless tests does not override it.
The remaining previously unexecuted independent checks were run once to record
the limits. No staging, code commit, pull or push is performed on this failing
qualification. All own WIP and inherited author patches/evidence are retained.

## Author completion 5868

The released implementation and its native validator prerequisites are adopted
by 5868. The 5640 timeout's returned-TID fixture cause and repair are documented
in 5852 and committed with the 5864 fixture prerequisites. Historical 5592's
older predicate timeout remains UNKNOWN. Both actual 5640/5592 suite entry
points now use the maintained 5864 cleanup barrier. Current source dependency,
causal controls, final gates and publication disposition are recorded in
[the completion note](entryless-tls-completion-5868-20261214.md).
