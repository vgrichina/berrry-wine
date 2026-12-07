# Resident direct-arena allocation and free participation

Worker arcanum0588, 2026-12-07. Run:
`scratch/runs/arcanum-allocator-header-writer-participation-20261207T0588/`.
Windows 98 emulator compatibility and performance engineering, continuing
[e6a9a16cd49d's mapping participation](arcanum-coherent-mapping-writer-participation-20261207T0508.md).
This implements an allocator/header writer slice; Arcanum's allocation blocker
and gameplay remain unresolved. CPU and FPS are null.

## Production boundary

A previously bound, detached or retired instance cannot take the legacy
`heap_alloc`/`heap_free_impl` path. Its allocation and generic free enter the
existing bounded publication protocol and propagate refusal as zero. The
actual production `guest_alloc` calls this allocator; `guest_free` now returns
the checked generic-free status instead of discarding it. Existing JavaScript
callers can ignore the additional return value; their complete lifecycle and
error handling are not integrated by this change. Public Win32 Toolhelp/heap
handler transactions are also not claimed integrated.

The participating slice serves an already registered resident direct arena:

* bump allocation writes its header, private cursor, authoritative allocated
  end and atomic live-byte charge together inside participation;
* first-fit reuse checks the complete ordinary list before removing a block
  or splitting it from the end, preserving the remainder's link;
* full reused payload zeroing is planned against the entire direct span;
* generic free validates exact allocation membership and the complete list,
  rejects duplicate insertion, then writes its link/root, atomic charge and
  statistic inside the same interval.

There is no production control allocation or binding. Never-bound legacy
allocation, bins, refill, sparse allocation and pressure recovery keep their
existing bodies. A participating request conservatively refuses nonempty
bins/large lists, large allocations, refill, sparse arenas, Global-tag claims,
malformed registry/header/list metadata and exhausted validation work. These
refusals precede destructive writes. This is intentionally a bounded direct
arena slice, not complete allocator activation.

The pure preflight does not update arena hints or counters. It checks the
registry's count and tuple shape, unique covering record and absence of
intersecting reserved records, live-byte bounds, full resident direct span,
exact header traversal from the authoritative arena base and every ordinary
list node. Plausible interior payload is not membership. Cycles cannot escape
the one aggregate 262144 visit budget. No prefix cache or observer assertion
is introduced. The existing compactor's exact membership and 262144 budget
are unchanged.

Apply contains no fallible translation, callback, import, lock acquisition,
paging, wait or allocation. Whole-span bounds are proved before header writes,
zeroing, link changes or cursor/accounting publication. Direct translation
excludes emulator-private regions and the currently owned control bytes.
Ordinary nested entry balances only its own writer depth. Reader-to-writer
upgrade, detached identity, poison and abandoned ownership refuse; no control
reset, owner guessing or recycling is added. Concurrent writers still require
exclusive ownership of allocations they mutate and instance-private lists;
participation excludes readers, not other writers. Double-free across owners,
guest structural stores and unintegrated lifecycle transitions are not made
safe by writer admission alone.

## Admission stays off

Production compactor stable-view admission remains disabled. Bin mutation,
Global mark/claim, shrink/realloc transactions, sparse/large allocation,
registration/refill/release/recycle, low fixed/Win16 reservation, host mapped
views, DLL initialization, render/thread handoff and attached snapshot/worker
host lifecycle still need coherent boundaries. This change does not authorize
a quiescent reader assertion over those writers. Saved detached private globals
in the fixture are not proof of attached snapshot restoration over live peers.

## Verification

The maintained native test uses real `guest_alloc`/`guest_free` exports, two
actual instances (one on a Node24 native worker) and one fixed shared512MiB
memory. Every refused operation compares the complete memory SHA-256 and every
mutable global in both instances. Successful bump, split, whole/non-head reuse
and free transitions compare the exact independently predicted complete-memory
and both-global deltas. Throwing imports and a sealed native call boundary
catch callbacks/paging under admission. Native evidence, focused regressions,
build, publication and closure receipts are recorded in the run.

Native-v1 passed52 checks. A later fixture setup cleared an old detached test
control domain; no peers remained attached, but this was unsuitable lifetime
coverage. Its artifacts remain unchanged. Native-v2 places that domain outside
every subsequent setup span and leaves its bytes untouched. It adds peer
ownership transfer, complete-span refusal cases and the maintained mapping,
primitive, reader and focused legacy regressions. Final native-v3 passes61 checks and300 deterministic mixed production operations
across two instance-owned arenas, including19 address reuses. Refusal checks
hash all512MiB and compare all4417 mutable globals per instance. The same final
fixture passes against the staged source closure without foreign WIP (4415
mutable globals per instance). Native-v2 passes all17 suites, retaining
primitive23, reader25, mapping20groups/48observations and focused legacy tests.
Its production and fixture modules are byte-identical to the final tested WAT.
Locked absolute Node24 build-v2 passes. No implementation changed afterward.

The exact serialized step5000/quit transport passed first on an authored
native PE. The sole original Arcanum scope then acknowledged5000 batches and
normal quit, exit0, with both EOFs and gzip finish/fsync. It used the retained
final module and prelaunch host/media hash pins, taking TWO weighted slots.
No queries, guest inputs, PNG, snapshots or performance measurements were used.
This bounded boot/shutdown observation is not allocation-blocker or gameplay
success. It cannot exercise production admission while binding remains off.

## Recovery and limits

Git is the source archive. The run records exact base commits, relevant binary
Git diffs, the owned new test/note patches, compiler inputs, exact tested modules
and hash manifests. Reconstruct in memory and verify hashes; do not overwrite
this shared checkout or copy source trees. Native scopes have detached owned
controllers, a finite900s flock queue, one weighted slot for the single shared
512MiB fixture, native supervision, finite independent outer watchdogs and a
/home free-space guard above1.5GB. Their normal peer quit, both EOFs, gzip
finish/decode/fsync, child joins and released slots are required evidence.
The board watcher began after initial edits; that limit is recorded.

No Wine, Python, agent/worker delegation, worktree, WARP, profile, benchmark,
Boat box, heavy capture or public deployment is involved. Protected LF20320
producers, Perf0544 adapters, UT input, DK0524 rejected actions and parts,
foreign WIP and historical failures remain outside the owned edits. Box
ID/state/expiry/create/delete times and stop receipt are null. The unique entry
is `scratch/perf-suite/arcanum_demo/allocator-header-writer-participation-20261207T0588.json`.
`result.json` is written last after publication, recovery and owned-process
closure.
