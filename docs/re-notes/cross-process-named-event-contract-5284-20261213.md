# Cross-process named events — 5284, 2026-12-13

This work implements public Windows 98 emulator synchronization compatibility
using compact, independently authored parent/child PEs. It targets the guest
API inside the emulator. No original game, Wine reference, real OS target,
external service, Windows reference run, deployment or performance claim is
involved. OpenProcess issuance for an emulated child PID remains unimplemented;
this change does not repair or qualify that separate 5272 defect.

## Independent failure and cause

Evidence is ignored in
`scratch/runs/cross-process-named-event-contract-20261213T5284/`.
The 5272 note supplied context, not acceptance evidence. Before production
edits, `baseline-root` independently ran the authored parent and child in actual
Chromium Workers through production `launchApp` and CreateProcess. Their public
literal markers establish `child:set-success` before `parent:poll`; the parent's
WaitForSingleObject(event, 0) then returned WAIT_TIMEOUT. Both processes created
the identical literal manual-reset event name. The earlier `baseline` stopped
at an existing-object assertion before that handshake and is retained as a
separate failed prerequisite, not counted as the root reproduction.

Each browser host constructed its own ThreadManager name table. The existing
named-event authority serves the Node runtime; browser descendants received no
shared namespace. Equal names therefore selected independent event states.
Source inspection also found generic DuplicateHandle returning the same numeric
event handle without a new reference. A separate public implementation preview
failed because closed SetEvent preserved stale LastError; SetEvent/ResetEvent
and failed single waits now report their recognized invalid-handle failure. OpenEventW was
absent from the API table/export image, so it could not participate in the
requested public W family.

## Repair

A browser root binds a new Map to its ThreadManager. Browser-shell passes that
same namespace only to descendant launches. The namespace lives in the process
tree's existing page broker; it is not registered on window or in an OS/network
service. Independent roots receive independent maps. Each named-event
create/open/duplicate allocates its own local handle and reference, while all
references to a name select one manual/auto-reset state. Broker operations
serialize acquisition; guest Workers never consume a copied signal word.

The existing host file-handle import routing recognizes tree-event duplicates
and closed event references before its ordinary fallback. It retains existing
process/file/thread paths. Closing one process's handle removes only that
reference. The final reference removes the name, so a later create uses its new
initial state. Existing-object creates retain the old reset mode/state and
report ERROR_ALREADY_EXISTS. Unnamed events use the existing private path.

Mutex/semaphore names reserve their existing types in the tree namespace solely
for event/type collision checks; their state, ownership and wait semantics are
not converted into cross-process objects. Existing Node authority clocks,
reservations and cancellation remain in place. No timer implementation or
global handle-manager rewrite is included. Event A/W naming uses the existing
bounded decoders and exact-name comparison. No Unicode normalization,
Global/Local namespace interpretation, Win98 ACL policy or cross-process
DuplicateHandle rights issuer is invented. Duplicates qualified here are within
the issuing process, including CLOSE_SOURCE.

Process retirement releases its named references only after the current guest
and render retirement fences, immediately before the host drops ThreadManager.
This preserves Worker/instance ownership and allows another process's handles
to remain live. Public failed SetEvent/ResetEvent record ERROR_INVALID_HANDLE;
failed single waits record that default before preserving the existing
process-specific access-error override. The historical unknown-handle wait
fallback outside recognized event/process/thread families is unchanged.
OpenEventW uses the existing open-result/error conversion and wide name decoder;
its API hashes, dispatcher and kernel32 image are generated normally.

## Verification

The final physical browser matrix passed 20 cases: A and W, each with a base
parent/child family case, manual and auto-reset races across the child and 15
parent threads, cancellation during a parked public event wait, and two unrelated
roots simultaneously holding the same literal name in one page. All five cases
per encoding also pass with the optional scalar slice observer off. The ten
on/off public marker multisets match. Public GetCurrentThreadId checks confirm
parent TID1 and worker TIDs2..16, with independent Worker initialization receipts.

The base cases check opposite A/W opens of the same literal ASCII name,
create-versus-open/existing errors, ignored initial/reset arguments on existing
objects, manual and auto-reset state, coalesced signals, reset, zero and finite
blocking waits, event wait-any/wait-all and non-consuming failed wait-all,
independent same-process duplicates including CLOSE_SOURCE, invalid closed
event references, child close and process-exit references, last-name removal
and recreation, private unnamed events, and mutex/semaphore name collisions.
Observers do not manufacture any guest synchronization result.

The first larger physical A case exposed a fixture timing race: the child's
finite event wait expired during 15-Worker startup. The final fixture adds public
boot/start/race-ready gates before starting the timed race. Its original 15000 ms
child/manual, 6000 ms auto and 10000 ms join budgets are retained. The preparatory
start gate is bounded by the parent's finite readiness waits and the independent
finite runtime supervisor. Existing deadline/cancellation checks are unchanged.

Exact createEvent/openEvent body reversion to the baseline Git revision reproduces
the root public failure. Served function hashes match the original bodies. Four
semantic mutants are killed: forcing manual events to auto-reset, dropping reset,
skipping retirement, and isolating descendant namespaces. Thirty focused checks
pass, including Node named authority and CLI source-slice/transport-loss controls,
named caller deadlines/reservations/ABI, nested waits, thread/child objects,
retirement and VFS closure. Separate actual-browser 5232 one-sibling/parent-child
and 5252 TIDs1..16 query regressions pass. LoadPE fixtures call
checkLoadPeEntry(e.load_pe(n)); the caller/no-Python/no-scratch-dependency gates
pass. Two locked Node24 full builds passed, including the final host guard view.

Earlier failed prerequisites, preview errors, constructor-bypass mock failures
and transient shared-build metadata/foreign-issuer gate failures are retained
with terminal process receipts. They are not represented as final acceptance.
The mock guards preserve the existing Stop deadline and assertions. Proposed
host previews are explicitly separate from physical-source acceptance. Host
edits were deferred until CreateSuspended5280 published 95f379780. The later
5292 OpenProcess worker temporarily parked only its own WAT changes and excludes
its own snapshot row during this task's explicit-path commit.

The final module is SHA-256
2289d8e307af25a846698b5e141ef76d92c5cff4812783e52af95a0b69a91395.
All 160 compiler-input hashes for baseline, preview and final modules are
reconstructed in memory from immutable Git objects plus retained diffs;
source-recovery.json records each recipe. Exact served JS hashes and physical
source diffs include other owners' frozen/active WIP. This is not a claim that
the tested module came from a clean published tree. No source-tree copy is
retained. All candidate Stop receipts require empty named-reference maps, memory
release, retired links, terminated Workers and ignored late scalar replies.
Every browser profile/server closes; the native receipt/PID audit is sealed
separately. No Boat box was created (ID/state/expiry/stop receipt are null).

The authored browser tests use only public API calls and independent literal
success/failure markers. Observers record scalar results and retirement status;
they do not signal, reset, bridge or release guest events. The default observer
setting keeps API/stack tracing off. No native Windows/CI parity is claimed.
