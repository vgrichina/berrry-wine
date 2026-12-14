# Native writer endpoint snapshot contract (5688)

The retained 5680 difference is consistent with the current **physical CPU
transport binding**, not evidence of a guest APC or logical-counter restore
defect. Exact native snapshot memory compatibility remains unqualified. No
production fix, snapshot mask, new refusal, or identity reset was made.

This investigation concerns diagnostic identity in the Windows 98 emulator's
guest CPU Workers. It executed no guest, game, browser, Wine, host input
capture, remote box, or security workflow, and launched no agents/workers.

## The actual identities

`src/03-registers.wat:writer_cpu_register` explicitly defines 64 real CPU
registrations, not observer arms or lifetime-generation placeholders. Its
instance-local `writer_cpu` begins at zero; a second registration on that
instance traps. Registration increments the shared header counter, claims an
empty row, and writes the endpoint argument supplied by that CPU's Worker.

All byte offsets below are relative to the exported `writer_session_base()`.
The validator resolves the exact retained module's getter, follows its export
wrapper, and reads the referenced immutable global initializer. It checks that
against the consumed compiler facts; it does not copy a region address from
today's build or the earlier diff report.

| Location | Meaning |
| --- | --- |
| header +0x00 | shared registration ID counter, incremented for each registration |
| header +0x04 | active observation session; zero in these checkpoints |
| header +0x2c | committed membership; zero in these checkpoints |
| row +0x00 | real CPU registration ID |
| row +0x04 | current host WorkerLink endpoint token |
| row +0x0c | registration/admission/custody flags |
| row +0x10 | RPC/cache slot, not public Win32 TID |

Rows begin at +0x40 with stride 0x20, so +0x44 is the first row's endpoint.
CPU ID, endpoint token, Node Worker thread ID, RPC/cache slot and public guest
TID are separate identities. The fixture's public TID 2 occupies cache slot 1;
its actual Node Workers have other IDs.

`lib/guest-thread-host.js:WorkerLink` increments `endpointSequence` in its
constructor. This counter belongs to the loaded JavaScript module and is
shared by its hosts/links, rather than a guest thread allocator or serialized
per-process guest counter. `start()` sends that token in `init`.
`lib/guest-worker.js` stores it as `endpointIdentity`, calls
`writer_cpu_register(workerSlot, identity | 0)` immediately after instantiate,
and announces `writerRegistered` with the row, CPU, slot, endpoint and actual
Node `worker_threads.threadId`.

The endpoint number alone is not globally unique across processes. Its
physical meaning is its binding to this live WorkerLink/Worker and module
lifetime. A fresh process may independently allocate the same number. It is
not a saved logical guest identity with an existing namespace mapping API.

## Retained original and fresh continuation

An independently authored read-only validator verified all 497 artifacts in
the sealed 5680 result and checked the selected snapshots against their
checkpoint inventory and decoded chunk hashes. It then compared all logical
memory bytes, including zero pages, without omitting any region.

| Checkpoint | Registration counter | First row: CPU, endpoint, cache slot | Actual guest CPU Worker |
| --- | --- | --- | --- |
| original retired boundary, batch 5 | 1 | absent; every row empty | old Worker 3 exited and terminate promise joined |
| original pending completion, batch 30 | 2 | 2, 2, 1 | replacement Worker 6 |
| original final comparison, batch 50 | 2 | 2, 2, 1 | replacement Worker 6 |
| fresh batch-5 continuation at batch 50 | 2 | 2, 1, 1 | fresh Worker 5, in a different process |

At batch 5 there is no WRKR chunk or META.workers descriptor. The shared
counter is still 1, but actual termination has cleared the old row. The
original next constructor allocates endpoint 2. The fresh process has no
historical WorkerLink and its first constructor allocates endpoint 1. Both
next registrations increment the restored memory counter from 1 to 2 and
claim the first empty row. CPU ID equality therefore does not imply physical
CPU identity equality.

Passive constructor labels identify Worker 3 and Worker 6 as actual
`lib/guest-worker.js` transports. Their recorded ordering is old actual exit,
old terminate-Promise join, public `before-new`, then new `initGuestThread`.
The fresh continuation records only Worker 5. The old endpoint value 1 is
inferred from the constructor/registration source and the one-link history;
5680 did not retain an individual old `writerRegistered` message. The new
endpoint values 2 and 1 are read directly from the snapshots. This distinction
is retained rather than inventing a missing receipt.

Both processes reach public PASS/ExitProcess(37). Public suffix, all named
private fields, all main GLOB chunks, every replacement Worker global and the
fingerprint match. The old callback counter remains zero and the new counter
is one. The complete raw MEMM comparison differs in exactly one byte in one
DWORD: writer-session +0x44, 2 versus 1. Raw memory hashes remain different;
this investigation does not call either comparison exact or a causal RED.

## Why observer-off diagnostics are still serialized

`lib/snapshot/wasm-state.js:saveMemory` saves every nonzero linear-memory
page. `restoreMemory` restores those pages and zeroes other nonzero pages.
There is no writer-region exception. The snapshot twin exports every mutable
global as `__wrg<index>`; Worker snapshotSave enumerates those globals. Thus
the header, CPU rows and `writer_cpu`, `writer_row`, `writer_slot` globals
really are serialized even when the observation session is off. The retained
Worker globals confirm CPU 2, first row and slot 1 on both continuations.

`GuestThreadHost.snapshotSave` describes live Workers and selected link/send
state, but does not serialize `endpointSequence` or `endpointIdentity`.
`snapshotCreate` constructs fresh links before memory restoration;
`snapshotAdopt` adopts saved globals afterward. Other diagnostics explicitly
acknowledge a fresh endpoint: callback observation saves `self` and MIDI
registrations are rebound to the new endpoint. No analogous writer logical
identity mapping is present. The wall-clock-observer refusal covers an
enrolled observation session, not this observer-off registration state.

Consequently, the current ABI cannot promise identical physical endpoint
bytes after a changed host-constructor history. This is a precise limit on
the general snapshot exactness promise, not permission to exclude writer
bytes from it. Restoring this module-global counter to satisfy the comparison
would also affect other hosts sharing that module and would need a separate
owned-namespace contract. No such design was implemented or declared safe.

## Retirement guards and bounded validation

The production broker watches the actual Worker object. It checks announced
row bounds/alignment, slot, CPU ID, endpoint word and Node transport ID.
Retirement first marks the watched owner retired and removes admission; its
row remains allocated until actual termination. After CPU and renderer joins,
the row is cleared only if its CPU still matches that watched owner.
GuestThreadHost returns an RPC slot only after completed retirement and no
remaining live/starting/retiring owner. `retireSlot` advances the broker
generation; pending async responses carry their captured generation.
Worker-scoped retirement and loader replies also check endpoint identity.
None of these guards was changed or tested against a proposed identity remap.

The new retained-evidence validator rejects six malformed admission claims:
stale physical endpoint, wrong registration counter epoch, wrong CPU row
membership, replacement admission before old join, forged public TID mapping,
and reuse of the same physical Worker. It never issues a transport command or
callback. These are **validator negative controls**, not new production
runtime stale-client coverage. Its first static parse attempt failed because
the getter is an export wrapper; both failure streams/receipt are retained,
and the corrected bounded wrapper decoder passed in a separate static scope.

Live-Worker snapshot adoption is outside this proof. In particular, fresh
registration happens before MEMM and global adoption, while Worker-local JS
`writerCpu` and broker watched-entry bindings are not among the saved globals.
Their coherence after live adoption needs its own actual consumption test;
the retired-boundary result cannot qualify that path or justify a rewrite.

## Active prerequisite and publication

The requested new minimal native registration/normal-retirement/fresh-restore
test was not launched. Producer 5672 had not released the working no-heap
native snapshot path when this bounded investigation closed. Its active
heap prepareRestore rejects Worker/tree identity adoption for non-null heap
state with ESHAREDHEAP_IDENTITY. The producer was notified on the board;
neither that guard nor heap service/serialization was bypassed. A new no-op
retirement fast path was visible in the shared source, but that is not an
owner release or a qualified native run. New runtime negative controls and
live writer adoption remain unqualified.

The separate 5664 trace-on failure is still distinct: post-restore
`set_api_log` adds a callExport, advancing THREAD_RPC MAIL 1 to 2. It neither
explains nor repairs this observer-off writer endpoint 2-to-1 difference.

Evidence: `scratch/runs/native-writer-endpoint-restore-20261214T5688/`.
`contract-validation.json` contains exact hashes, checkpoint rows, observed
physical IDs and control results. `validate.cjs` is run-dependent evidence,
not a tracked test reading scratch. Source pins, relevant binary Git diff,
the source archive HEAD and preserved oracle hashes accompany it. No source
tree or media bundle was copied.

Only this note is committed. A build was unnecessary for this notes-only
change; no code-fix/focused-build/CI/performance/Windows parity claim is made.
The single ordinary strict-SSH pull/push attempt and its exact outcome are
recorded in result.json. Foreign WIP and freezes remain untouched. Box ID,
state, expiry and stop receipt are all null.
