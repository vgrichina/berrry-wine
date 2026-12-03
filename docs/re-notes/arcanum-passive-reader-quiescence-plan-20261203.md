# Passive heap reader integration boundary, 2026-12-03

**The smallest supported next implementation is a synchronous observer on the
CLI's local, snapshot-instrumented instance, restricted initially to a runtime
with no independently executing participant sharing its allocation memory.**
The maintained code supplies the raw mutable globals in that configuration and
a suitable place to call the observer. It does not expose a complete passive
reader today. Missing pieces are the adapter, selected-module metadata binding,
and a guarded synchronous observer hook. A normal module lacks several required
exports. Concurrent Worker/browser configurations need additional admission and
hold work; an ordinary pause acknowledgment is insufficient.

This is Windows 98 WebAssembly emulator memory compatibility diagnosis, not
security research. This task performed static source analysis only. It did not
read live memory, compile or instantiate WASM, run games, take snapshots, replay,
benchmark, inspect binaries or change allocator behavior. The published
classifier `b025d36951679fe1b7aa879421ef476ed5ddd1d9` and its completed
[code review](heap-passive-classifier-code-review-20261203.md) are inputs;
synthetic classifier coverage and retained arena censuses were not repeated.

## Source identity and scope

Evidence: `scratch/runs/20261203-arcanum-passive-reader-quiescence-plan/`.
`inputs-before.json` pins the initial selected inputs; `inputs-read.json`
extends that inventory to translation, compiler-facts and render participants.
`inputs-supplemental-before/after.json` add the existing passive render-list
diagnostic, local observation facade and ops evidence instructions. These were
discovered/read before their supplemental pins, then re-read under those pins.
Each inventory hashes bytes before consuming text and re-reads them afterward.
Initial instruction/discovery reads preceded these pins; no pre-initial-read
identity claim is made. `inputs-after.json`, the comparison and relevant binary
Git diffs record subsequent stability or drift. References below are to the
pinned working source, including foreign WIP, not proof of any compiled module's
identity. Git plus those diffs recovers that source reading. No compiled module
was inspected; its identity and every live instance identity remain unavailable.

Read with [memory-map](../memory-map.md), [snapshot](../snapshot.md),
[tracing](../tracing.md), [agent workflow](../agent-workflow.md), the current
AGENTS/CLAUDE indexes and TODOS Dashboard, and the Arcanum
[game](arcanum-demo.md), [execution](arcanum-current-gameplay-20261202.md),
[heap](arcanum-heap-20261202.md), [startup](arcanum-startup-current-20261202.md)
and [retention](arcanum-carved-arena-retention-static-20261202.md) notes.
TODOS's `ARCANUM-CAPTURE-20261202` still says snapshot wiring is absent. Current
`test/run.js:5445,5585,6293,8807–8824` actually prepares/registers the snapshot
twin and enters `snapLoop.top`; this supersedes that source-availability claim,
but establishes no restored Arcanum gameplay or performance result. The separate
Surface7 Windows-reference question is unchanged. No historical guest pointer,
region placement or module was promoted to a current input.

## Exact input/access map

The classifier's contract is `tools/heap-arena-ownership.cjs:24–100`:
three synchronous readers, explicit selected-build metadata and finite limits.
Every field below must come from the **selected owning instance** and the exact
memory it imports. Unavailable never means zero.

| Classifier input | Current declaration / ordinary access | Snapshot-instance access and remaining work |
| --- | --- | --- |
| `heapBase` | `$heap_base`, `src/01-header.wat:2874`; pure `get_heap_base`, `src/13-exports.wat:1344` | Raw exported mutable Global by selected index |
| `heapPtr`, `heapEnd` | `$heap_ptr`, `$heap_end`, header `:2875–2876`; pure `get_heap_ptr` / `get_heap_end`, exports `:1333,1336` | Same |
| `heapArenaRecord` | `$heap_arena_record`, header `:2877`; no dedicated ordinary getter found | Same; cannot substitute a shared cursor or infer this record from its extent |
| `sparsePtr`, `sparseEnd` | `$heap_sparse_ptr`, `$heap_sparse_end`, header `:2885–2886`; pure `get_heap_sparse_ptr` / `get_heap_sparse_end`, exports `:1337–1338` | Same |
| `sparseRecord` | `$heap_sparse_record`, header `:2887`; no dedicated ordinary getter found | Same; cannot reconstruct from an old census |
| `freeList` | `$free_list`, header `:2893`; **`get_free_list` flushes bins**, exports `:1335`. `d3d_render_free_list_diagnostic(1)` also exposes the raw head after a full passive scan (see below) | Read Global directly; do not call the flushing getter. Despite the declaration comment, links are guest header addresses: helpers `:3170,3436–3450` translate them |
| `largeList` | `$heap_large_free`, `src/10-helpers.wat:2537`; no dedicated ordinary getter found | Read Global directly |
| `bins[0..30].head/tail` | All 31 `$heap_bin0` through `$heap_bin30`, helpers `:2952–2962`, each mutable i64; `$heap_bin_get` at `:2964` is internal, not an ordinary export | Read **every** corresponding i64 Global. `u = BigInt.asUintN(64, value)`, `head = Number(u & 0xffffffffn)`, `tail = Number(u >> 32n)`. No Number conversion of the packed i64. Low/high ordering is specified at `:2945` and used by `$heap_bin_push` / `$heap_bins_flush` (`:3038–3065`) |
| Shared table and count | `$HEAP_ARENAS` / `$HEAP_ARENAS_SIZE`, header `:2878–2879`; region declaration `src/00-regions.wat:1025`; no ordinary table-base getter found | Immutable region globals are **not** added by gexport. Resolve the region and size from metadata proven to describe the actual base module; no copied base |
| All record/live words | Helpers `$heap_arena_register_once`, `:1877–1911`: count at table start; records at prefix 16, stride 16, maximum 1024; `+0 base`, `+4 end`, `+8 high`, `+12 live` | Raw unsigned reads from the shared buffer, including unpublished slots' words. Base-last publication and recycled live marker do not supply a generation or owner identity |
| `memoryBytes` | Actual selected `memory.buffer.byteLength` | Capture buffer identity/length and refuse replacement or unsupported size; declaration maximum is not actual size |
| `arenaCapacity`, `recordsOffset`, `recordStride`, `alignment`, `minBlock`, `binCount`, `binMax` | Supported schema is 1024/16/16/8/16/31/256; arena registration above, block validation helpers `:2774–2789`, bins `:2950–2951,3034` | Bind those reviewed schema constants to the selected source/module identity, validate against its facts; no silent defaults for another schema |
| `virtualAllocMin` | **Function** `$virtual_alloc_min`, `src/03-registers.wat:455–464`, depends on instance `$image_base`, `$GUEST_BASE`, direct-window end and `$VIRTUAL_ALLOC_MIN`; not just the latter constant | No dedicated ordinary function export found. Compute its exact unsigned, 64-KiB rounded/capped expression from verified immutable metadata and that instance's raw `image_base` (ordinary `get_image_base` is at exports `:1237`) |
| `nullSentinel`, mapping constants | `$NULL_SENTINEL`, registers `:61`; PTE flags/table constants in header (`$GUEST_PTE_PRESENT` at `:2411`); direct/DIB bounds from selected regions/globals | Immutable initializers/facts needed. `get_guest_page_table_size`, exports `:3265`, supplies size only, not the table base or the complete mapping contract |

`lib/snapshot/wasm-state.js:21–22,148–150,182–194` and
`tools/wasm-replay/gexport.js:gexport` provide the useful primitive: mutable
global index N becomes `exports.__wrgN`, a `WebAssembly.Global`, readable through
`.value` without executing an allocator helper. `prepareModuleBytes` appends
the run-depth wrapper/global before exporting mutable globals; original global
indices stay fixed. `saveGlobals` itself supplies index/value arrays, **not** a
semantic heap-field map. The session does not currently return that semantic map.

Resolve names/indices/types once at launch from the exact selected module's
compiler facts (`docs/watx-facts.md:112–115`,
`tools/watx-src/compiler-codegen.js:6235–6241`). Validate unique expected i32/i64
mutable declarations and actual `__wrgN` objects. Bind base-module artifact SHA,
facts SHA and derived twin SHA; retain transformation identity. The session's
`moduleSha` is the input-byte hash (`session.js:118–123`), not automatically the
derived twin hash. Current source freshness or a generated region mirror alone
does not prove a running module's identity. This task did not validate any facts
artifact and proposes no hard-coded index.

### Translation must be passive even on bad links

`guest_to_wasm` (`src/13-exports.wat:1240`) calls `$g2w`, whose actual authority is
`src/03-registers.wat:352–416`: direct-window arithmetic first, then the special
shared-system-heap handling, DIB window and packed page table. The packed PTE
is authoritative; the allocation record table is not a fallback translator.
`$guest_page_translate` (`:207–219`) is a pure atomic load plus present-bit and
backing/offset extraction. A missing PTE returns the sentinel there.

The exported wrapper is **not generally passive**: `$g2w_miss` (`:258–340`)
invalidates writer observation, can invoke synchronous guest SEH/page-in,
emit imports and zero the sentinel. DIB translation may call `$gps_lazy_access`
(`:412–415`); `$g2w_affine_span` (`:470–503`) also has lazy/census effects.
`guest_read32` calls `$gl32` (`exports:4518`), so it is not the raw linear reader
required here. Do not probe a suspect address using these exports and decide
afterward whether the probe was passive.

The minimal adapter can implement only the accepted direct and packed-PTE
cases as bounded JavaScript loads using verified selected constants and the
selected instance's image base. Match the unsigned direct-window expression
exactly; reject the shared-system-heap and DIB cases after a direct miss in the
first implementation. Those rejected cases stay UNKNOWN rather than falling
through to a coincidentally present PTE. A future complete DIB adapter must
account for armed lazy state without servicing it. Validate each four-byte
span, alignment, unsigned overflow, PTE-cell bounds, present bit, translated
end and sentinel exclusion before reading it. Aligned dwords cannot cross a
4-KiB page, but the adapter must enforce that precondition. Translate the size
and next words separately. No image-relative guess for sparse pointers, no
endpoint-only proof for a longer span, no allocation-table reconstruction.

`readWord` can use `Atomics.load` on the selected buffer's aligned Uint32 view
while the boundary is held. Atomics prevent torn individual words; they do not
freeze mappings or authenticate quiescence. `readInstance` creates a fresh
finite tuple from Global values, preserving explicit unsigned values and all
31 bins. No allocator exports are necessary inside these readers.

There is an existing passive diagnostic precedent:
`src/09ai-d3d-render-lifetime.wat:44–135`,
`d3d_render_free_list_diagnostic`. Its field 1 returns the captured raw
`free_list` head (`:120`), field 11 the table count, and its inline translation
(`:89–97`) bypasses fault/lazy helpers. It does not expose the private bump/record
tuple, large list, bins or a generic span translator. Every field request first
rescans the chain, with nested arena scans; it is not the constant-time root
accessor or budgeted reader needed here. Do not call it from the adapter or copy
its translation into a broader address domain without the shared-system-heap
exclusion. The raw Global path avoids that extra diagnostic walk entirely.

## Lifetimes and actual stop acknowledgments

| Configuration | What current source actually establishes | Integration boundary |
| --- | --- | --- |
| One local CLI instance | `test/run.js:5582–5605` constructs/registers the local main and selects `localMainOwner`; loop-top snapshot hook precedes desktop, callbacks and input servicing (`:8818–8849,8924–8940`). `guest-main-owner.js:createGuestMainOwner` keeps local `run` inline | A **synchronous no-await** callback at this seam can read a same-instance tuple and stable shared mappings if construction/participant guards establish no external participant can execute on this buffer. No new stop RPC is needed for this restricted case. Not yet an exposed observer API |
| Local main plus cooperative guest threads | `thread-manager.js:spawnPending` (`:3684`) constructs separate instances over the same imports/memory; `init_thread`, exports `:2470–2479`, resets private bump/record cursors, not copies of main's roots. `session.js:cooperative` registers each instance; `natives` retains creation order, including exited cooperative instances recreated by `snapshotCreateInstances` (`thread-manager:507–519`) | All such instances are synchronous on the same JS thread. A no-await callback outside every export excludes their execution during its reads, provided all other shared-memory writers are excluded too. Select actual exports by registered instance/tid; never confuse `threads.size === 0` with no historical instance. This is a feasible extension of the local hook, not a peer-absence proof |
| CLI `--threads-serial` | `thread-manager.js:2735` awaits slices in order. Workers remain separate owners; bootstrap, callbacks, send pumps, imports and render work are additional paths | Serial scheduling alone is not an all-participant hold. Use the actual settle/guard path; never substitute main's roots for remote roots |
| CLI free-run guest Workers | `snapshotSettle`, manager `:438–473`, installs `_snapshotSliceHold` via `holdWriterObservationBoundary` (`:2931–2950`); `_freeRunDispatch` (`:2827`) holds subsequent dispatch, while existing slices finish. Backend `snapshotSettle` (`guest-thread-host:2177–2200`) parks send loops and waits for starts, retirements and command replies. Quiesce checks both manager (`:479–503`) and backend (`:2134–2168`) | This is substantive machinery, stronger than queue idle. The hold lasts until registry release (`thread-manager:320–326`, `session:378–380`). It is not a finite-budget passive-observer API: waits are deliberately unbounded, settle can finish allocations/loads, and no classifier command is supplied |
| Worker-owned main / browser host | Worker `instance` is local to `guest-worker.js`; `readExports` / `callExport` (`:2059–2079`) accept **functions**, not Global objects; `readExports` coerces results to u32 and cannot transport a packed i64. `snapshotSave` (`:1491–1569`) can serialize `__wrg` values with explicit BigInt strings | A series of host RPCs is asynchronous, not a synchronous same-instance reader. Run the entire classifier inside the owning Worker in one new read-only command after an authenticated all-participant hold. Main-thread shadow exports are not the owning CPU. Current browser module loading does not automatically use the CLI snapshot twin |
| Render/other participants | Legacy `d3d-render-worker.js:468–497,513–523` instantiates against supplied shared memory, can allocate workspace (`:74–76`) and retains private globals outside session.natives. `d3d-worker-part.js:40–45` drains and requests its state; `d3d-command-stream.js:433–459` waits for READY and COMPLETED through lastSubmitted. Guest-Worker snapshotSave separately drains its encoder (`guest-worker:1528–1534`) | Must enumerate these instances/queues too. A render fence covers submitted batches, not future enqueues by another producer. GPS `gps-part.js:187–213` joins kick tails/journal replies but is not a generic allocator-participant freeze. First adapter should refuse shared-memory render consumers |

The Node GPS render owner is a useful distinction: `gpu-stream-node-worker.js:19–30`
creates its **own** memory/instance and consumes published ring bytes from the
guest memory. It does not share the guest allocator, unlike the legacy render
Worker. Do not count its private allocator as a peer in the guest table, or
generalize that separation to all render modes. The first implementation can
conservatively exclude asynchronous render modes altogether.

`SuspendThread` only changes one record's suspend count
(`thread-manager.js:1204–1225`). CLI `frozen on` only sets `controlFrozen` and
returns (`test/run.js:8595–8610`). Browser hidden pause parks a scheduler
continuation (`host.js:7937–7944`); free-run completion may still dispatch again
(`thread-manager:2842–2853`). None of these return values acknowledges that all
peer commands, render work or mapping writers have stopped. The Worker's
`commandQueue` serializes that Worker's messages (`guest-worker:2093` onward),
not peers; out-of-queue loader replies/retirement are additional lifecycle paths.
Repeated equal reads also cannot establish the boundary or exclude ABA.

Process-tree lockstep is likewise narrower than an allocator freeze:
`process-tree.js:childTop` sends `tree-hello/tree-done` **before** waiting for
requests; child-local snapshot settle occurs only in a save request. Each
save's finally releases that child's registry holds. Thus tree-done does not
prove all of that child's free-run Workers remain parked while another process
is observed. Children ordinarily have separate linear memories, but system-heap
authority/desktop sharing is not a license to assert universal quiescence.
Exclude external/shared allocation authorities from the first adapter.

## Minimal next task and concurrent missing primitive

Implement **one opt-in local CLI passive observation hook**, using the existing
snapshot twin rather than adding dozens of production getters:

1. At preparation, bind the reviewed heap schema, immutable region/constants
   and named mutable-global index map to the actual base and derived twin.
   At instance registration retain actual exports, memory and lifetime identity.
   Start with exactly one local guest instance and no independent shared-memory
   executor, child/authority route or external attachment. Reject unsupported
   topology; do not infer it from an empty control queue or a pause flag.
2. At the loop-top seam, before another guest/host service enters, validate those
   identities and invoke the three-reader adapter and classifier synchronously.
   Use no await, host RPC, dynamic module load, lazy fault service or allocator
   helper during observation. A cooperative extension must inventory every
   registered instance and exclude independently executing writers first.
3. Use explicit `maxRecords <= 1024`, `maxLinks <= 65536`,
   `maxHeaders <= 65536`, `maxSteps <= 1000000`; additionally bound adapter
   startup metadata/participant work and output. A concrete first invocation can
   use 1024/4096/4096/100000 and a fixed 16-KiB summary-output cap, refusing on
   exhaustion. Store only selected identities, summary/counts/first offending
   address and unsupported-case reason. A synchronous read callback has no
   asynchronous boundary acquisition to time out in the one-local-instance case.
4. Test this adapter/integration, not another classifier census: raw roots and
   every packed bin survive unchanged; malformed translation refuses without
   calling any guest export; wrong module/map/instance/buffer identity refuses;
   asynchronous/unsupported topology refuses before readers run. Then focused
   maintained tests and the ordinary locked build, before any separately
   authorized original-game observation. No allocator policy change is included.

For concurrent support, the precise missing primitive is a **finite,
generation-bound all-participant hold with a synchronous observer operation on
the chosen owner**. Reuse snapshot's slice-hold/send-park and completion replies
where applicable, but add an explicit participant inventory covering real main,
cooperative/guest Workers, shared render instances and mapping/allocation host
services; fence new admission/bootstrap/retirement/map changes; join existing
operations to acknowledged safe boundaries; validate identities; run the whole
bounded classifier at its owner; release in finally. Refuse on timeout,
participant change or uncertain completion. A timeout must not be reported as a
successful stop. Merely Promise.racing existing unbounded settle would leave
its continuation running and is not this primitive.

There is relevant bounded admission precedent in
`guest-thread-host.js:attachWriterObservationAtBoundary` (`:931–973`) and
`host.js:6200–6255`: it holds main's next continuation/free-run dispatch, checks
participant identity, `_hostWritesInFlight`, starts, pending commands and
in-flight slices before installing a writer epoch. Its purpose is writer
observation enrollment, not this passive allocator read; its subsequent arm
commands and epoch are not a general freeze of mapping writers. Do not arm that
observer or assert its success as the missing heap boundary. Snapshot settle
also may mutate runtime state while reaching a boundary, and `save` calls
`fpu_sync_images` (`session.js:204–210`); reuse a proven seam/hold, not the full
save operation as a supposedly zero-write reader.

Every result, even `LOCAL_COMPLETE`, retains `peerOwnership: UNKNOWN` and
`releasePermitted: false`. Local complete never proves absent peer ownership,
stale links or handoffs, and authorizes no release, zeroing, flush, coalescing,
reclamation or range reuse. The available local configuration is a concrete
integration target; concurrent support remains unimplemented/unqualified.

## Review and evidence closure

The authored tiny JavaScript shape controls cover packed-i64 unsigned decoding
and synchronous adapter-shape rejection only. They load no classifier, runtime
or module and make no allocator coverage claim. The plan was checked back
against the named source functions and available/missing export distinctions.
No build is appropriate for this documentation-only change. Only this note is
committed; foreign WIP, source, tests, game notes and TODOS are untouched.
Evidence retains exact Git identities/diffs, the owned new-file patch, controls,
publication receipt and final SHA/size/physical-containment readbacks;
`result.json` is written last. Evidence is capped below 10 MB and actual /home
free disk checked above 6 GB. No action was rejected. No box was created: box
ID, state, expiry, creation/deletion times and stop receipt are all null.
