# D3D9 GetLightEnable shared BOOL output

Run: `20261204-refill-1005-d3d9-lightenable-shared`.
Purpose: emulator guest lighting compatibility.

Coverage search found `test/test-d3d9-light-state.js` calling private wrappers
with linear outputs, and `test/test-d3d9-shared-light.js` testing D3DLIGHT9
structures. Neither establishes the public allocated shared BOOL contract.

The new focused fixture, `test/test-d3d9-shared-lightenable.js`, loads the
normal compiled module and uses guest x86 calls through the published COM
vtable. It creates a non-pure Device9, invokes LightEnable(7, TRUE) once, then
queries GetLightEnable into a linear control and a public HeapAlloc allocation
from a HEAP_SHARED heap. HeapSize and HeapValidate confirm the live allocation.
The BOOL starts at zero; both getters must return D3D_OK and write a nonzero
32-bit BOOL. No exact enabled representation or equality between enabled
representations is asserted. Eight bytes before and after each output, plus
the entire other allocation, must remain unchanged.

[Microsoft GetLightEnable documentation](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-getlightenable)
defines enabled as nonzero and disabled as zero.
[LightEnable documentation](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-lightenable)
permits establishing a light by enabling a previously undefined index.
No Windows or Wine reference run was used.

Every public call checks stdcall ESP cleanup, EBX/EBP/ESI/EDI preservation,
bounded guest return and zero guest-span cursor. Cleanup frees the shared
allocation, destroys its heap, releases both COM objects, destroys the window
and frees all fixture guest allocations. The fixture makes 15 public calls.

Baseline module `70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`
passes the linear control but throws ESHAREDHEAP_LINEAR_ACCESS on the shared
getter. Cleanup passes and the failed process scope closes normally with
exit 1 and no tracked leaks. The existing helper passes this BOOL through
process-linear translation.

The narrow repair adds an isolated op3/shared branch to `d3d9_light` in
`src/09ae-d3d9-resources.wat`: acquire a four-byte guest span, look up the
existing light, write its enabled field and write back exactly four bytes.
A missing light releases the span and retains D3DERR_INVALIDCALL. Existing
light-structure operations and creation parameters/state code are preserved.

The focused fixture passes against both the shared checkout build
`25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df` and an
isolated module using committed resource code plus only this branch
(`b6dd42b9f146b7c578062aadb69362431911e8a6e7ed751fa83a3b9b23621be1`).
Other source files and host imports remain those of the shared checkout in
that isolation test. The original light-state and shared-light fixtures pass.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.

The resource file contains foreign uncommitted light/material/clip/transform
and sampler changes. Therefore the source repair and its dependent new test
remain uncommitted in the shared tree; this independently ready note is the
only publication. Evidence retains the minimal `own-source.patch`, the new
test/note patches, exact relevant Git diffs, source hashes, tested modules,
logs and finite supervision receipts. Apply the minimal branch patch to the
recorded baseline resource file to recover the isolated source; use the
retained compile recipe for the module. All evidence is under the run folder
in `scratch/runs/`; the tracked fixture never reads that folder.

No game/browser route, worker, benchmark box or deployment was created.
