# Scoped shared heap state-transfer core 5656

Implements a versioned, validated, atomic **core API**, not session snapshot
integration. The hermetic CLI state loss and external-peer save-admission bug
proved in [5644](hermetic-global-cs-snapshot-5644-20261214.md) remain open.
This work concerns Windows 98 emulator guest heap and synchronization state.
No operating-system binaries or Windows oracle were used.

## Ownership and API

`new SharedHeap({identities})` creates an explicitly scoped authority domain.
The trusted authority caller supplies its authenticated ownership census, with
records `{process, session, incarnation, threads:[{tid, incarnation}]}`.
Processes are unique; multiple processes may share one connection session.
Every scoped `call`, including allocator and byte operations, must supply
`{process, session, processIncarnation, tid, tidIncarnation}` matching that
census. The CS TID argument must match the supplied actor. Scoped CS records
retain the creator process/session incarnation and each actor's TID incarnation.
The census cannot be expanded by requests or imported records.

Existing unscoped constructors/callers keep their existing behavior. They
cannot export/import through this API. In particular, the production named
event authority still supplies identities only for section operations; it
has no authenticated process/TID-incarnation census for this API. No transport,
broker discovery, session registration or refusal policy was added here.
The scoped constructor is a trusted ownership seam, not authentication for
untrusted identity claims arriving over a socket. Trusted direct allocator and
lifecycle helpers retain their existing purpose; wire requests must use `call`.

- `exportState(identities)` requires the complete registered source census,
  rejects external section references, and returns a detached, frozen v1 graph.
  Metadata contains explicit primitives and arrays. `bytes` returns a fresh
  16 MiB `Uint8Array` on each read, since JavaScript cannot freeze typed-array
  elements. Caller edits cannot change the authority or the exported image.
- `prepareImport(state, options)` validates and constructs an isolated candidate.
  Options are exactly `{sourceIdentities, sourceGeneration, bindings,
  expectedEpoch, expectedGeneration, replace}`. Source generation is separately
  pinned; the expected generation and epoch belong to the target.
  Each binding is `{sourceProcess,targetProcess,threads}`, with thread rows
  `{sourceTid,sourceIncarnation,targetTid,targetIncarnation}`. Both the process
  and thread mappings must be bijections onto the target's complete owned
  census. Target identities cannot retain source process/session/incarnation
  references. There is no PID inference or implicit current TID 1.
- `commitImport(token)` accepts only a token prepared by this target and checks
  the expected epoch/generation again. A nonempty target requires explicit
  `replace:true`; that is permission to replace this entire owned domain, not
  permission to drop another actor from the target census. All destination
  descriptors must be writable data fields before any installation. The
  synchronous commit has no application callbacks or incremental byte copies.
  Successful commit consumes its token and advances the epoch; other prepared
  tokens become stale. Dropping an uncommitted token abandons its candidate.

Epochs conservatively advance for calls and direct allocator/section retirement
operations, including reads through `call`. The trusted authority must serialize
these operations and must not mutate the public backing containers directly
between prepare and commit. This API does not provide synchronization for
arbitrary out-of-band JS mutations of the authority's public internal fields.
The production authority already serializes normal calls; session integration
must arrange the ownership census, participant admission and commit ordering.

The v1 graph contains base/capacity, handle/generation, top, all backing bytes
(including freed/tail bytes), ordered live allocations and free extents,
next-section token, and section address/token/creator/global/owner/recursion/
reserved-grant/ordered-waiter records. No Promise, function, socket, transport
or execution frame is serialized. The existing session codec carries the
plain graph and typed byte array without codec changes.

Validation checks integer limits, eight-byte allocator alignment, four-byte
section alignment, capacity/top, exact live/free coverage with no overlap,
coalesced sorted free extents without a free tail, allocation-backed six-word
section records, unique tokens, creator identities, owner/recursion/grant
consistency, distinct FIFO waiters, and agreement between section counters
and backing bytes. Limits are 4096 processes, 4096 TIDs per process, 4096
waiters per section, capacity/8 allocator rows and floor(capacity/24) sections.
Only the owner-TID word is rewritten if the explicit mapping changes a TID.
Guest retry frames, parked scheduler state and execution contexts are outside
this API and require their own session participants; none are invented here.

Typed errors are `ESHAREDHEAP_SCOPE` (unscoped authority),
`ESHAREDHEAP_EXTERNAL` (missing/foreign/stale actor or census),
`ESHAREDHEAP_IDENTITY` (nonbijective/aliased mapping or wrong authenticated TID),
`ESHAREDHEAP_STATE` (malformed graph, generation mismatch or limits),
`ESHAREDHEAP_TARGET` (nonempty target without replacement or unwritable target),
`ESHAREDHEAP_STALE` (target epoch/generation), and
`ESHAREDHEAP_TRANSACTION` (foreign/consumed token).
These are core API errors, not new snapshot refusal reasons.

## Validation and recovery

Tracked regression: `node test/test-shared-heap-state-transfer-5656.cjs`;
`--model-only` omits the guest harness and `--guest-only` runs its public API
comparison. Two independently scoped core authorities transfer bytes/handles,
allocation reuse, private/global restrictions, recursive ownership, FIFO waits,
reserved grants and creator retirement. Process/session/TID incarnations are
actually replaced; model TIDs 1/2/1 become 9/10/11. Source behavior remains
usable after export. An additional owned peer in the same target authority
prevents replacement by a mapping omitting that peer, retaining its bytes and
recursive ownership through rejection and normal release.

The public check uses the independently authored 5620 PE carrier and real
WAT HeapCreate/HeapAlloc/HeapSize/HeapValidate/critical-section handlers through
a scoped authority adapter. It compares original and imported suffixes,
including sizes, Validate, recursive entry/release/TryEnter and free-list reuse.
Its one guest execution harness is an API caller, not a restored execution
context. No fresh CLI/session snapshot or original/fresh scheduler equivalence
is claimed.

Ignored evidence: `scratch/runs/shared-heap-scoped-state-transfer-20261214T5656/`.
The finite native supervisor receipts, process-close/pipe-EOF records, Worker
observations, causal controls, exact own-path patch and final results live
there. `run.cjs` locks any free pair of emulator slots without partial holds,
checks RAM/disk floors, uses Node 24 with PATH locked, bounds native scopes,
and retains their actual terminal results. The preload supplies the authored
5620 carrier for the old shared-heap regression's Notepad read and joins named
infrastructure. It never opens an OS executable. Preserve the existing 5644
and 5620 fixtures, recovery recipes and pinned module; none are replaced here.

Six added snapshot-coverage entries classify five synchronous validation
locals as transient and candidate waiter maps as derived from the validated
serialized rows. None execute in unscoped production snapshot paths. Existing runtime heap holders remain unclassified; that classification
is deliberately not a claim that the session saves this authority.

Full snapshot integration still needs an authenticated source/fresh ownership
census, bounded authority transport, coordination with execution participants,
and end-to-end fresh CLI proof. External 5644 save acceptance is still a known
bug. No refusal allowlist, fingerprint or mirror was changed. No browser,
original game, remote Boat box, deployment, CI, performance, Windows parity or
clean-module qualification was performed.

Final focused validation passes 36 new checks (35 model checks plus the authored
public guest comparison), and twelve existing entries: global critical section,
shared heap, REP/shared heap, critical-section threading, Worker DLL critical
section, snapshot codec/format/refusal allowlist/session preflight, named-event
retirement/authority/caller-independent. The global-CS regression includes real
Worker and native-process peers, unpromoted cross-process rejection, FIFO,
creator exit and the ordinary private-memory CS path. Node 24 PATH-locked full
`flock /tmp/wine-build.lock bash tools/build.sh` passes.

Exact preimplementation reversion fails on the missing export API. Eight
semantic mutants are killed: missing live allocations (actual public guest
HeapSize/Validate mismatch), old actor identity, reversed FIFO, ignored commit
epoch, partial installation before preflight, missing overlap validation,
missing incarnation validation and lost reserved-grant state. The first
old-identity control exhausted Node's heap while constructing a huge typed-array
assertion diff; an exact bounded byte comparison fixes the diagnostic itself.
That failed scope and its receipt remain retained, distinct from the subsequent
semantic failure. An earlier runner reused an existing receipt path and was
rejected before launching the test; its overwritten first stdout/terminal are
not claimed as intact original evidence. The first receipt remains, and final
checks use unique paths with complete logs. One initial lost-allocation mutant
already failed in guest CS access, before the verifier's narrower expected
failure category; the final public check asserts HeapSize/Validate immediately.
These harness/control failures are not suppressed or counted as passing runs.

Native scopes have finite epoch deadlines and actual process-close/pipe-EOF
records. Worker observations distinguish actual exits from resolved terminate
Promises; existing naturally exiting test peers do not all issue terminate,
so no universal terminate-join claim is made. No Boat box was created: box ID,
state, expiry and stop receipt are all null. Final publication status is in the
ignored `result.json`; foreign shared-tree changes are outside this commit.
