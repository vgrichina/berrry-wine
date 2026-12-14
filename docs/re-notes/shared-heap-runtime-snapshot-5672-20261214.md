# Shared heap runtime snapshot integration 5672

This bounded implementation repairs the independently authored 5644 guest's
cooperative, single-process heap/global-critical-section snapshots. Both original
and fresh CLI processes return 37 for the no-waiter and recursive-owner/queued-TID2
cases. Exact preimplementation runtime reversion returns original 37 and fresh
254 in both cases. This concerns Windows 98 emulator guest compatibility only.

The production changes and tests pass the required focused checks and full
build. This is not qualification of heap-bearing native Worker or child-process
snapshots, or a completed external-heap refusal-policy fix.

## Runtime protocol and transaction

The actual ThreadManager snapshot registration installs a heap participant.
Snapshot-active import contexts dispatch heap calls through the manager's owned
client, using the calling instance's real public TID. Thread incarnations belong
to actual manager handles; process identity includes the host birth record and
actual guest process ID. The transport assigns the connection session. No guest
CS argument chooses its own caller identity. Retirement of another TID requires
the actual exited-manager record's cleanup transition.

The authority tracks registered connection lifetimes, prior unregistered use,
and retired participants. Its private owner parentPort control protocol exports
only the exact supplied owned-session census, not every global client. Existing
legacy state can be captured only after all current creators, owners and waiters
match that complete census. The source remains legacy and unchanged; a separate
scoped validation candidate exercises the existing strict graph validator before
export. Legacy requests keep their ordinary non-snapshot behavior.

The host part contains a detached version-1 core image, independently pinned
source generation and census, and manager-handle/public-TID/incarnation rows.
Restore decodes the actual prepared threads part, checks that graph against all
source rows and cooperative instances, creates fresh process/session/thread
incarnations, and supplies an explicit bijection to core prepareImport. The
isolated candidate retains the heap domain/handle/generation, all backing bytes,
ordered live/free allocator state, section records, recursive owner, reserved
grant and ordered waiters. It never clones old process/session tokens into the
fresh authority. Digests canonicalize only the validated explicit identity
bijection; every allocator, synchronization and byte field remains covered.

The session now supports asynchronous part preparation and commit/rollback.
For a real heap import it checkpoints all prior host parts, sparse process
memory, mutable globals, native-instance count, instance bindings and session
flags before creating restored contexts. The authority retains its old pointer
and epoch until all parts restore and all digests match. Any later part, digest
or commit failure restores both the authority and process checkpoint; successful
finish releases the authority rollback lease. The target must be truly empty,
including tail/freed bytes and section-token state. No socket, function or
Promise is encoded.

An unused heap's CS-retirement call is a no-op, so ordinary Worker cleanup does
not manufacture an empty heap or actor and unexpectedly require heap adoption.
The authored 5680 native serial old-Worker-exit/new-Worker-public-TID2 test now
runs its original and all fresh arms to guest 37 without the heap adoption
error. Its existing strict memory difference in the WRITER_SESSION endpoint
word is retained; no reset, mask, fingerprint change or parity claim is made.

## Validation and limits

`test/test-shared-heap-runtime-snapshot-5672.cjs` uses the independently authored
5644 PE bytes, not an operating-system binary. Its default no-waiter and waiter
programs run normal HeapCreate/Alloc/Free/Size/Validate and
MakeCriticalSectionGlobal imports. At the quiet save the main owner has recursion
2 and TID2 is queued. First release retains ownership; final release wakes the
waiter once, with its expected return DWORD. Public suffixes and guest fields
match. An optional later checkpoint proves exact complete MEMM, GLOB and logical
heap bytes/metadata after normal section retirement and allocation reuse. Fresh
process/session/process-incarnation/thread-incarnation records differ while
public TIDs remain 1 and 2. Module SHA is pinned before and after each CLI.

Nine rechecksummed malformed snapshots exercise wrong generation, extent,
free alias, foreign section address, foreign owner, wrong TID incarnation,
duplicate waiter, stale session and mismatched independent source census.
Actual session rejection checks every pre-restore memory page, global, instance,
host state and fresh authority's absence. Additional late host-part restore,
digest and later-part commit failures prove rollback, including failure after
heap installation. These are execution controls, not metadata-only comparisons.
The earlier 5656 strict-core tests still cover reserved grants and broader
identity maps. Runtime snapshot-at-reserved-grant and public TIDs 3 through 16
were not separately qualified here.

A true external legacy peer retains its recursive global CS and 64 sentinel
bytes through ordinary sharing and the snapshot hard error, then releases and
retires normally. The test joins its actual client shutdown and owner retirement.
The hard `ESHAREDHEAP_EXTERNAL` error is a safety boundary, not an approved
snapshot refusal: the 5644 external-save admission/policy bug is **not claimed
fixed**. The owner must first specify an allowed external-heap policy mechanism
if that condition is to become a normal refusal. No named-event reason is
invented, no allowlist is extended and no foreign heap is silently omitted.

Heap-bearing native Workers and child processes still need prepared import
identities from their real lifecycle/transport records before adoption; the
current part explicitly rejects those images. This bounded integration has one
owned cooperative process with real guest threads. It does not claim whole-tree
or real-Worker heap transfer. A prior retired-used heap participant also prevents
export rather than being silently dropped.

## Evidence and recovery

Ignored evidence lives in
`scratch/runs/shared-heap-runtime-snapshot-20261214T5672/`.
The final integration log records both original/fresh successes, all exact-state
comparisons, nine invalid images, three transactional failures and external-peer
preservation. `exact-reversion/` retains the causal original37/fresh254 cases;
its preload compiles the seven exact preimplementation runtime files in memory
from Git, without resetting or copying the source tree. No original game, Wine,
Windows oracle, browser, remote Boat box or deployment was used.

The native supervisor bounds each scope by epoch deadlines and records actual
close and both pipe EOFs. The launcher admits any nonblocking free slot pair,
requires at least 2500 MiB available RAM and the disk floor, and never holds a
partial pair idle. Child CLI terminals pin PID/start and module SHA. Worker
observation files retain actual exit and terminate-Promise joins; final closure
accounting must distinguish any unobserved event instead of inferring it.

The tracked fixtures regenerate the authored PE. `input-recovery.json` maps
retained unique source/restore snapshots to lossless gzip files, with both raw
and stored SHA-256. Exact source patches, final source/module pins, supervisor
receipts, terminal logs and a final result are retained in the same run. Evidence
is never staged. Earlier helper failures are preserved: a mistaken test filename,
a negative test initially expecting host exit 0 rather than 1, and a no-heap
probe whose outer slot pair conflicted with its inner admission (75 WAIT, no
runtime). Each corrected investigation used a fresh scope.

No CI, performance, Windows parity, all-TID, complete Worker/tree, external-policy
or clean-module qualification is asserted.

Final validation: the 36-check scoped-core suite and 13 other focused entries
pass after the no-op retirement change (global CS, shared heap, REP/shared heap,
critical-section threading, Worker DLL CS, codec, refusal allowlist, session
preflight, named-event retirement/authority/caller-independent, CLI authority
retirement and CLI retirement order). The earlier format check also passed.
Snapshot coverage accepts the four new actual holders: the authority's client
map is wiring, two synchronous census maps are transient, and prepared fresh
births are derived from the validated import graph. Existing runtime holders
are not broadly ignored or reclassified.

The first required Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
stopped at callback-census, before compilation, on this feature's two changed
whole-file producers (ThreadManager and worker imports). That failure remains
retained. A subsequent explicit coordinator board clarification permits a new
feature-owned review companion while preserving all existing anchors. The new
`-zzzf.json` companion reviews only these two owned changes and retains pending
invocation ownership. No existing producer anchor, frozen physical zzz1a/zzz2,
or rejected continuation was edited or invoked.

The fresh full locked build **passes**, as do the callback census and snapshot
coverage check. The module SHA-256 remains
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`,
identical to every final original/fresh CLI arm. No clean-module assertion is
made for this shared checkout. The owned implementation, tests, classifications,
review companion and this note are eligible for a code commit. The required
normal pull/push result is recorded in the ignored final evidence; foreign WIP
is never staged or repaired for publication.
