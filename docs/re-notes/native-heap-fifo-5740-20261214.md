# Two native heap FIFO waiters (5740)

Windows 98 emulator heap, critical-section and thread compatibility with an
independently authored PE. No security research, host input, Windows oracle,
original game, child process or external-participant policy is involved.
Evidence is `scratch/runs/native-heap-fifo-20261214T5740/`, with `result.json`
written last.

The actual RED is the 5728 exactly-one-native-TID2 guard. The original process
already returns guest 37 with two live native waiters in the capture; restoring
that capture over a fresh boot reaches this guard before guest execution.
The only production change extends that bounded descriptor check to main TID1
and native TID2, optionally TID3. Each descriptor must map bijectively through
its logical TID, saved slot and prepared manager handle. Duplicated and crossed
logical identities are rejected. The existing actual Worker adoption, issuing
import mailbox validation, CPU registration checks and transaction rollback
remain responsible for fresh physical ownership. No producer callback changes
or review-anchor updates are needed.

The PE allocates one shared heap-backed CS and takes it recursively twice.
Public CS lock-count reads open the TID2 queue barrier before CreateThread
creates TID3. The authority's read-only exported capture confirms exactly
`[2,3]`, three distinct births in one owned namespace, and two live WRKR chunks.
No ready-counter race determines queue order. After the capture, the first
Leave retains recursion 1; four Sleep boundaries give both waiters scheduling
opportunities while the public acquisition count and order remain zero. Final
Leave permits TID2 then TID3. Each verifies GetCurrentThreadId and CS ownership,
updates order/count while holding the CS, reenters recursively, leaves, and
exits with a distinct DWORD. Main checks both completions and typed closes,
HeapSize/Validate, allocation contents and exact freed-hole reuse, then exits
37. This establishes emulator FIFO continuation, not a Windows contention
precedence rule.

Serial and parallel each run one original/fresh pair per final test revision.
Every observed original physical Worker exits and joins before fresh process
start. Restored births, holder records and actual links/mailboxes/instances/
CPU rows form the same logical bijection; physical process identities are
separate. Public DWORD state and API suffix, every logical heap field and byte,
all main and Worker globals and Worker JS are compared. Raw sparse memory is
scanned without masks; two sequence bytes differ in the final capture/restore
comparison, and exact ranges and binary images are retained. Endpoint counters
can happen to equal across processes; no numeric equality or inequality is
forced. Raw physical equality is never substituted for logical equivalence.

Eleven controls per mode cover omission and duplication of a FIFO waiter,
stale waiter incarnation, second-participant birth, foreign namespace, missing
heap part, duplicated and swapped logical descriptors, failure after first
native adoption, failure inside the second actual adoption, and failure after
heap installation and an earlier test participant's commit. File mutations
have fresh container checksums. The second-adoption fault uses the supported
SNAP protocol: valid globals are installed, then an extra unknown global fails
inside the real second Worker. It supplies no alternate actor credentials.
Both newly constructed links must actually exit and terminate-Promise join
before rollback assertions. All boot memory, original globals, heap authority/
registration, registry digests, session state and backend wiring must return
exactly; the later committed participant must undo. A separate real client on
an independently owned authority retains its entire exported heap unchanged
through every control.

Required validation includes 5728 single-native original/fresh and rollback,
5716 actor validation, 5672 cooperative snapshots, shared heap and no-heap native
restore, 5732 APC isolation positives, 5708/5720 APC/wait, codec/refusal,
CLI retirement, checked PE callers, and the Node 24 locked full build. Exact
reversion of only this descriptor hunk must restore the guard RED with the same
final PE, capture and module, followed by exact implementation SHA restoration.

Initial schema-mismatch and nested admission failures remain retained closed
scopes. The first omitted the test observation participants from the restoring
registry; the second held outer slots while a focused test tried its own slot
admission and launched no guest. Final tests use the appropriate admission
owner. Process discovery remains sampled, not a complete fork census. Existing
foreign WIP and five retained Win98 oracle texts are preserved. No clean-module,
CI, benchmark, remote box, deployment or Windows parity claim is made.
