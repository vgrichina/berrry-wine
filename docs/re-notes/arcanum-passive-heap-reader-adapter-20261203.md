# Passive local heap-reader adapter, 2026-12-03

`tools/heap-arena-reader.cjs` supplies bounded `readWord`, `translate` and
`readInstance` interfaces for the existing passive classifier. This is Windows
98 WebAssembly emulator allocator-state diagnosis for old-game compatibility.
It changes no allocation, reclamation, reuse, free, zero or coalescing policy.

**Authentic runtime integration is still missing.** No CLI/session hook,
participant registry, all-participant hold or original-game observation was
added. The ordinary runtime does not call this adapter. A caller-established
synchronous quiescent boundary remains a required premise. A topology descriptor,
callback, pause flag or repeated equal reads cannot establish actual participant
exclusion. Even `LOCAL_COMPLETE` retains `peerOwnership: 'UNKNOWN'` and
`releasePermitted: false`.

The implementation follows [the reviewed plan](arcanum-passive-reader-quiescence-plan-20261203.md)
at `236f52323`, [the original classifier](heap-arena-passive-ownership-classifier-20261203.md)
and [its review](heap-passive-classifier-code-review-20261203.md). It does not
modify those files, the classifier, runtime/session code, WAT or existing game
notes.

## Binding at construction

`registerHeapArenaReader(options)` is a synchronous, launch-time registration
function. It takes selected `baseBytes`, `twinBytes`, `factsBytes`, `globalMap`,
`schema`, `memory`, `imports` and `pins`. Registration must occur at construction,
before executing or publishing this instance to other participants. Instance
construction can initialize imported memory through data segments; it is
distinct from passive observation and must never be used to attach to an
already-running memory as an inspection operation.

The pins explicitly name `baseSha256`, `twinSha256`, `factsSha256`,
`mapSha256`, `schemaModuleSha256` and
`transformation: 'snapshot-prepareModuleBytes-v1'`. The schema is exactly
1024/16/16/8/16/31/256 for arena capacity, prefix, stride, alignment, minimum
block, bin count and maximum bin block. `schemaModuleSha256` must equal the
selected base hash: choosing an artifact reviewed for that schema is the
caller's responsibility. Hash equality binds supplied artifacts; it does not
prove compiler/source provenance, source freshness or review merely because
the caller supplied a matching hash.

The adapter checks the facts' artifact hash/length against the selected base,
unique declaration names/indices, required mutable i32/i64 declarations against
the actual module, and required immutable initializers against actual i32.const
bytes. Region metadata supplies the direct window's zero base and end. It
recreates the maintained snapshot transformation and compares every twin byte.
The finite semantic map has the nine tuple fields, `imageBase`, and `bin0`
through `bin30`; each entry is `{ index, type, export: '__wrgN' }`. Its hash is
SHA-256 of JSON.stringify of that ordered projection (tuple fields in the
classifier's order, then imageBase, then bins in ascending order). Extra caller
map fields are ignored; they never become part of the selection or output.

It constructs the actual `WebAssembly.Module` and `WebAssembly.Instance`
itself, verifies the single selected imported memory, rejects a start function
and retains the actual exported Global objects. Registration does not read
their values. This avoids claiming that a caller's unrelated Module and Instance
belong together: JavaScript has no introspection operation proving that link.
Supplying an existing `module` or `instance` explicitly refuses with
`external-instance-registration-unsupported`. Missing selected artifacts refuse
`selected-build-binding-unavailable`; a normal module with unavailable raw
globals or facts cannot be qualified by filling absent fields with zero.

The returned frozen `selection` carries module, instance, memory, buffer,
lifetime token, frozen derived global map and artifact hashes. Every observation
must present those exact bindings. Replacement, stale lifetime, different map,
or actual memory growth invalidates the selection. `invalidate()` retires it;
this is an integration obligation when its owner disposes the instance. Global
and memory values use intrinsic getters, so own-property shadows cannot supply
substitute values. No existing live runtime instance has been admitted here.

## Synchronous observation contract

The registered handle exposes `classify(request)` and fixed
`sample(request, operation, address, size)` operations. Sampling supports only
the three reader names, with bounded data; it is not a raw dump callback.
The `readers` object is callable only during the internal held interval and
refuses outside it. A request provides:

- The exact `selection` bindings and an explicit topology with
  `kind: 'local-single-instance'`, that actual `instance`, and zero
  `independentExecutors`, `sharedRenderConsumers`, `externalAuthorities`,
  `children` and `attachments`. These are conservative admission checks on the
  declared configuration, **not evidence that its description is true**.
- `acquireBoundary(selection)`, a synchronous host callback returning
  `{ selection, topology, identity, release }`. It must already hold actual
  exclusion on return and maintain it until synchronous `release()` completes.
  `selection` and `topology` are the same objects; identity is a nonempty string
  at most 128 characters. The callback and release must be ordinary synchronous
  functions. The caller must implement their exclusion and lifecycle semantics;
  this adapter does not implement a hold or discover participants.
- Explicit classifier `limits`, `selectedRecord`, `maxReaderSteps` in
  1..1000000, and `maxOutputBytes` in 256..16384. A useful request uses
  classifier limits 1024/4096/4096/100000, 100000 reader steps and 16384 output
  bytes. Classifier limits retain the reviewed maxima
  1024/65536/65536/1000000.

Unsupported topology and known asynchronous/generator callbacks refuse before
invoking readers. A returned promise/thenable from boundary acquisition also
refuses before reading. The boundary is checked again after acquisition;
identity/growth checks recur throughout reads and before returning a result.
Release executes in finally after reader access is disabled. Exceptions and a
promise-returning release invalidate the result. A normal function that lies
about synchronous host behavior cannot be authenticated by inspecting its
JavaScript type; rejecting its eventual promise does not retroactively establish
exclusion. An invalid asynchronous boundary implementation must clean up its
own outstanding work. There is no asynchronous acquisition/hold timeout in this
adapter, and no claim that arbitrary callbacks can be forced to terminate.

## Passive reads and bounds

`readWord` performs one aligned unsigned atomic dword load from the selected
actual buffer, excluding the sentinel and out-of-bounds spans. Atomicity avoids
a torn word; it does not freeze metadata. `readInstance` returns all nine raw
tuple bit patterns as unsigned words and all 31 bins as
`{ packed, head, tail }`. The signed BigInt `packed` is unchanged. Decoding uses
BigInt.asUintN(64), never a Number conversion of the packed value.

`translate(guestAddress, 4)` accepts only nonnull aligned unsigned dwords and
complete spans. It matches the modulo-2^32 direct-window expression and the
reviewed flat packed-PTE present/backing/offset expression. It checks bounds,
page containment and sentinel exclusion. DIB and shared-system-heap ranges
refuse before a PTE lookup, including ambiguous direct overlap. An unsupported
range never falls through to a coincidentally present PTE. Size and next words
are translated separately by the classifier. There is no allocation-table
fallback, image-relative sparse guess, guest export call, g2w fault helper,
flushing census, guest write, lazy service or allocator call during observation.

Startup is bounded to 16 MiB base bytes, 17 MiB twin bytes, 8 MiB facts bytes,
32768 facts globals, 2048 regions, 128 module sections, 4096 imports and 32768
entries per parsed type/function/global/export vector. Only the fixed 41-entry
semantic map and required immutable fields are projected. Metadata spans must
fit actual memory and not overlap the arena table, PTE table or sentinel.
Reader work has its separate finite step cap, including individual Global
loads; the classifier retains its finite record/link/header/step bounds.
Output is a fixed classifier summary or one fixed reader sample. A BigInt-aware
size check refuses on output exhaustion. No lists of observed memory or links
are returned. Exception text is suppressed in diagnostic results.

## Validation and evidence

Run `node test/test-heap-arena-reader.cjs` and
`node test/test-heap-arena-ownership.cjs`. The adapter's 115 authored cases use
small generated modules (all guest function exports trap), actual
WebAssembly.Memory/Global objects and production classifier invocation. The
4-MiB PTE schema accounts for most of each fixture's 66-page memory. Tests cover
all nine tuple fields and all 31 negative/high-bit packed bins, supported direct
and sparse translations, unsigned wrap and final dwords, malformed/null/span/
overflow/unmapped inputs, unsupported ranges with present PTEs, overlapping
metadata/arenas, wrong artifact/map/module/instance/buffer/lifetime identity,
growth, synchronous contract failures, reentrancy, async/topology refusals,
finite proof/reader/output bounds and unchanged memory/globals during passive
operations. The boundary-growth control deliberately grows its fixture before
reading; existing memory bytes are preserved. No tracked test reads scratch or
retained games. The existing classifier's 101 cases also pass.

The full ordinary build passed under the continuously held normal
`wine-build.lock`. Publication uses an own-path commit and prescribed strict SSH
pull/push. Exact receipts and the final outcome are retained in
`scratch/runs/20261203-arcanum-passive-heap-reader-adapter/`, with result.json
written last. Initial instruction/discovery reads preceded the first pins;
20 selected inputs were subsequently pinned and re-read, with before/read/after
comparisons. Git, relevant binary working diffs and owned new-file patches
provide source recovery; no module copies or source-tree snapshots are retained.

No original game/browser/emulator execution, historical module, snapshot
restore/replay, timing, download, key, box, worker or deployment is involved.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.
Evidence remains below 20 MB and free disk above 6 GB. This task supplies a
tested standalone adapter and precise binding refusals, not current Arcanum
qualification or authorization to change allocator policy.
