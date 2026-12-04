# Listener GetVelocity shared output — 2026-12-04

No defect reproduced. Production remained read-only; no source ownership was
claimed. Existing listener AllParams coverage includes the requested velocity,
but uses GetAllParameters slot 3. Deferred velocity coverage exercises the
secondary buffer, not the listener's GetVelocity slot 9.

The new `test/test-ds3d-listener-velocity-shared-output.js` creates only a
DirectSound device, primary CTRL3D buffer and listener using public compiled-x86
exports and COM calls. After immediate SetVelocity slot 16 with independent
FLOAT literals (-4.5, 6.25, -8.75), GetVelocity slot 9 returns DS_OK and exact
bytes `000090c00000c84000000cc1` into both ordinary linear memory and an actual
HeapCreate(HEAP_SHARED)/HeapAlloc allocation. There is no Play or audio clock.

Both queries passed complete active/inactive 64-byte allocation guards, a
73-byte shared decoy, descriptor/IID/name inputs, COM output tail, 4096-byte
stack and 128-byte code guards. Calls check stdcall cleanup, nonvolatile
registers and zero retained/overflowed spans. Listener state remains unchanged;
COM references, shared allocations, heap, DLLs and guest allocations are
released. No voice, notification timer or worklet slot remains; audio spies
report zero calls.

Evidence: `scratch/runs/20261204-refill-1235-ds3d-listener-velocity-shared/`.
The focused fixture passed 36 public x86 calls and two queries on an existing
retained module with committed host/JSON isolation at
`b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`. Module SHA-256:
`a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.
The getter, setter and vector output helper match that commit exactly.
The original listener AllParams shared test passed 16 calls on the same
module. References and hashes are retained without duplicate module copies.

The mandatory locked build was interrupted by the disk guard at 6,436,069,376
free bytes, below the required 6 GiB floor, during shared activity. Its process
scope closed with no tracked leak. Build completion is unknown; no current
build pass is claimed. Consequently the new test remains uncommitted with a
reverse-checked patch in the evidence directory; this independent note is
published separately. Foreign WIP was preserved. No clean current-HEAD runtime,
deferred semantics, audibility, performance, gameplay or native Windows
reference claim is made. No box was created; all box fields are null.
