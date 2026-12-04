# GL texture matrix snapshot roundtrip, 2026-12-04

No compatibility defect reproduced. Production remained read-only. Added one
authored public-API regression in `test/test-snapshot-gl-texture-matrix-1335.js`.

Inspected the snapshot documentation, wasm-state primitives, WAT matrix
push/pop storage, WGL readback and host mode contract. Existing
`test-gl-matrix-stacks.js`, `test-gl-matrix-observer.js`,
`test-opengl-double-matrix-transforms.js`, `test-gl-texcoord4.js` and
`test-wgl-copy-context.js` cover live matrix behavior, but do not roundtrip a
snapshot and verify the lower texture frame by a literal draw after PopMatrix.
Snapshot GPS journal/browser tests cover transport and executor reconstruction;
the existing authored DirectDraw palette test exercises a different API.
The compiled module and snapshot primitives were present.

The test reuses the existing generated PE fixture, resolves real DLL exports
through GetProcAddress, and executes x86 stdcall instructions. It creates a
4x4 drawable and WGL context and uploads a 2x1 RGBA red/blue texture with
NEAREST sampling. Both projection and modelview are identity. Constant texture
coordinates `(0.125, 0.5)` make every covered pixel unambiguous: texture
translation +0.5 samples blue; +0.25 samples red.

The base texture frame translates by +0.5. A pushed frame is replaced with
translation +0.25. Save uses the production in-memory snapshot twin plus
`saveMemory` and `saveGlobals`. After save, PopMatrix and LoadIdentity destroy
the active base translation and depth. Restore recovers mode GL_TEXTURE,
depth two and the exact +0.25 top. A subsequent public PopMatrix recovers
depth one and +0.5, and a fresh draw returns all sixteen literal blue pixels.
The preceding four draws also check every pixel, including the identity
control and restored top. No matrix is repaired or rebound after restore.
Public entrypoints used during continuation are resolved before saving so
the JS lookup cache retains no guest pointer allocated after the saved heap.

Full 128-byte query/readback regions include perimeter guards. The upload's
complete 64-byte region stays unchanged. Each public x86 call checks its
4096-byte caller stack, immutable 128-byte code region, exact stdcall return,
nonvolatile registers and zero guest-span leases/overflow. Cleanup deletes
the texture, unbinds/deletes the context, releases the DC, destroys the window,
unloads DLLs, frees guest allocations and checks audio/span retirement.

Focused run: PASS, 131 calls before teardown, five draws, 80 literal pixels,
124 nonzero 4KiB snapshot pages. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed afterward and left the
same module SHA-256:
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
The in-memory snapshot twin SHA-256 was
`ba82a30bb03af1a0a0f3158c07c5222d713da1e32b5d7b489d4789d2ca248bf3`.

Evidence: `scratch/runs/20261204-refill-1335-snapshot-gl-texture-matrix/`.
The finite native supervisor recorded exit zero, no tracked leaked processes,
and sampled free disk above 6,000,000,000 bytes. One emulator slot was held
only during the focused run; none was held during the build. No source,
module or media copies were made. Git plus the relevant diff and file hashes
record recovery/provenance; foreign WIP was preserved.

Limitations: this is a same-instance memory/globals primitive roundtrip on
synchronous WAT software GL. It does not exercise a WASNAP container, CLI
snapshot session, host-part reconstruction, fresh instance/process, browser,
GPU stream executor, render Worker, original game, Windows reference or
performance behavior. No Wine reference, workers, deployment or Boat boxes
were used (box ID/state/expiry/create/stop receipt are all null).
