# D3D9 shared sampler-state output contract (2026-12-04)

Guest sprite rendering compatibility: a public compiled-x86 COM call to
`IDirect3DDevice9::GetSamplerState` must write one DWORD into an allocation
created by public `HeapCreate(HEAP_SHARED)` / `HeapAlloc` calls.

Coverage search found `test/test-d3d9-stateblocks.js` using private WAT wrappers
and linear outputs, and programmable rendering tests setting sampler state.
Neither establishes this allocated shared-output ABI contract.

`node test/test-d3d9-shared-samplerstate.js` loads the standard compiled module
(optional first argument overrides its path). It creates a small public D3D9
device and invokes published vtable slots through authored x86 instructions.
One successful `SetSamplerState(3, D3DSAMP_MINFILTER=6, D3DTEXF_LINEAR=2)`
precedes two getters: a linear control and an allocated HEAP_SHARED output.
The oracle is the literal little-endian DWORD bytes `02 00 00 00`, independent
of internal state tables. Each getter must preserve eight prefix and twenty
suffix bytes and leave the other allocation unchanged. Public HeapSize and
HeapValidate confirm the shared allocation. Every public call checks bounded
return, stdcall stack cleanup, EBX/EBP/ESI/EDI preservation and zero live span
bytes. Finally the test frees the shared allocation, destroys its heap,
releases device and parent, destroys the window and frees guest allocations.

Evidence: `scratch/runs/20261204-refill-1005-d3d9-samplerstate-shared/`.
The initial fixture run failed its published-method identity assertion because
its slot constants were off by one; it performed resource cleanup. Correct
slots are getter 68 and setter 69, verified against the interface specification.
The corrected fixture passes both outputs. No source change was needed.
Creation parameters, BORDER/mirror handling and other foreign state remain
outside this change. This establishes an API output contract, not gameplay or
pixel-rendering acceptance. No Wine reference or game/browser route is used.

An additional isolated compilation replaces only the two D3D9 fragments with
committed versions in the compiler's in-memory VFS; the source tree is never
rewritten. The same 15 public calls pass in that module too. Other sources and
host imports retain the shared tree state. This confirms independence from
foreign D3D9 edits, including the sampler BORDER range change.

Validation: corrected baseline, committed-D3D9 compilation and post-build
retained module all pass the focused fixture (15 public x86 calls each).
The mandatory locked full build passes. Its first attempt stopped on a foreign
storage callback-census hash during an active edit; that owner repaired it.
Evidence retains both build attempts and the initial fixture error honestly.
