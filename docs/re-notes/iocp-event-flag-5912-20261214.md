# Associated-file OVERLAPPED event notification (5912)

This is guest async I/O and event compatibility engineering for the Windows 98
emulator. No original game, host capture, security target or Wine reference was
used. Evidence lives in `scratch/runs/iocp-event-flag-20261214T5912/` (ignored).

The supported IOCP contract comes from the modern/NT primary documentation:
[GetQueuedCompletionStatus](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-getqueuedcompletionstatus)
specifies that a valid OVERLAPPED event reference with bit 0 set suppresses
completion-port enqueueing; [OVERLAPPED](https://learn.microsoft.com/en-us/windows/win32/api/minwinbase/ns-minwinbase-overlapped)
specifies signaling the event at completion. These are not measurements of
Windows 98 or extensions to its historical API support. Invalid-event and
cross-operation precedence are outside this bounded repair.

## Public failure and repair

The checked authored PE creates consecutive peer and target manual-reset events
through CreateEventA, a private VFS file through CreateFileA/WriteFile, and a
public CreateIoCompletionPort association. It uses exact returned identities,
with no padding or assertion about opaque handle values. Before the repair,
an untagged associated ReadFile produced the correct packet but target wait
258 (first assertion 30); a tagged-first variant also enqueued a packet
(first assertion 26). Both observations were saved before the assertion, the
peer remained clear, and both runs closed their public objects and buffer.

The actual ReadFile and WriteFile associated paths both call
`$iocp_complete_overlapped` and drop its return. No unseen event-signaling path
handled these requests. Only that helper and its adjacent comment change:
capture hEvent, publish Internal/InternalHigh, signal hEvent with bit 0 cleared,
then return handled (1) without queueing when bit 0 is set. NULL still queues.
Guest accesses and host event signaling remain outside the port lock. The
existing generation check still protects ordinary packet publication.
No caller, allocator, public API, persistent state or snapshot schema changes.

The public test covers untagged, tagged, explicit NULL, and tagged short-read
completion. It checks payload, unchanged file position and offsets, exact event
identity, untouched peer, status/count, GetOverlappedResult, packet bytes/key/OVL,
and a subsequent zero-timeout empty dequeue. Timeout requires FALSE,
WAIT_TIMEOUT and NULL output OVL; byte/key timeout values are not asserted
because the primary contract leaves them indeterminate. Stdcall and output/OVL
guards, valid public objects, finite native-thread join, normal typed close,
and buffer release are checked. The suite runs on main and actual native TID 2
in serial and parallel modes. Four negative expectations detect wrong key,
lost event, wrong neighbor and a duplicate packet, each with normal cleanup.

## Validation and limits

The causal recompile substitutes only the original helper in memory, preserving
all other shared-tree source bytes. Its unstamped module equals the initial
baseline; adding the canonical layout custom section gives the matched build
form. The final PE is unchanged across the positive and reverted checks.
Exact hashes and first failing public assertions are in the run receipts.

The locked Node 24 build and check-load-pe-callers gate, ordinary pending/sync/
lazy/IOCP tests, actual three-instance IOCP concurrency, 5888 event references,
native aliases, and current 5860/5876 positive continuations are recorded in the
evidence. The standalone snapshot-fill test prints PASS and its supervised
process retires, but its two unref named-event service Workers have no actual
exit/join rows; the first strict closure assertion failure is retained, and
this scope is not claimed as complete Worker retirement proof. Public native
and snapshot continuation scopes carry their own actual exit and join checks.
Nonblocking admission refusals are WAIT 75 before guest execution, not runs.

The first build-identity assertion omitted the layout custom section; the
corrected comparison includes it. A scratch command also had a parse error
before execution. Neither was a guest failure. No deadline was extended and
no closed runtime endpoint was retried.

The build is from the shared physical tree with unrelated existing work. No
CI, clean-module, performance, Windows parity, browser/game or historical
Win98 behavior claim is made. Publication status, exact local commit, five
unchanged retained Win98 oracle groups, resource receipts and final closure
are recorded in result.json. No remote box was created; box ID/state/expiry/
stop receipt are null.

Recovery: Node 24 on PATH; `flock /tmp/wine-build.lock bash tools/build.sh`, then
`IOCP5912_EVIDENCE=<fresh-directory> node test/test-iocp-event-flag-5912.cjs`.
The test performs its own two-slot nonblocking admission and finite native
supervision, and does not depend on retained run directories.
