# D3D9 GetPixelShader shared COM-pointer output

Run: `20261204-refill-1036-d3d9-pixelshader-output-shared`.
Fixture: `test/test-d3d9-shared-pixelshader.js`.

The equivalent-coverage search found D3D8 pixel-shader handle coverage and
`test-d3d9-shader-objects.js`, which directly wraps internal handlers and tests
vertex-shader lifetime. Neither covers a public compiled-x86 Device9
GetPixelShader call with an allocated HEAP_SHARED COM-pointer output.

The new fixture uses an authored PE loader image, public LoadLibraryA /
GetProcAddress, Direct3DCreate9 / CreateDevice, and published Device9 vtable
slots 106–108. It uses the ordinary prebuilt module, with no extra WAT or
internal handler exports. Every API and COM call executes x86 instructions.
The configured backend is programmable software rendering; this is emulator
game shader compatibility, with no Wine or Windows reference run.

Two distinct 36-byte allocations contain a four-byte pointer output between
16-byte guards: one ordinary guest allocation and one HeapAlloc allocation
from a HEAP_SHARED heap. Nine successful getter calls cover default NULL,
bound shader, binding-only retention, a held getter reference, and unbound
NULL. Each compares the entire allocation against independent expected
pointer bytes and preserves the other allocation. NULL output returns
`D3DERR_INVALIDCALL` (`0x8876086c`) without modifying either allocation.

One authored valid shader is supported in this configuration:
`ps_1_1; mov r0, v0; end`, encoded as
`[0xffff0101, 1, 0x800f0000, 0x90e40000, 0xffff]`.
The fixture requires real successful CreatePixelShader and SetPixelShader
results. It checks each getter's additional external reference with public
Release, releases the creator reference while still bound, obtains and
releases fresh references from both output locations, then holds a shared
getter reference across unbinding. GetFunction still returns the exact
authored bytecode before final Release. A device AddRef/Release pair also
checks that the internal binding creates no parent reference cycle.

All 51 calls check stdcall stack balance, argument and stack guards, EBX /
ESI / EDI / EBP preservation, bounded return, and zero remaining guest spans.
Cleanup releases shader references, device, parent, window, shared allocation,
heap, loaded DLLs, and all fixture guest allocations. The test never reads
run-specific evidence. Reproduce with `node test/test-d3d9-shared-pixelshader.js`
under a free emulator-slot lock and finite native supervision.

The focused run passed; no production defect was found and production files
were read-only. Evidence retains the tested module, input hashes, exact
relevant Git diffs, new-file patches, logs, supervision receipts, and final
build/publication status in the run's `result.json`. Vertex-shader and shader
constant work is outside this claim. This establishes pointer and lifetime
behavior; it does not establish game rendering or shader draw output.
