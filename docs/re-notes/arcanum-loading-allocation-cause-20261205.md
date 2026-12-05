# Arcanum allocation diagnosis: original cause still unknown

Evidence: `scratch/runs/arcanum-loading-allocation-cause-20261205T211528/`.
This is Windows 98 WebAssembly emulator compatibility engineering. No guest
patch, Wine reference, increased memory, forced release, coalescing change or
peer-arena reclamation was used. All 37 retained original media hashes match
before and after this task.

The hypothesis selected **before execution** was that retired, carved sparse
arenas with zero live charge retain backing because the whole-arena release
predicate cannot accept them. This is a question, not an established defect.
The retained first refusal is between ACK 500 and ACK 505: a 1,048,576-byte
sparse commit envelope at EIP `0x00575370`, caller frame `0x0052419b`.
That envelope is not necessarily the guest's HeapAlloc payload size.
The earlier two original runs remain black/loading failures; descending-rewind
synthetic coverage does not explain their failure.

The source boundary is precise. `heap_sparse_alloc` reports reason 3 after
`virtual_map_commit` fails and the existing release/retry path cannot recover.
`virtual_map_commit_locked` can reject leases, oversize/wrap, map capacity,
recursive prefix/tail placement, backing placement/split, or page publication.
Reason 3 does not distinguish these conditions. `heap_arena_release_free`
requires a retired sparse record with zero live charge, excludes the current
sparse record, and accepts only a first header spanning the whole arena.
Its comments explain why releasing carved arenas can invalidate another
instance's private links. Neither that predicate nor the new rewind proof is
evidence that the original has releasable empty arenas.

The locked full build passes. Canonical module SHA-256 is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
The optional compiler-produced named sibling has identical standard sections;
its names supply global indices only. Execution uses the ordinary canonical
module with the maintained `--snapshot-control` twin and normal host gates.
No module or snapshot identities were rewritten to admit a run. The source
commit, relevant dirty binary diff, compiler facts and exact modules are retained.
Foreign helper resource-name/NC work is byte-exact and no production file changed.

Before Arcanum, a tiny actual CLI fixture passes on Node 24.18.1 with zstd
available: persistent nonce-matched ACKs, at most five total steps per request,
six aggregate steps rejected before transport, balanced keyboard/left/right
edges consumed by the ordinary guest message path, ordinary quit, native zero
and both EOFs. The initial short drain did not yet consume right-button events;
the corrected fixture does. An intermediate suffixed mode missed its execution
branch and was closed by SIGTERM to its owned controller. That failure is kept.
No recorder was used.

**The one authorized fresh original diagnostic failed before the refusal.**
Its recorded argv really contains `--memory-mb=512` and
`--dump-virtual-maps`. At frozen ACK 495 the raw census attempted to read a
`DIRECT_WINDOW` span from the generated JS region mirror, which omits spans.
The control evaluation threw before returning any census. The controller
closed its owned guest using SIGTERM; the CLI then exited zero with both EOFs,
while the controller exited one. There is no ordinary-quit ACK for this scope.
The native supervisor reports no tracked leaks. There was no second original
run, stale endpoint contact, or claim that this diagnostic reproduced the OOM.

The maintained exit-map option did produce **68 map records at batch 495**.
Offline parsing finds 62,902,272 mapped bytes with no backing overlap, backing
high-water `0x0bbfd000`, primary pool end `0x1a000000`, and an untouched
239,087,616-byte suffix. These are pre-refusal observations only. They do not
establish backing availability at the later refusal, allocation/free ownership,
or whether mapped bytes are retained or live. The failed requested guest
address, actual payload size and refusal-specific backing limit remain unknown.

The scratch reader was subsequently corrected to derive spans from retained
compiler facts and to read direct memory/PTEs locally. A further tiny fixture
passes its census at run depth zero, with all exported globals unchanged,
followed by consumed balanced input and ordinary quit/native zero/both EOFs.
An intermediate reader correction still referenced the absent span and failed;
that scope is also retained. No allocator classifier, `get_free_list`, flushing
getter or guest allocator call was used as a passive reader. Fixture success
does not supply the missing original census.

The reproducible blocker is the missing **original first-refusal raw state**:
map/reservation/PTE state, arena bounds/high-water/live charge and every owning
instance's private free-list/bin heads and validated boundaries are needed to
decide the selected hypothesis. The exact executed driver and failed reader
are retained separately from their corrected scratch versions. The single
original-run allowance is exhausted. No minimal emulator defect is proved,
so there is no justified production repair or regression to publish.

No menu, crash-site progress, original save/restore, game WARP or canonical
loader admission was obtained. Both engine CPU results are null. No worker or
box was created; box ID/state/expiry/create/stop receipt are null. All original
scopes use runtime 600 s, admission 180 s and overall 780 s including cleanup,
one globally weighted emulator slot, and a /home disk guard above 1.5 GB.
`result.json` is written last after process/watcher closure and slot release.
