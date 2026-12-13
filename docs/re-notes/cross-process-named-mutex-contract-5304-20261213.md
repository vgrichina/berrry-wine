# Cross-process named mutexes — 5304, 2026-12-13

This is public synchronization compatibility for the Windows 98 emulator.
All processes, threads and handles here are authored guest objects. The task
uses compact parent/child PEs, production launchApp/CreateProcess and actual
Chromium Workers. No game, Wine reference, Windows reference run, OS target,
external authority, deployment or performance measurement is involved.
Evidence is ignored in
`scratch/runs/cross-process-named-mutex-contract-20261213T5304/`.

## Independent reproduction and repair

The published event work, 9cb3f1de, explicitly excluded mutex state and ownership.
Before production edits, baseline-window2-admit7 independently records
`parent:owned-recursion2`, `child:TID:1`, `child:probe-owned`, then
`FAIL:same-TID-cross-process-blocked`. The child's public zero-time wait succeeded
while the parent owned the identical literal name. Both main threads ran in
actual Workers. Their managers allocated distinct local mutex objects. This
establishes missing sharing; it does not pretend that the old unshared objects
already demonstrated a shared-object owner identity defect.

Named browser mutexes now have their own broker-owned state in the existing
private descendant namespace. They retain type 3 for collision checks, with
separate reference maps, owner, recursion and abandonment state. This is not an
event signal word. Each create, open or same-process SAME_ACCESS duplicate
allocates an independent local handle. Each handle selects one shared object.
Existing creates preserve ownership and report ERROR_ALREADY_EXISTS. Unnamed
mutexes retain their private local path. Unrelated browser roots retain distinct
namespaces. There is no webpage-global, OS or network registry.

Ownership includes the manager and the actual thread record. Numeric TID1 in
another process cannot recurse or release the lock; a new record with a reused
TID cannot inherit ownership. Public waits perform the acquisition on the page
broker. The final recursive release offers live holder managers their ordinary
scheduler poll, without transferring ownership inside ReleaseMutex. Wait-all
probes the whole set before consuming any recursion or event signal.

The existing thread exit cleanup abandons the named mutexes owned by that
thread. Process retirement abandons remaining ownership only after the existing
guest/render fences, including ownership whose final local handle was already
closed while another process retained the object. It then closes this process's
references. Final close removes the name. Notifications exclude retired managers
and stopped Worker backends; late replies retain the existing incarnation fences.
The host change recognizes only issued tree-mutex references in CloseHandle.
The existing duplicate entrypoint routes these handles to the mutex reference
allocator. No process lookup/issuer, global handle manager or raw entry RET
semantics changed.

## Primary contract and limits

Microsoft documents shared named objects, ignored initial ownership on an
existing object and type collisions in
[CreateMutex](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-createmutexa).
[OpenMutex](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-openmutexw)
describes opening the same object and reference lifetime.
[ReleaseMutex](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-releasemutex)
requires ownership by the calling thread and one release per acquisition.
[WaitForSingleObject](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitforsingleobject)
specifies zero/finite waits and WAIT_ABANDONED acquisition.
[Process termination](https://learn.microsoft.com/en-us/windows/win32/procthread/terminating-a-process)
closes references while objects retained elsewhere survive.
[System error codes](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--0-499-)
defines ERROR_NOT_OWNER (288).

The public fixtures use normal ExitThread and ExitProcess. They make no claim
that forced termination runs normal DLL/thread cleanup; existing forced paths
are preserved. No semaphore/timer semantics, ACL/token/native-NT policy,
automatic inheritance, cross-process DuplicateHandle issuer, or special
Global/Local rules are inferred. Names use existing bounded A/W decoding and
literal comparison. No unverified Windows 98 edge behavior is invented.

## Verification

The authored A/W family covers create/open of the same literal name with
opposite-encoding opens, existing-object initial ownership/error, independent
opens/duplicates/close including CLOSE_SOURCE, invalid closed references,
recursion on the actual owner, non-owner failure, identical numeric TIDs in
different processes, zero/finite/blocked public waits, wait-any/wait-all and a
failed wait-all preserving recursion. Public event gates coordinate the guests.
Fifteen actual parent threads report TIDs2..16 and acquire/release recursively;
TID2 normally exits owning another mutex. The child normally exits owning the
shared mutex after closing its last local reference. Parent references observe
WAIT_ABANDONED, then last close/removal/recreation. Separate cases cover Stop
while the child is parked and unrelated live roots with the same literal name.
The parent holds an unnamed mutex through child readiness while the child
creates and acquires its own unnamed objects. Event/mutex/semaphore namespace
collisions are checked.
Observers only record scalar receipts and literal markers; they never bridge,
signal or release a mutex to satisfy an assertion.

Exact createMutex/openMutex body reversion to f9260605f reproduces the public
root failure. Three semantic mutants are killed: same-numeric-TID ownership,
lost recursion, and skipped normal thread abandonment. Direct manager controls
also reject ownership by a replacement thread record with the same TID.

The first offline candidate unit caught a post-retirement create falling back
to the local namespace; it was corrected before physical-source testing. The
first full build stopped at the required changed-producer lifetime census;
the narrow anchored review was added without weakening that gate. Admission
refusals launched no guest runtime. These are retained separately from final
qualification.

The final mutex fixture passes six observed and six ordinary cases. Public
literal multisets and authored PE bytes are compared across observer modes.
Thirty-two focused checks, LoadPE caller, no-Python, scratch-dependency and
callback-ownership gates pass. Twenty published event cases cover ten on/off
pairs. The 5232 one/child-sibling/cancel, 5252 main matrix plus four child
DWORDs, and all 22 published 5280 suspended-child cases pass (35 lifecycle
cases across six invocations).

One ordinary W event regression stopped at the published bootDone readiness
gate. Its failed browser was stopped and closed. A fresh diagnostic scope
serving exact pre-mutex f9260605f host/manager sources reproduced the identical
public failure and recorded a render-worker.js importScripts load failure, then
a 20-second Worker-ready timeout. This is independently present before the
mutex fix; it is not counted as a passing case or silently discarded. Fresh
current-source ordinary scopes retain the unchanged published event assertions.
No event fixture, timeout or production startup behavior was altered. A lifecycle
wrapper selection error (missing --children) failed before any browser started;
the corrected invocation has a separate scope.

The original locked Node24 build and qualification used module SHA-256
187e12d341d7fb6c1009085d929d55fd01017e5840d05f6103dc11bbdcda2a52.
Incoming independent 032fc770b WAT/default changes merged through 08bc689e6;
the post-merge qualification pins module SHA-256
b79d540a87f22ce90300b0df8bb5e84dcd79328c3a116a9618f8ac79a288eb60.
All 160 compiler inputs for each retained module view reconstruct
from immutable Git plus retained diffs. These modules include shared frozen
WIP; this is not a clean-published-tree or native Windows/CI parity claim.
The mutex repair is JavaScript and introduces no WAT change.

The incoming callback review occupied the initially selected review filename.
Our new review was renamed before committing; the normal merge preserved both
owners' reviews. Its anchor then required reattachment to the incoming review
and merged host hash. That integration build failure and the narrow published
823961563 review repair are retained. No incoming function was rewritten.

A fixture review found that unnamed calls initially passed an empty-string
pointer. The final fixture passes literal NULL as the public contract requires.
Earlier observations remain recorded; they establish no Windows 98 empty-name
semantics. The final authored PEs are rechecked through LoadPE and both observer
modes. An early post-merge ordinary W run reached all public mutex markers but
fell back to cooperative root execution. Its strict actual-Worker assertion
correctly failed; the entire scope closed. It is not counted as qualification.
Only diagnostic startup log categories were added before fresh scopes; no
Worker assertion or mutex behavior was weakened. Final source/build and closure
receipts distinguish these failures from the passing qualification.

The follow-up full build initially stopped on another worker's in-progress
TerminateProcess producer review. That owner completed its narrow review;
our subsequent locked Node24 build passes with module SHA-256
eed1f1d90bd53e0455680c41b524fcb6f7e6110be88145bc3a5d29be4c939127.
This separate fifth pin includes that owner's uncommitted WAT change and the
shared frozen WIP. Browser regression results continue to identify their
b79d540a qualification module; no claim transfers them to the newer WAT.
The focused checks and caller gates also run on the follow-up physical build.
A later independent compiler-validation change, ef13379e1, arrived on main.
A further locked full build passes with the same eed1f1d9 module and all 160
WAT input hashes unchanged. Its exact facts and Git/diff view are retained.

Final browser, focused, on/off comparison and process-closure totals are sealed
in result.json after all required checks. No Boat box is created; box ID,
state, expiry and stop receipt are null.
