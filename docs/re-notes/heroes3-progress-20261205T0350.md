# Heroes III: TLS-vector failure is allocator lifetime exhaustion

The authentic reload failure from `heroes3-progress-20261205T0328` is a
failed heap allocation during cooperative thread bootstrap. It is not a
failure to reserve a TLS index. This task diagnoses the source and preserves
the qualified capsule; it does not claim to repair reload. Lighthouse sailing
was already completed and is not new progress here.

Evidence: `scratch/runs/heroes3-progress-20261205T0350/`. Original guest
controls exercise Windows 98 emulator compatibility, without game patches,
cheats, forced calls, WARP or CPU capture.

## Source chain and exact capsule

`ThreadManager.spawnPending` creates a fresh WASM instance, initializes its
private heap cursors to zero, and calls `ensure_tls_slots`. The WAT
`tls_ensure_slots` allocates 80 DWORDs through `heap_alloc`; the resulting
allocation, including its header and alignment, is 328 bytes. Its first
allocation reserves a private heap chunk of at least 1 MiB. A registry node
then consumes another 16 bytes including allocator overhead.

Thread retirement in `_dropExitedSlotHandles` frees `stackAlloc` and deletes
the host thread record. It does not publish that instance's unused bump tail
to a surviving free list or retire its TLS storage. `heap_arena_free_tail`
is called when the same instance replaces an arena, but an exited instance
never allocates another arena. The reserved tail therefore remains unavailable
to later instances. Existing guest allocations can outlive their allocating
thread, so freeing entire arenas indiscriminately would be incorrect.

The exact S28042 snapshot is 87,444,795 bytes, SHA-256
`95abcbf38616c1353f024f0d8551444e0827ee0739a331fad8431886dd92b2dc`.
Its unchanged module is
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
`restore/command.json` from the predecessor remains the exact input recipe.
All 47 inherited input pins and all predecessor-recorded runtime sources
matched before investigation; no input was archived or removed.

Read-only inspection of the pinned module's getter bodies identifies the
saved allocator globals without assuming current region addresses. Hashed
META, GLOB and threads HOST payloads show 98 instances, with 100,504,696 bytes
of unused bump tails. Only two cooperative instances have live host thread
records. The other 95 non-running instances retain 98,314,032 tail bytes;
90 of those tails exceed 1,000,000 bytes. One of those instances still has an
exited host record awaiting stack reclamation. These figures describe unused
tails, not all reclaimable bytes or the complete cause of every game heap
allocation. The memory payload was deliberately not decompressed for this
inspection.

The predecessor's original stdout is stronger than its terminal exception:
many ordinary guest allocations were already failing before TLS bootstrap.
Its last `CreateThread` starts at guest `0x0059b830`, followed by refusal to
commit a 1,048,576-byte sparse arena, then refusal of the 328-byte allocation.
`ensure_tls_slots` returns zero and the JS exception closes the runtime.
Increasing TLS index capacity or suppressing the exception would not repair
the preceding heap failures. The old failed scope remains closed; this task
does not repeat its unchanged UI reload.

## Focused regression first

The task-owned `regression.cjs` uses the pinned module, production
ThreadManager and host imports, and an authored synthetic PE with a normal
`ThreadProc` return. It creates threads sequentially, executes each normal
return, verifies stack reclamation and handle removal, and reuses tid 1.
The contract is that this bounded sequence must continue allocating TLS.
It records per-instance TLS pointers and unused tails before asserting that
contract. It reads no game state and makes no guest patch.

The baseline contract fails on thread 349 (iteration 348) with exactly
`Unable to allocate thread TLS vector`. All 348 previous threads returned
normally, reused tid 1, removed their host record and reclaimed their stack.
Each retained an unused 1,048,232-byte tail; the sum is 364,784,736 bytes.
The final two OOM messages match the original failure: a 1-MiB sparse commit
refusal followed by a 328-byte heap refusal. This isolates an emulator
lifetime problem without game loading, UI reload, a Windows reference run
or TLS-index exhaustion. The expected failing regression exits 1, and its
finite native supervisor reports no leaks. It was executed once, before any
new game process in this task.

The 94 instances whose host records were already removed in S28042 retain
97,265,800 unused tail bytes. This is a concrete contributor to the exhausted
backing pool, not a claim that every earlier game allocation failure has
only this cause. A repair should publish unused tails at final retirement,
retire TLS vector/registry/TIB ownership safely, and preserve guest allocations
that other threads can still use. That change crosses allocator and TLS
lifetime boundaries; this task publishes the precise diagnosis and failing
regression without changing production code.

## New UI observation, authentic save and normal restore

Only after the failing synthetic regression closed, a separate fresh ordinary
run used the exact qualified restore command. Holding the ordinary right mouse
button at (200,250) for 22 batches produced a terrain popup, personally viewed
at S28070: **Swamp (digging ok)**. It did not identify a lighthouse visit or
advance the boat. The first two-batch capture preceded the popup; it is not
evidence that the right-button gesture failed.

S then opened the authentic Save screen. SAVE and overwrite confirmation
produced **NEWGAME saved successfully**, personally viewed at S28496. The
owned exported save is 36,586 bytes, SHA-256
`5ddff8cae5fadf58e17bb0de4d440eb6a8ed5e2922baa84247fd16650879beee`.
The known failed UI reload was deliberately not repeated. The original
S28042 remains pinned for testing that exact causal workload.

After dismissing the success dialog, normal snapshot-control completed
**S28567**, done:true with no refusal, 19 host parts and 101 instances.
`new.wasnap` is 86,036,321 bytes, SHA-256
`ad3b2afb478b2b5d47033a1d82edf03ce689e9d59a6f0714e21610ee9d73452d`.
The source advanced 20 batches to S28587, captured and quit cleanly. One fresh
normal `--snapshot-load` of this new checkpoint advanced exactly 20 batches
to **S28587**. Its full PNG is byte-identical to the source comparison and I
personally viewed it. This proves visual continuation, not full memory or
host-state equivalence. Continue that UI-check workload using this run's
`restore/command.json`; use the predecessor's S28042 for the failed-reload
source investigation. Both capsules and all open comparisons remain intact.

Both ordinary guest/native scopes exited 0, acknowledged quit and reached
both output EOFs. All supervisor-tracked processes are absent; owned slot
waiters and the board watcher are closed. The expected failing regression
also closed without leaks. Each execution used one global weighted emulator
slot, finite blocking admission and finite native supervision. The current
whole-batch reservation was 1,055 MB above the actual 6-GB floor at ordinary
launch admission; minimum sampled free space across native scopes was
6,915,035,136 bytes. No workers or boxes were created: box ID/state/expiry/
stop receipt are all null. No automatic-review rejection occurred.

All 47 inherited pins and the exact module/checkpoint identities still match.
All 223 predecessor-recorded runtime source files match both before and after.
Relevant Git identity/diffs and task-owned source are retained as recovery
recipes; historical module source provenance remains as recorded by its owner.
No inputs, modules or peer artifacts were archived, deleted or copied.
Selected named screenshots remain in the owned run. Evidence is below 100 MB,
with the 95.5-MB working guard preserving 4.5 MB for finalization; its oversized
write rejection test passed. Normal snapshot chunks and synchronous/stream
writes use the task guard. The global checker has existing foreign errors;
own schema, references, hashes and closures are checked separately.

This is a documentation-only publication, so no build is required. The only
tracked change is this unique note. The author publishes it with an explicit
own-path commit and immediate strict pinned-SSH pull/push, releases ownership,
writes `result.json` last, and stops.
