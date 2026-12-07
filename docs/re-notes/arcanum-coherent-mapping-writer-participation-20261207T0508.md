# Coherent page and mapping writer boundaries

Worker arcanum0508, 2026-12-07. Run:
`scratch/runs/arcanum-coherent-mapping-writer-participation-20261207T0508/`.
Windows 98 emulator compatibility and performance engineering. No Wine,
Python, agent/worker delegation, WARP, profile, Boat box or heavy capture.
CPU and FPS are null. Arcanum's outstanding allocation/gameplay problem is
not claimed fixed.

This implements production participation starting from the released red
[publisher acceptance](arcanum-page-publisher-writer-integration-20261207T0484.md)
and the [0444 protocol](arcanum-allocator-writer-exclusion-20261207T0444.md).
The old red evidence and historical failures remain unchanged. The adopted
acceptance file now calls actual production publishers and complete mapping
operations; fixture wrappers do not supply their admission.

## Production behavior

`guest_page_clear_range` now returns 1 on success and 0 on refusal. Publish
returns 0 on refusal; protect returns -1. Public boundaries balance their own
writer depth. Private admitted cores do not reacquire admission midway through
an operation. Never-bound legacy execution remains available only with zero
control, zero identity and no retirement. A valid bind attempt latches that
legacy escape closed even if poison or ticket contention refuses the bind.
Detach retains identity; rebind consumes a fresh monotonically issued ticket.
Poison, abandonment and a dead holder's count have no reset/recycle path.

The implemented boundaries cover:

* decommit admission before backing zero and PTE removal;
* complete sparse commit planning, covered-page republication, split commit,
  explicit rollback status and checked release progress;
* reservation placement and the participating Win32 reserve/commit path, with
  reservation ownership published after successful whole-request planning;
* release of every island before forgetting a reservation, with complete
  lease preflight and checked release-one results;
* quartz double mappings, including complete alias validation before cleanup;
* section reserve/commit/free, complete missing-island planning before page
  protection, malformed view-extent rejection and whole-record release checks;
* direct-image protection revalidation after translation and under map lock;
* DLL post-callback retirement of an entire token group before any image,
  lifecycle row or automatic root is cleared.

A bound commit first validates the live map set, request, protection, leases,
record capacity and total missing backing. It plans all missing islands before
claiming backing, zeroing bytes, appending records or restoring PTEs. The plan
uses a single contiguous physical extent for all missing islands; fragmentation
can therefore cause conservative OOM despite sufficient aggregate free space.
The planner derives availability from authoritative live records. It excludes
the caller-owned resident control block and removes intersecting derived hole
entries before reuse. Existing covered live bytes and backing are preserved.
Unexpected failure after a proved apply begins poisons and traps; ordinary
refusals precede the first destructive mutation.

Map-lock acquisition precedes outer admission. A nested writer uses one
bounded CAS or existing same-owner recursion and refuses a busy map lock
without spinning. Ring I/O and DLL retirement refuse an existing outer
admission before guest translation or cache callbacks. Bound apply paths use
resident PTE/lease arithmetic and pure zero helpers; diagnostic modes that
would call imports are refused before admission. No lock upgrade, callback,
import, paging slow path or wait is admitted inside these intervals.

`retireDllGroup` invokes the new native group export after every detach callback
and the existing generation/token/reachability checks. Native preflight covers
every member before applying the first retirement. A refused group fails
explicitly and remains DETACHING; it is not retried or resurrected. Cache
invalidation and host resource callbacks follow native admission release. The
small callback ownership review records this changed production host boundary;
it does not enable nonlocal APIs or claim broader ownership completion.

## Admission remains disabled

Production compactor stable-view admission remains disabled. No production
control allocation or binding is introduced. Heap headers, allocator arenas,
low fixed guest allocation, Win16 reserve publication, host mapped-view
publication, DLL initialization and complete snapshot/worker host lifecycle
still require their own coherent integration before any stable-view reader can
be enabled. Bound private admitted cores are internal, with their documented
map/loader lock and preflight requirements; they are not public bypass exports.

The lifecycle fixture restores saved *detached private globals* and proves
publication still refuses, then rebinds using a new ticket. It does not claim
that restoring an attached snapshot over live peers is supported. The protocol
forbids restoring/recycling shared control state. Fresh host restore admission
is still required before activation. Exact allocation membership, the 262144
visit budget, memory declarations, region sizes and app memory settings are
unchanged. Region edits only name the new admitted mapping owner.

## Verification and limits

The final actual-native fixture has two real instances, one native Node24
worker and one fixed shared 512 MiB memory. It compares all 512 MiB and every
mutable global in both instances on refusal. Its 20 groups and 48 observations
cover contested actual publishers and live mapping operations, a peer-held map
lock under a nested writer, ordinary nested transitions, late-island OOM,
malformed later aliases/views/DLL members, section protection, detach/restore,
trap, terminal poison and normal peer exit retaining poisoned ownership.
Host imports throw if an admitted test path reaches one.

The same fixture also runs against the staged source closure read directly
from Git's index in memory. This excludes foreign uncommitted source hunks.
That closure has 4415 mutable globals per instance; the full shared worktree
fixture has 4417. Both preserve their complete respective global sets.
The existing 23 primitive and 25 nonfaulting reader regressions are retained.
Focused legacy decommit, split rollback, split commit, section free, quartz ring
and six DLL retirement-reader scenarios accompany the integration fixture.
The locked build runs with Node24 explicitly on PATH; no budget ratchet changes.

One original registered Arcanum boot, with real threads and serial scheduling,
exits 0 at batch5000 (22531 API calls). It holds two weighted slots and uses no
input, query, PNG, snapshot or performance observer. This is boot coverage,
with no menu or gameplay claim. It uses build-v8. The subsequent malformed-view
preflight correction is covered by the final fresh native and legacy suites
and build-v9. The final build-v10 follows whitespace cleanup; offline
recompilation proves the canonical module and both full-worktree/staged native
integration modules byte-identical to their tested artifacts. There is no
second original launch.

Native-v2 retains an author-introduced ring invalid-argument regression (8
instead of87); the corrected fresh scopes preserve 87 for invalid rings and8
for admission refusal. That old controller reported outer0 despite the failed
child; native-v3 and later propagate aggregate failure correctly. Preliminary
compiler/launcher and build-gate failures remain in their original files.
Build-v7 inherited system Node20 and is excluded from qualifying evidence;
explicit Node24 locked builds supersede it. No automatic-review rejection was
received, retried, split or bypassed by this task. The first offline byte
comparison omitted the build's layout custom section and failed; a fresh
offline correction applies the canonical section and proves exact identity.
The original failed comparison is retained.

## Recovery and closure

Git is the source archive. The run retains exact modules, compiler-input hashes,
relevant binary Git diffs, the owned new-file patches, controller scripts and
concrete recovery verification. All500 final source/runtime inputs reconstruct
exactly from Git and retained patches. All153 pre-format native WAT inputs and
all153 original-boot WAT inputs also reconstruct exactly; the latter uses the
inverse final metadata-preflight patch. Reconstruct in memory from the recorded Git
base and patches; do not overwrite the shared checkout or copy source trees.
The original prepared installation is hash-pinned by manifest entry and EXE;
its publisher/preparation authentication remains unknown. The original boot
did not time-pin its complete host-JS dependency closure; the final host pins
are recovery inputs, not proof of those original JS bytes. The exact original
WASM, media hashes, arguments and process evidence are retained. Restore that retained
installation by unchanged file sync, never substitute invented media bytes.

All emulator scopes use detached owned controllers, finite 900-second weighted
queues and native supervision with independent finite outer watchdogs and a
/home free-space guard above1.5GB. One shared512 fixture takes one slot; the
original bigMemory app takes two. Children normally quit and join; both output
EOFs, gzip finish/decode, fsync, process closure and flock release are recorded.
No inputs remain held and no endpoint is reused. The board watcher began after
initial edits; that limitation is recorded, and its normal closure is required
before sealing. Other agents' WIP, UT input/perf work, frozen LF20320 producers
and rejected actions **and parts** remain outside this task's edits.

The per-app entry is
`scratch/perf-suite/arcanum_demo/coherent-mapping-writer-participation-20261207T0508.json`.
CPU/FPS, snapshot, box ID/state/expiry/create/delete times and stop receipt are
null. No box was created. `result.json` is written last after publication,
recovery verification and all owned processes, streams and slots are closed.
