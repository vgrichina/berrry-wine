# 5624: authored TLS fixture readiness lost update

Scope: emulated Windows 98 guest TLS/thread compatibility. No real-system
interception, security investigation, original game, Windows/Wine reference,
production TLS change, browser, remote box or additional agent.

The retained 5592 thirty-second parallel-2-true completion failure remains
unresolved. Its counter was not captured. The passing byte-identical 5616 case
neither reproduced it nor disproved a race. This task proves a new deterministic
fixture defect, not the historical timeout's cause or a runtime regression.

## Controlled instruction boundary

The original generated two-DLL/EXE-TLS PE has SHA-256
`1c4b7f90de7b3c10d2e974e4d051a32e5f457ee661f0c545cfdfbb8c3bcf541e`.
Its producer at guest PC `0x4044b0` is `ff05bc124000`, unprefixed
`INC dword [0x4012bc]`. `src/05-alu.wat:$th_unary_m32` reads through `gl32`,
computes old+1 and calls `gs32`; the store is not an atomic RMW.

The new focused test runs two genuine WebAssembly instances in two Node Workers,
sharing the exact same WebAssembly.Memory, with public `init_thread` TIDs 2 and 3.
It restores loader globals through the existing snapshot API. The snapshot twin
adds a run-depth wrapper and global exports; original function bodies, including
the producer handler and store, remain identical. No internal load/store or
scheduler is replaced. Original module SHA-256 is
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`;
twin SHA-256 is
`86c7e01eab2903c6b8e364aed1a6142c1859ea5dc9040ee5103fff1841ca3d7d`.

The existing public `set_code_write_trace(2)` callback runs inside `gs32` after
the INC has read/computed its value and before the actual store. To admit that
trace, a harmless authored self-branch in unused row0 marks the counter page
through ordinary guest execution. This is explicit test setup; the original
producer PC, bytes and operand remain intact. Each actor parks in the synchronous
trace import on its own finite test-only Atomics barrier. Both reach it with
shared counter zero, before either is released. Releasing actor 0 completes its
real guest block and writes one; releasing actor 1 completes its real guest
block and still leaves one. Both completion messages, public TIDs, producer
bytes, trace operands, before/after values, actual exit events and resolved
terminate Promises are retained. The test does not use a JavaScript readiness
counter or claim to execute the entire TLS test in these isolated producer slices.

## Narrow repair

The maintained 5548 fixture uses the previously unused DWORD at row+12 as a
single-writer readiness flag for each public TID. A child writes exactly one after
its existing DLL checks. Before each creation round the primary resets the active
slots, then waits for each distinct slot to equal exactly one. Only the primary
writes the existing `started` summary, after the complete predicate; snapshot
consumers retain that observation. The gate, sleeps, iteration counts, parallel
execution and TLS/DWORD assertions are preserved. No production source changed.

The same forced boundary now retains both flags. Exact original generator
reversion, recovered by Git blob and checked against the baseline SHA, is RED:
`two distinct actual guest contributions must survive forced interleaving`, 1!=2.
The original producer bytes are pinned separately from the intentionally different
repaired PE. Guest execution of the actual maintained readiness predicate rejects
one missing flag, a value of two, two contributions to one slot with another
missing, and no contributions; the complete set alone reaches the pre-gate store.

## Evidence and limits

Evidence: `scratch/runs/tls-readiness-controlled-interleave-20261214T5624/`.
`forced-producer/controlled.json` records the successful old-producer proof;
`exact-reversion-admitted/` records the RED; `final-regressions/` holds final
qualification. `result.json` is written last and contains exact results and hashes.

Initial authored-harness failures are retained: missing instance-local loader size
prevented trace admission, an incorrect expectation treated a block budget as an
instruction budget, a predicate assertion consumed the read-and-clear Sleep
export twice, and an evidence destination was absent. One reversion admission
miss launched no native scope, and one build wrapper invoked Node with a command
name as a script before the proper locked build. Every launched scope closed;
none of those setup failures is called a reproduced guest timeout. No ordinary
5548 pass hunting or differential was used to discover the defect.

Publication remains local because of the inherited foreign host/src13/review-chain
blocker. The 5592 production validator, its ownership review and all five Win98
oracle/parser/probe files remain byte-identical; passing its existing cases here
does not adopt or publish it, remove its historical qualification limits, or claim
CI, Windows parity, a clean module, or performance results. No box was created.

Final checks: 39 PASS on the pinned original module: caller check, new focused
interleaving/predicate test, four native 5548 variants (16 actual Workers each,
including reuse), complete cooperative 5548 snapshot equivalence/control matrix,
cooperative 5516 plus its four native variants, cooperative 5576 and its serial/
parallel native cases, and all 25 existing 5592 validator cases. Locked Node 24
full build passed. Recursive custody audit found 217 labelled production guest
Worker exit/terminate-Promise joins; the focused test independently retains its
two labelled actor exits and terminate-Promise joins. Native receipts retain root
PID start tokens; matching terminal records retain actual wait/close and both
EOFs. All recorded native PIDs are absent at verification; sampled supervisor
custody is not claimed to be an exhaustive kernel process journal.

## Author continuation (5864)

The released fixture readiness, diagnostic and deterministic TID-reuse repair
are adopted together by 5864. The earlier WIP/publication disposition above is
historical. Current staged-source checks, fixture cleanup implementation and
remaining limits are recorded in [the completion note](tls-fixture-completion-5864-20261214.md).
