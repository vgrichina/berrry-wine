# Cross-process named semaphores — 5332, 2026-12-13

This is Windows 98 emulator compatibility engineering. The authored PE guests
exercise Win32 synchronization entirely inside the emulated browser process
tree. There are no original game runs, real-system targets, Windows/Wine oracle,
external registry, deployment, remote box or performance measurements.
Evidence is ignored in
`scratch/runs/cross-process-named-semaphore-contract-20261213T5332/`.

## Independent reproduction

Before production edits, baseline-public-admit1 records actual root and child
Workers, each main TID1. The parent creates literal `5332-count` with count zero.
The child independently creates and opens that name. After the public ready
event, the parent releases two units and checks public previous count zero.
After the public go event, the child's finite wait times out and emits
`FAIL:parent-release-visible`. Neither observer reads the count to establish
this result, nor signals or releases a fixture object. Local counts were
separate despite the names participating in the descendant collision namespace.

An earlier scope did not establish this RED: its child called the then-missing
OpenSemaphoreW and trapped before readiness. Its root/child Worker receipts,
failed readiness and closure are preserved separately. The fresh baseline's
first child open uses the existing OpenSemaphoreA. The final family exercises
both spellings; no startup assertion was weakened.

## Repair and supported contract

Named browser semaphores now use their own broker object with type 2, count,
maximum and holder references in the existing private descendant namespace.
Each create, open and supported same-process SAME_ACCESS duplicate allocates
an independent local handle. Local sync slots identify references; they do not
mirror or independently consume the broker count. Existing creates ignore new
counts and report ERROR_ALREADY_EXISTS. A new object validates positive maximum
and initial count in range. Events, mutexes and semaphores retain type collision
checks. Unnamed objects and the native CLI namespace retain their existing paths.

Release rejects nonpositive increments and overflow before changing the count
or previous-count output. Successful release writes the previous count through
the existing caller-address mapping and offers live holder managers their
ordinary scheduler poll. Any guest thread can release; there is no mutex owner,
recursion or abandonment. Successful waits consume one unit. Zero and finite
waits use the existing continuation machinery. Wait-all checks readiness of
the whole semaphore/event/mutex set before consumption. Wait-any validates its
set before consuming the first ready member. No FIFO fairness is promised.

Close removes one reference. Final close removes the name, allowing recreation
with fresh count/maximum. Process retirement follows the existing guest/render
fences and closes only that manager's references. Other processes retain their
count and references. Closed issued handles remain invalid. Separate browser
roots receive separate namespaces; no page-global or OS/network registry exists.
There is no issuer manager, cross-process DuplicateHandle transport, ACL/token,
NT, inheritance, special Global/Local naming or timer expansion.

OpenSemaphoreW was absent from the published API table. Its new narrow wrapper
calls the existing wide-name core and uses the existing stdcall completion.
The appended API and generated dispatch/hash/kernel32 export rows expose it.
No GetProcAddress implementation or frozen continuation was edited. Host
CloseHandle recognizes issued tree-semaphore references; event/mutex behavior
is otherwise preserved.

## Verification and identity

The public A/W fixtures check parent releases consumed by child, public previous
counts in PE data and an allocated caller page, ignored existing counts,
new-count validation, rejected releases preserving count, independent opens and
both duplicate-close forms, one unit per wait, zero/finite/parked waits, mixed
wait-any/all, final removal/recreation and child retirement. Fifteen actual
parent threads report TIDs2..16 and release without acquiring; thread exit
does not abandon semaphore units. Separate cases cover Stop with the child
parked, unrelated live roots and concurrent unnamed object privacy. Observers
record bounded diagnostics/public marker names and never satisfy guest gates.

The final six observed and six ordinary cases pass with identical public marker
multisets and PE bytes. Exact create/open/release function reversion reproduces
the public RED. Separate count, consumption and reference mutants are tested
in fresh authored scopes: no consumption, wrong increment and lost independent
reference each produce a public failure. A stale copied mutant selector initially failed
before browser startup; that failure is retained, not counted as a killed mutant.

The focused suite passes 45 checks; the strengthened manager check also passes
afterward. Twelve authored LoadPE entries and the caller audit pass. Published
5284 event cases pass 20 times and 5304 mutex cases pass 12 times across tracing
on/off, with identical public multisets and PE bytes. Lifecycle 5232/5252/5280
passes all 35 cases. Node 24 with the build lock passes the full build, including
callback ownership, snapshot coverage, generated API and export gates.

The first locked build correctly refused the newly implemented but unexported
OpenSemaphoreW. Adding its explicit kernel32 export and regenerating the image
resolved that gate. An early direct-manager test mistakenly used another
process's numeric handle as a locally closed-handle control; the corrected
test uses a closed reference issued by that same manager.

A published W event regression stopped at its unchanged bootDone gate: root
and child were actual Workers, but secondary TID13 did not report initialization
while the other fourteen did. That scope closed and is excluded from acceptance.
A fresh bounded W matrix adds read-only startup logging and passes the same
PEs and assertions in both modes. The failure resembles the previously retained
5304 startup pattern; this task does not assert an unobserved cause. No event
startup behavior, readiness budget or actual-Worker requirement was changed.
The reference mutant also had an admission-only timeout with no browser launch;
its later fresh scope is recorded separately.

A later follow-up build stopped on the next worker's in-progress input-idle
region declaration without its regenerated region map. No foreign source was
repaired or published here. The passing qualification remains tied to its
retained module, independently of the final shared-tree build. After that
worker regenerated its own files, a fresh locked Node 24 build passed. Its
module is `786854dd0259909854a0081eaeaa36cd497234a7a3cff757b6c5756b4f003d81`.
That physical build includes the other worker's unqualified input-idle WIP; it
is distinct from this task's qualified browser module. The foreign `load_pe`
hunk is excluded from this task's commit.

The baseline module is
`eed1f1d90bd53e0455680c41b524fcb6f7e6110be88145bc3a5d29be4c939127`.
The qualified module is
`8791eeeb20190ec9af7cf797b9095bb89ace930a26a8c8d02de64ed7fb2c8ea2`.
Each pin records immutable Git, the actual compiler facts and a binary diff;
all 160 compiler inputs reconstruct from those records. These modules include
shared frozen WIP. This is not a clean-published-source or native Windows/CI
parity claim. Final build, regression totals, publication identities, failures,
PID/Worker/Chrome closure and artifact hashes are sealed in result.json last.
No Boat box is created; ID, state, expiry and stop receipt are null.
