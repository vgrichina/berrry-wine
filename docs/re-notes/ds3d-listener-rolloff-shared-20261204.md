# Listener GetRolloffFactor shared output — 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. The exact getter already writes through `$gs32` in
`src/09a8-handlers-directx.wat`.

`test/test-ds3d-listener-rolloff-shared-output.js` exercises published compiled-x86
exports and COM vtable entries. It creates only a DirectSound device, primary
CTRL3D buffer and listener, sets rolloff to literal FLOAT `0.5` immediately
(slot 15), and calls GetRolloffFactor (slot 8) once into ordinary linear memory
and once into a real HeapCreate(HEAP_SHARED)/HeapAlloc allocation. Both return
DS_OK and the independent literal bytes `0000003f`. There is no secondary
buffer, Play, audio clock, game execution or physical audio oracle.

Each query checks the complete active and inactive 64-byte allocations, a
73-byte shared decoy, complete descriptor/IID/name inputs, COM output tail,
4096-byte stack and 128-byte caller code. Calls verify stdcall cleanup,
nonvolatile registers and zero retained/overflowed spans. Listener state is
unchanged by getters. All COM references, shared allocations, heap, DLL loads
and guest allocations are released; no voices, notification timer or worklet
slots remain, and playback/clock spies see zero calls.

Evidence: `scratch/runs/20261204-refill-1226-ds3d-listener-rolloff-shared/`.
The focused fixture passed 36 public x86 calls and two queries on both the
normal build and an existing retained committed-source module with committed
host/JSON isolation. The original
`test/test-directsound3d-listener-allparams-shared.js` passed 16 calls on each.
The retained isolation commit is
`b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`; its exact getter and setter match
the working tree. This establishes independence from foreign WIP, without
claiming a clean current-HEAD runtime or broader DirectSound qualification.

The fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed;
all 152 compiler-input hashes matched at capture. Normal module SHA-256:
`c1abf93ab10944755006926280aa768c1badbd80369b5682df1f55ef56a321d6`.
It is byte-identical to the existing retained conevolume module referenced in
`normal-reference.json`; the redundant owned copy was removed after comparison.
The older committed module, its recovery recipe and SHA-256 are referenced in
`retained-reference.json`. Relevant source diff, build input hashes, receipts,
logs and owned new-file patches accompany the final result metadata.

Limits: the initial build-lock wait was terminated by the 6 GiB disk guard
before any build output, with no tracked process leak. Shared disk activity
also caused a later observed free-space dip below that floor; no emulator scope
was started then, and no unrelated files were removed. Final normal tests ran
after space recovered. The initial read-only handler comparison exceeded
Node's default git-output buffer; an explicit bounded buffer resolved that
preparation failure before runtime. No native Windows reference, deferred
settings, rendering, audibility, performance or gameplay claim is made.
