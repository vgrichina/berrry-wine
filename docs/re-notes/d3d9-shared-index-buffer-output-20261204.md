# D3D9 GetIndices allocated shared output, 2026-12-04

Run: `20261204-refill-d3d9-shared-index-buffer-output`.

This bounded investigation tests the emulated Windows D3D9 COM API needed for
original game rendering. Existing `test-d3d9-stateblocks.js` covers GetIndices
with linear output and stateblock/buffer ownership; `test-d3d9-buffers.js` covers
buffer resources. Neither supplied an allocated HEAP_SHARED public getter case.
`test-d3d9-indexed-get-coverage.js` tests a JS operation observer, not this COM API.

The new `test/test-d3d9-shared-index-buffer-output.js` exercises published x86
COM vtables using the ordinary module, creates an actual D3DFMT_INDEX16 index
buffer and binds it with SetIndices. It independently allocates a linear output
and a public HeapCreate(HEAP_SHARED)/HeapAlloc output, checking HeapSize and
HeapValidate. Each getter writes exactly one DWORD at offset eight in a 20-byte
allocation, preserving every other byte in both allocations.

The unchanged baseline module `7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`
passes all 27 public calls. Checks cover exact pointer, S_OK, null-output
D3DERR_INVALIDCALL without writes/AddRef, stdcall ESP, EBX/EBP/ESI/EDI, zero span
scratch, bound/unbound outputs, exactly one returned external reference, public
Release, and an owned returned pointer that survives releasing the creator and
unbinding (public AddRef/Release remains usable). All COM references, the shared
heap, window and fixture linear allocations are released.

No production repair is justified: GetIndices already uses `$gs32`, whose
shared-address path writes a DWORD through `$host_shared_heap` operation 11.
No production source was claimed or edited. Shader constants, other getters,
foreign resource changes and rendering are untouched. This proves this API
case; it does not claim an original game's rendered scene was run.

Evidence contains supervised runtime receipts, baseline/focused logs, the
mandatory locked build log, exact relevant Git diff, new-file patches, and the
tested module. No Boat box, game/browser route, Wine reference or worker was
created. Box ID/state/expiry/stop receipt are null.

Focused checks: the public fixture (27 calls), original stateblocks (266
MultiplyTransform selectors), and original vertex/index buffer tests pass.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed (source reads
x47.933). The final ordinary module
`f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`
also passes all 27 public calls. Its different hash includes concurrent work;
this task made no emulator change. Runtime Git diff and build facts are retained.
