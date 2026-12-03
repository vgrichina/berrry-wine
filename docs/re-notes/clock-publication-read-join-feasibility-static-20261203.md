# Clock publication/read identity: static feasibility, 2026-12-03

**Decision:** an opt-in, bounded version bracket can identify a subset of
`get_ticks` reads while retaining exactly one guest tick load and no wait or
retry. It requires two additional diagnostic atomic loads around that load,
and a shared protocol covering **every writer to the same clock location**.
The current records cannot be retrospectively joined. This is a proposed
diagnostic contract, not an approved production clock change or an H3 cause.
The 4b62dd261 review found no correctness defect; that finding stands.

## Source boundary

This is static compatibility tooling design for the Windows 98 emulator's
Heroes III browser MIDI comparison gap. No guest program was inspected or
modified. Source base: `f7620462b36c1410c715905b57386891f5304a8b`.
SHA-256 identities of the inspected files:

| File | SHA-256 |
|---|---|
| `lib/guest-rpc.js` | `02dd7f1679c16ba4cf65331cf220ffa20faf48c9bf745142633b8971d55ec7b4` |
| `lib/guest-thread-host.js` | `b9cb129fd31a93e641785440d669ea4dd5a337e6b12cf7005bbf5d722615aa8c` |
| `lib/guest-worker.js` | `5ed91b4a6a12e3ba7aae87ae9b0d06ba27f4e6f19c8ff893efa1fcd641fc0c14` |
| `test/test-midi-host-service-timing.cjs` | `7866735449efddab0e3a744ea276d6d18096fa1d65a77c8a861ac6f5e822f0df` |

The exact browser path is `host.js:4150` → versioned
`lib/guest-worker.js`; `WorkerLink.start` constructs that URL, passes the
Worker recorder buffer/capacity and endpoint identity, and Worker `init`
reconstructs the recorder and supplies it to `GuestRpc.createWorkerImports`
(`guest-worker.js:959–1017`). The Worker imports versioned `guest-rpc.js`.
Node uses the same worker file, through `worker_threads`. An overridden
`workerUrl` or CPU-service clock implementation needs its own capability
binding; this note does not assume it follows that path.

`guest-rpc.js:811` loads `v.pub[SLOT.TICK]` once and records afterward.
`views().pub` always points to slot 0's shared control block, including for
nonzero thread slots. `publish` stores before recording (`1701`);
`serveClockAdvance` checks request status, converts/falls back, stores,
records, then responds/notifies (`1618`). Its fallback load and the zero-delta
`advanceGuestTime` read (`617`) are not the sampled `get_ticks` read.
`SLOT.GEN` is unsuitable: input-only publication increments it, explicit
advance does not, and its update does not atomically bind the clock store.

One broker normally services ordinary publication and explicit advancement
from many endpoints on the page's JS agent. Multiple logical requesters are
not simultaneous atomic writers there. However, the API permits multiple
brokers over one memory. The maintained test deliberately constructs these,
and calls a retired broker's `publish`, which still writes the guest tick
although it cannot add clock records. Consequently a per-broker recorder or
owner flag is not an exclusive clock-writer lease.

The maintained timing test checks separate equal-valued stores, one tick load,
bounded sampling, disabled paths, failures, retirement and fresh rings. Its
Worker descriptor reconstruction is synthetic; it does not execute a Worker.
No test was executed here. Existing rings remain `uncorrelated` and their
separate snapshots are not a coherent cut.

## Counterexamples to simpler joins

Here `S(A,t)` is clock store A, `D(A)` its diagnostic record, `L` the guest
load and `Q` an independently stored sidecar sequence. These are allowed
orders, even when every operation is sequentially consistent:

| Proposal | Counterexample and consequence |
|---|---|
| Equal ticks or nearest timestamp | `S(A,7); L→7; S(B,7); D(B); D(read); D(A)` is possible with independent writers and delayed recording. Both stores fit the value; record distance says nothing about read source. Even a single writer gives `S(A,7); L→7; S(B,7); D(read)` when the Worker is descheduled after L. |
| Record sequence written after store | `Q=A; S(B,8); L→8; read Q→A; Q=B`. Reader assigns B's value to A. |
| Sequence written before store | `Q=B; L→7; S(B,8)`. Reader assigns A's value to B. |
| Two equal sidecar reads without an in-progress state | `Q=A; S(B,7); read Q→A; L→7; read Q→A; Q=B`. Equality and value checks both pass for the wrong store. |
| Independent writer versions | Broker A remains stable at version 2 while B stores to the same tick. A's bracket falsely accepts. |
| Multiple writers increment a shared odd/even counter | W1 sets 1 and pauses; W2 increments to 2 before its store; reader sees 2, loads old tick, sees 2. Parity is not mutual exclusion. |
| Wrapped version or slot-only key | Reader sees version 2, pauses through a full wrap, then sees 2 again. Replacement endpoint/owner can also restart sequence 1 on slot 0. Equality authenticates neither lifetime nor event. |

The first row's delayed `D(A)` requires overlapping writers; the second
single-writer example alone disproves proximity. Merely moving a record
before the store exchanges one race for another.

## Smallest sound bounded contract

Use a **separate diagnostic descriptor per clock ownership epoch**, not guest
memory fields: one atomic i32 version plus a fixed table of C immutable
publication descriptions, each with a one-time atomic ready marker
(`1 <= C <= 4096`). Reuse the existing bounded
per-endpoint read budget; add identity fields to sampled read records. The
publication table is separate from the mixed timing ring so unrelated events
cannot evict an identity. No circular reuse is needed in this initial design.

**Identity and ownership.** A collection manifest allocates non-reused session
and realm identifiers; within it a registry keyed by the actual Memory object
and symbolic clock location allocates monotonic memory, epoch, broker and
endpoint identities, refusing exhaustion. Export these bindings. Do not join
independent collection manifests just because local numbers match. The read
key is `(session, realm, memory, epoch, publicationOrdinal)`; a read also
retains its own endpoint, slot and slice sequence. A publication description
names its actual broker writer, source (`publish` or explicit advance), served
slot and actual receiving endpoint where applicable. Neither echoed message
metadata, a guest tick, memory address, URL version nor timestamp is an owner
identity. Slot and endpoint distinguish readers, not the shared clock source.

All cooperating brokers for that Memory must consult the same page-agent
registry on every clock write, including retired brokers and brokers with
their own timing recorder disabled. With no active descriptor, the disabled
route needs no diagnostic buffer or timestamp. Allocate before
readers run; do not hot-arm over uninstrumented readers/writers. Admit one
non-reentrant JS writer agent for the clock. Ordinary publish and advance
are serialized transactions in that agent, with no await or callback inside
the critical bracket. Convert the tick using the existing semantics **before**
opening the bracket; conversions/caller callbacks can reenter before it.
No reader lock, writer spin lock or clock-authority transfer is proposed.

**Writer n, while armed:**

1. Reserve unused ordinal n and table slot n-1 (preallocated).
2. `Atomics.store(version, 2*n-1)` marks an in-progress store.
3. Perform the existing `Atomics.store(pub, SLOT.TICK, tick)` exactly once.
4. Fill immutable description n with that already-converted tick and owner
   fields, then atomically commit its ready marker n. Timestamping is optional
   and separately fallible.
5. Commit with `Atomics.store(version, 2*n)`. Only then proceed to the existing
   explicit-advance result/status/notify steps, if any.

Version 0 means no authenticated publication; -1 is permanently unavailable.
Never wrap, decrement, reset, reuse slots, or reopen a terminal descriptor.
Since C is at most 4096, positive versions cannot approach i32 wrap. Before
the C+1 store, retirement, or loss of coverage, store -1 **before** allowing the
guest store. Guest stores/replies continue with their existing values and
order; diagnostics cease. Failures after opening the bracket must terminally
invalidate it, not leave a fabricated stable commit. Optional timestamp failure
can leave a valid identity with `timestampUnavailable`; if metadata completion
cannot be guaranteed, use -1. Do not let diagnostic failure skip the guest
store or response. A reentrant writer must invalidate the descriptor before
its store; the outer transaction must not subsequently restore a positive
version (use terminal-aware commit, e.g. CAS from its exact odd version).

**Sampled reader:** load version a; execute the original single tick load;
load version b. Return that tick without retry regardless of a/b. Attach the
key only if `a == b`, positive even, within the table bound and matching the
reader's immutable descriptor/epoch binding. Otherwise attach an explicit
unavailable reason (`uninitialized`, `overlap`, `closed`, `unsupported-owner`).
Suppressed reads take the original tick path and have no identity claim.
Record failure consumes the existing sampling budget and loses that sample;
it must not change the returned tick. Recorder overwrite loses read evidence,
not the already-retained publication table. Export loss/suppression separately.

**Ordering proof.** Use standard sequentially consistent JS Atomics for all
version and tick operations. Equal positive even versions, without reuse,
mean no participating writer's odd transition occurred between the reader's
two version loads. The prior writer's tick store precedes its even commit;
the next writer's odd transition precedes its tick store. Thus the original
tick load lies after publication n and before any next store. Identity means
the latest clock publication preceding that load in this atomic order, even
when other stores used the same bits; it does not describe physical cache
provenance. Fill table fields before the even atomic commit, then never write
them again. Export a row only after atomically observing its ready marker n;
this remains safe after terminal closure or a partially filled later row.
A ready row alone does not prove any reader consumed it: require that read's
successful version bracket. Bound checks and immutable storage avoid torn
live-ring descriptions. Unsampled,
overlapping or incomplete observations are never repaired using value equality.

## Lifetime and implementation prerequisites

On owner replacement, invalidate the old descriptor before any new-owner
store, then allocate a fresh epoch/descriptor. An old broker must consult the
registry's **current** descriptor and invalidate it before a stale write;
capturing only its old descriptor is unsound. A late old read may preserve an
already accepted old key; keep its immutable table until ordinary endpoint
joins/final export. No new handshake or forced guest call is needed.
Bound retained descriptors as well as rows: allow, for example, one active
and one retiring epoch per memory. If the retiring endpoints have not joined,
refuse further correlation rather than accumulating descriptors or waiting
in the guest path. Release tables after ordinary joins and final export;
do not reset a descriptor to rearm the same lifetime's exhausted sample.

Snapshot save does not serialize these diagnostic buffers. A restored tick
has no inherited publication identity. Invalidate before any raw memory
restore; quiesce through the existing owner mechanism, attach fresh diagnostic
bindings, and remain at version 0 until the next ordinary participating store.
Do not force a publication to manufacture provenance. Even an in-place restore
on the same Memory requires a new epoch. Preserve old exported observations
as a closed lifetime; never roll back counters/budgets with guest state.

**Exact unsupported prerequisite today:** there is no memory-wide clock
publication coordinator shared by all brokers, retirement and restore, and no
reader descriptor/version bracket in Worker init. The scanned named tick
stores are the two broker sites, but this is not proof against arbitrary raw
memory writes, custom CPU services, alternate agents or uninstrumented restore.
Implementation must bind and cover those boundaries before advertising the
capability. A genuinely concurrent writer in another JS agent cannot use this
single-writer protocol: refuse correlation for that configuration until a
separately reviewed multiwriter protocol exists. Silently serializing guest
writers with a blocking lock would be a semantic change.

This preserves **one tick load and nonblocking return**, not the exact current
instruction path: sampled reads add two diagnostic atomic loads and writers
add version stores/table writes. If “one-load path” forbids even those sidecar
loads, exact identity is unsupported. Packing tick+identity into a new atomic
64-bit publication, a guest handshake, retrying reads, or changing the returned
tick would change the production protocol and is not approved by this note.

## Identity is not duration

A key proves read source, not publication age, host scheduling delay, service
wait attribution, audio causation or freshness in milliseconds. Existing
timestamps occur after stores/loads, so subtraction can be misleading or
negative under descheduling. To bound actual age in a future experiment, take
fallible timestamps immediately before/after both operations in a verified
common monotonic domain: store `[s0,s1]`, load `[r0,r1]`. A sound conservative
interval is `[max(0,r0-s1), r1-s0]`, with clock uncertainty included. Without
domain/precision validation or complete brackets report age unavailable.
The version protocol itself adds no age measurement. A MIDI argument merely
equal to a clock tick is still not an authenticated dataflow join to a read;
that requires a separate binding at the actual argument origin.

## Finite future regression matrix (not executed)

Use controlled barriers at actual atomic boundaries, expected history supplied
independently of the implementation's sequence allocator. Include finite real
Worker controls as well as deterministic authored schedules.

| Schedule/control | Required outcome |
|---|---|
| Three equal-valued ordinary/advance/ordinary stores, reads between | Three distinct keys, exact original signed values; advance response after its store, input-only event adds no key. |
| Writer paused after odd / after tick / after metadata, one reader in each gap | Original value returned once; all in-progress brackets unavailable. |
| Reader paused after first version, writer completes same-valued store | Reader rejects changed versions despite equal tick. |
| Reader paused after tick, writer completes before second version | Read retains its loaded value, rejects identity; no retry or refresh. |
| Two brokers share memory; writes alternate, then stale retired broker writes | Shared ordinals while authorized; stale write closes active epoch before store; no false new-owner attribution. |
| Nested writer during diagnostic callback, outer commit resumes | Terminal state survives outer commit; guest stores/results preserved. |
| Concurrent foreign writer configuration | Capability refused, never “correlated” by two independent stable sidecars. |
| C=1, second store; seeded exhaustion; read paused across closure | No version/slot reuse; old retained row resolves old key, new/racing read unavailable. |
| Read ring overwritten by service events; publication timestamp throws | Explicit read loss; no fabricated pair. Timestamp failure either retains valid timeless row or closes identity as specified. |
| Endpoint replacement reuses slot, same ticks and sequence numbers | Endpoint keys differ; owner replacement changes epoch; late old data never joins new lifetime. |
| In-place snapshot restore repeats identical tick; fresh and old endpoints | Old descriptor terminal before restore, new epoch starts unknown; no cross-restore key or forced publication. |
| Disabled, budget exhausted, diagnostic failure, failed advance guard | No diagnostic work when disabled; bounded sample attempts; exactly one tick load/return per get_ticks; no new RPC/wait; failed guard adds no store/key. |

Acceptance is “every claimed key equals the independently scheduled source
store; uncertainty is explicit”, not merely matching a ring's internal counters.
No build, test, game/browser/emulator, replay or timing run was performed.
No H3 cause, measured age, FPS, audio or performance result is claimed.
Evidence (source identities, relevant foreign working diff, owned note patch,
publication receipt and final hash readbacks) is bounded to 1 MB in
`scratch/runs/20261203-clock-publication-read-join-feasibility-static/`.
No Boat box exists; ID/state/expiry/create/delete/stop receipt are all null.
