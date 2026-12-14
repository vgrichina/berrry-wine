# Native CancelIo issuing-thread isolation — 2026-12-14

The existing implementation passes this bounded Windows 98 emulator contract.
No production fix was necessary. The independent regression is
`test/test-native-cancel-io-5860.cjs`, with authored guest producer
`test/helpers/native-cancel-io-5860.cjs`.

The small PE creates a private VFS file through public CreateFileA/WriteFile,
retains its FILE_FLAG_OVERLAPPED handle, and starts an actual native Worker
whose public GetCurrentThreadId is 2. Main's public ID is 1. Internal scheduler
ID 1 identifies that secondary thread and is not called public TID1 here.
The CLI uses its checked PE entry loader and maintained region layout. The
fixture neither writes nor fabricates an OVL table, issuer, deadline, scheduler
record, completion, or native thread identity.

Main issues request A after the native actor signals readiness. Ordinary guest
manual-reset events and finite waits carry the actor to its next phase. The
actor issues B against the same retained handle and checks both requests with
GetOverlappedResult(bWait=FALSE), ERROR_IO_INCOMPLETE, STATUS_PENDING and zero-time
unsignaled-event waits immediately before CancelIo. Each read is 1,048,560 bytes:
the existing finite model gives a 64ms delay. The ordinary 1ms batch clock caps
intra-batch call steps. Public pending assertions, rather than a host sleep or a
wall-clock timing assumption, fence the cancellation.

Actual TID2 calls CancelIo. B reports STATUS_CANCELLED, InternalHigh=0,
ERROR_OPERATION_ABORTED and a zero completion count; its manual-reset event is
signaled. A still reports pending with an unsignaled event. The actor signals
done and exits with code 12. Main waits for its thread and checks that exit code,
then obtains A's ordinary successful completion with the exact requested count
and full offset-specific payload. Separately main issues C, proves it pending,
cancels it, and checks its canceled completion and event. A subsequent valid
no-outstanding CancelIo succeeds. Repeated public result queries preserve the
completed A and canceled B/C results.

The model copies bytes at issue. All three destination payloads are therefore
checked, including canceled reads, with a rotating word pattern that distinguishes
the offsets 0, 4 and 8. A guard immediately beyond each requested buffer stays
unchanged. OVERLAPPED offsets and event fields remain intact. Every returning
public call carries a stack sentinel; CreateThread has its own sentinel check.
All eleven typed public handles (thread, retained file, nine events) close
successfully, and all three private guest buffers are freed. Even completion
event handles are selected by retaining padding events, respecting the existing
hEvent low-bit masking. ReadFileEx/APC delivery and snapshots are outside this
regression's scope; no callback producer changes were made.

Six controls deliberately expect wrong public outcomes after normal actor join:
wrong issuer cancellation, loss of A's normal count, canceled B returning success,
wrong cancellation byte count, wrong payload, and a repeated result query
publishing success over canceled B. Each exits 254 at its named first assertion
and still performs normal public cleanup. Healthy serial and parallel cases
exit 37. These are assertion-sensitivity controls, not mutated production code
or independent Windows behavioral oracles.

Run with Node 24 and a built module:

```sh
CANCEL5860_EVIDENCE=/absolute/evidence/directory node test/test-native-cancel-io-5860.cjs
```

The runner checks resource floors, takes any free pair of emulator slots with
nonblocking all-or-none admission, uses native-supervise fixed primary/cleanup
deadlines, and observes public predicates from the actual actor Worker. Passive
observation forwards every original call; it never drives the guest or changes
private model state. Every observed guest/service Worker must have an actual
exit and a joined terminate Promise. Native child wait, both pipe EOFs, exit
status, no tracked leaks, and the root PID/start generation are checked.

Evidence is in `scratch/runs/native-cancel-io-20261214T5860/`. The `reviewed/`
matrix is the final producer/runner; `qualified/` and earlier healthy matrices
retain intermediate authored-fixture revisions. Five initial native scopes
exited normally with guest failure 254 before any CancelIo proof: the initial
fixture accidentally initialized the two-letter `go` gate as signaled and used
an odd completion event handle. Public traces isolated those authoring mistakes;
each scope was closed before a fresh investigation. A fractional-clock variant
was also abandoned; it does not cap within-batch call steps at a sub-ms boundary.
No early failure is represented as a production CancelIo defect.

Validation: locked Node 24 full build; existing pending (including CancelIo and
CloseHandle), synchronous overlapped, lazy parked ReadFile, IOCP overlapped and
QueueUserAPC regressions; checked PE caller test and tree scan. The focused unit
fixtures are model evidence, separately labeled from the actual native proof.
Their process-boundary wrapper would join any service Workers; these focused
unit runs created none.
The retained module is the physical shared-checkout artifact, not proof of a
clean-source build. CI, performance, Windows parity, original games, browser
memory release and snapshot cancellation were not qualified. Five retained
Win98 oracle fixture families are unchanged. No remote box was created: box ID,
state, expiry and stop receipt are null.
