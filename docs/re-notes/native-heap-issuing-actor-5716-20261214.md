# Native shared-heap issuing actor: capture-side fix 5716

The snapshot-enabled native source failure from 5700 is fixed. This is Windows
98 guest heap/global-critical-section emulation, using the same independently
authored public-API PE, not host input capture or security work. Evidence lives
in `scratch/runs/native-heap-issuing-actor-20261214T5716/`.

The CLI's native CPU executes a different WASM instance. Its parent-side
cooperative import proxy can still resolve main exports. A heap participant
must not use that proxy, or replace its rejected TID with a guest argument.

Each WorkerLink now constructs a separate host-only shared mailbox on its actual
Worker creation. The native heap import wrapper publishes the current actual
instance's TID, process ID and CPU registration getters there for the duration
of its synchronous RPC, then clears the active marker in `finally`. The
mailbox is outside guest linear memory and is new for each physical Worker.
The parent uses the transport's endpoint and its currently owned link/slot,
checks the immutable construction binding, manager record, actual instance
PID/TID and CPU row/custody/endpoint/slot, and only then issues the operation
with the participant's existing process/session/thread incarnation. No wire
field supplies a process/session/birth identity. Main remains main; cooperative
accessors resolve `this.exports` at operation time. Workers do not share a
mutable current-actor variable.

Snapshot parts are registered even when snapshot execution is disabled. An
explicit construction flag now enables scoped main and native imports together
only for an active session. An initial ordinary validation caught and retained
an implementation regression before this gate was added: native had selected
the scoped participant while main still selected the legacy client. That
process closed and its diagnostics remain; it is not counted as a pass.

Actor validation precedes authority registration or heap/CS mutation. The
existing unused-heap retirement no-op remains. Writer endpoint production, RPC
counters, ThreadManager's APC methods, host-imports, snapshot refusals and
restore adoption are unchanged. The new review companion ends in `-zzzh.json`;
existing review anchors are unchanged. No snapshot holder classification needed
changing.

## Validation

Final ordinary serial and parallel sources exit 37. Final snapshot-enabled
serial and parallel sources also exit 37, preserving HeapCreate/Alloc/Size/
Validate/free-reuse and promoted-CS owner recursion/public Worker DWORD results.
Both saved files contain one live WRKR, TID1 owning the section at recursion 2,
and native TID2 queued as waiter, with matching holder/process/session/birth
metadata. Actual initialized Worker getters, raw physical rows, WorkerLink
endpoint/slot, manager TID and heap issuer agree. Source/module pins and full
snapshots are retained. The namespace matches the actual CLI PID/start token
and instance process ID.

Eleven controls run against the actual bound mailbox/runtime while the native
Worker is parked on its real heap RPC, or after its actual retirement:
wrong CS actor; inconsistent TID, PID or CPU; wrong current endpoint; missing
owned slot; retiring Worker; actual retired incarnation; and three real
connection requests with forged process/session/process-birth registration.
The first eight reject before any authority request; the three registration
requests are rejected by the existing authenticated authority protocol. The
normal public source then succeeds. These are heap-operation controls, not
optional credentials on generic callExport. They do not qualify a multiple-
native-Worker TID3..16 matrix or heap-bearing restore adoption.

Removing only the broker's shared_heap binding hunk reproduces the exact
5700 wrong-actor trap and guest254 on the same PE/module. The final reversion
ran under the build lock, joined the process, and restored the exact source
SHA in `finally`. The failed saved state has no live native waiter and is not
qualified as a successful native capture.

All 18 focused commands pass, including cooperative 5672 original/fresh37,
exact state and rollback; heap core/allocator/global-CS/threaded-CS; worker
imports; codec/refusal/preflight; caller/authority/retirement; and 5664 APC.
Existing no-heap native original and both fresh runs exit 37, with every saved
shared-heap state still null and holders empty. Its pre-existing retired-boundary
WRITER_SESSION endpoint memory difference remains unmasked and unqualified.
Real no-heap QueueUserAPC serial and parallel checks pass. The final Node24
PATH-locked full build passes.

One additional harness assertion failure is retained: an inherited observation
expected raw CPU flags exactly 2, but the actual snapshot export-depth marker
can produce 6 (custody 2 plus export depth 4). Existing writer code explicitly
recognizes these states. The test now accepts the two explicit states and the
new runtime check requires exactly 2 or 6; raw endpoint/slot/row values are
retained unchanged. That source had already exited 37 and joined its Workers.
Initial slot-admission waits and a disk pre-admission failure launched no
runtime. Oversized generated census JSON was corrected to retain byte length
and SHA alongside the unchanged full snapshot, reclaiming its disk space.

## Boundary

Heap-bearing native Worker restore adoption is still unimplemented. The
existing `ESHAREDHEAP_IDENTITY` guard remains; no fresh heap-bearing restore was
run as a passing gate. Child trees, external refusal policy, Windows CS
semantics and the separate physical writer endpoint restoration difference
remain outside this fix. The five retained Win98 oracle files are byte
unchanged. No Wine, Windows parity, CI, performance, browser or clean-shared-
module claim is made. No remote box was created.
