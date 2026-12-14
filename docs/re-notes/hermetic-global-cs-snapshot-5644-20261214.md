# Hermetic shared-heap/global-CS snapshot investigation 5644

Status: **compatibility gap proved; production repair incomplete**. This was
one bounded, single-agent investigation of Windows 98 emulator guest memory
and synchronization. No Windows/game binaries or Windows reference behavior
were used. Runtime files and refusal rules were not changed.

Evidence: `scratch/runs/hermetic-global-cs-snapshot-20261214T5644/`.
Read `result.json`, `inspection.json`, `closure-audit.json`, and the individual
native receipts together. The run-dependent reproducers remain in that ignored
run directory, not in the tracked test suite.

## Public reproduction

`fixture.cjs` independently authors a PE32 using `MiniPe`. The primary guest
thread checks public TID 1, creates the system heap with `HeapCreate(HEAP_SHARED)`,
allocates blocks of 64, 24 and 32 bytes, frees the middle block, initializes and
promotes a CS in the first block, writes two sentinels, and enters twice. Twelve
separate `Sleep(1)` calls expose quiet CLI loop boundaries. The second variant
also creates one cooperative guest thread. That thread checks public TID 2 and
parks on the held CS. These are cooperative cases, not actual guest Worker
snapshot qualification.

Both use the real `test/run.js` session/container path, an exact save at batch
5, `--no-threads`, a batch clock and entropy seed 5644, with no external
authority endpoint, room, real ticks, control client or lease. The saving CLI
continues after the save; a separate fresh CLI restores the same file.

| Case | Saving CLI continues | Fresh CLI restores |
|---|---|---|
| recursive owner, no waiter | guest PASS, exit 37 | accepted snapshot, first suffix `HeapSize` returns `0xffffffff`, guest FAIL, exit 254 |
| recursive owner, queued TID 2 | guest PASS, exit 37 | accepted snapshot; queued thread faults with `ESHAREDHEAP_ACCESS`; primary's first suffix `HeapSize` returns `0xffffffff`, guest FAIL, exit 254 |

Neither fresh run repeats the guest prefix. Both original suffixes check live
block sizes, `HeapValidate`, sentinels, CS owner/recursion/lock count, both
releases, exact single completion, idle CS words, deletion, normal thread
completion/code/handle closure where applicable, free-list reuse and tail reuse.
These suffix checks pass only on the original. This does not establish restored
suffix equivalence.

The saved module was
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
The exact module is retained as `baseline.wasm`; the source HEAD at baseline
was `0c76942b08f8da6899f8283ac15db9be1ab9694e`, with shared foreign WIP.
This is not a clean-module/source-build assertion.

## State and causal boundary

The ordinary reproduction is under `v2/`; `v3/` repeats those two original/fresh
pairs with a passive authority observer. The observer wraps `SharedHeap.call`
without changing requests, results, clocks or heap state. It records allocation
and CS records, bytes through `top`, and the SHA-256 of all 16 MiB of backing
bytes after successful authority operations.

At the interval containing the batch-5 save, before the first suffix heap
query, the authority holds:

- heap handle `0xd50eea4d`, `top=120`, backing capacity 16777216;
- live allocation offsets/extents/sizes `(0,64,64)` and `(88,32,32)`;
- free block `(offset=64,size=24)`;
- a global section at the first allocation with token `0xd6000001`, owner
  public TID 1, recursion 2, and zero/one waiter in the respective variants;
- the queued actor is TID 2, bound to the same actual process/session identity.

The authority state is stable across the sleeping save interval: no guest
release or heap mutation intervenes. The snapshot log precedes the first
suffix `HeapSize`. The waiter snapshot carries two instances and an active
cooperative thread record. The original authority trace also observes the
reserved grant (`owner.granted=true`, TID 2), followed by successful consumption
and normal completion. A snapshot of that reserved-grant boundary was **not**
qualified here.

The fresh authority has the same seeded handle but `top=0`, empty `live`,
`free` and `sections`, the zero-backing-byte digest, and reset `nextSection`.
Its first suffix size query returns `{value:4294967295,error:87}`. This isolates
actual state loss independently of random heap-handle generation.

The accepted containers contain 17 host parts, including `threads`,
`thread-sends` and `named-events`, but no authority heap state. This is a
runtime observation of accepted container contents plus original/fresh public
behavior, not a feature-absence conclusion from a source search.

## External peer control

`external.cjs` creates its own fresh private `NamedEventAuthority`, holds a
separate recursive global CS through a bounded client, and launches one CLI
with that endpoint. The CLI accepts its batch-5 snapshot and completes its
ordinary guest suffix. The external client's recursion, owner and sentinel
remain unchanged. The client then releases/deletes/frees its own state; all
clients and the owned authority retire and join.

Thus fail-closed external shared-heap/CS admission is also missing on this
path. No unrelated authority was contacted or stopped. No refusal or guard
was added. A future repair must use the existing `named-event-peer` reason
only for genuinely external state, and must preserve hermetic owned state.

## Repair boundary and remaining work

`SharedHeap` is a host byte store, not part of wasm memory. Its authoritative
`live`, `free`, `sections`, `handle`, `top` and `nextSection` fields belong to
the namespace server Worker in `lib/named-event-authority.js`. The current
`ThreadManager.registerSnapshot` named-event part saves event references and
guest-clock waits, not this heap. The static coverage inventory explicitly
leaves the heap collections unclassified. The older design inventory's
description of a shared-heap part does not establish current coverage.

No safe authority export/import transaction was implemented in this bounded
investigation. The concrete unfinished seam is ownership and identity binding:

- allocation/read/write requests do not attach allocation ownership metadata;
- CS requests add `processKey + guest process ID` and a connection-specific
  authority session; fresh native processes/connections have different values;
- restore needs an explicit census of serialized owned process/session/TID
  incarnations, a validated binding to fresh owned actors, and transactional
  authority admission/import that cannot overwrite a live unrelated heap;
- the synchronous authority transport has 16 KiB frames; a complete 16 MiB
  byte store and potentially large waiter records need a bounded state transfer,
  without serializing sockets, closures or pending Promises.

The existing restore admission hooks can validate a part before memory and
restore callbacks, but currently have no heap payload or scoped authority
transaction to admit. Raw Map serialization alone cannot provide the required
ownership proof, identity rebind or rollback. The compatibility goal remains
unmet; this note and the reproducers are an investigation handoff, not a fix.

Consequently, wrong-generation/extent, live/free overlap, invalid CS address,
forged owner/TID incarnation, duplicate waiter, stale process and cursor import
tests were not run: no new heap import format was introduced. Public TIDs 1–16,
fresh actual guest Worker snapshot adoption and restored reserved-FIFO state
were not qualified. No broader Windows parity or performance claim is made.

## Validation and limitations

Eight existing focused entries pass: snapshot codec, container format, refusal
allowlist, session preflight, named-event retirement, named-event authority,
global critical section and shared heap. The shared-heap test's old carrier
read is intercepted in the test-only preload and supplied by the existing
independently authored `global-cs-carrier-5620.cjs`; no OS binary is opened.
The test-only preload also awaits normal named-event infrastructure retirement.
Private/global ownership, native Worker/fork behavior and retirement assertions
in the existing tests were left unchanged.

The Node 24.18.1 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
passes. These are baseline checks; no production repair was made.

All 20 native scopes have terminal receipts with `leaked:false`; observed
tracked numeric PIDs are absent. CLI child streams reach actual close/EOF.
Passive observations record 79 actual Worker exits and 75 observed termination
Promise joins across the run. Four naturally exited peer Workers in the
existing global-CS/shared-heap tests lack an observed post-exit terminate join;
this evidence does **not** claim all 79 joins. The original/fresh CLI and owned
external-control scopes do assert their authority/client Worker joins.

Retained harness issues: the first guest completed after two batches, so a
requested save at batch 5 failed with CLI status 3; splitting the guest Sleep
into distinct calls fixed the test boundary. One external-control launcher
exited before supervisor/authority startup because its observation directory
did not exist. One inspection used Node 20 and could not read zstd; subsequent
inspection used the locked Node 24. These are recorded, not runtime repair or
parity evidence. No failed endpoint was reused.

Recovery uses the retained authored EXEs, exact `baseline.wasm`, pins,
relevant Git diffs, and run-local JS helpers. Use a fresh output directory and
fresh private namespace for any new run; old terminal scopes are closed.
No Boat box was created: box ID/state/expiry/stop receipt are all null.
