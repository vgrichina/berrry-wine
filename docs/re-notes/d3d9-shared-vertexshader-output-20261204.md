# D3D9 GetVertexShader allocated shared output

Run: `20261204-refill-1036-d3d9-vertexshader-output-shared`.

The existing `test-d3d9-shader-objects.js` exercises private handler exports
and linear output. The D3D8 fixtures cover a different interface. Searching
existing GetVertexShader tests found no equivalent public compiled-x86 query
into a live HeapCreate(HEAP_SHARED)/HeapAlloc allocation.

`test/test-d3d9-shared-vertexshader-output.js` loads an authored deterministic
PE, resolves DLL exports through its public loader IAT, creates an ordinary
HAL Device9, and calls the published COM vtable through compiled x86. It does
not replace an API thunk ID or expose private WAT handlers.

Seven queries cover default null, bound shader and unbound null, with separate
linear and allocated shared outputs. Each checks D3D_OK, the exact four-byte
COM pointer, all 32 surrounding guard bytes and the unrelated allocation.
HeapSize/HeapValidate establish allocation ownership. Every public call checks
stdcall cleanup, argument/stack guards, preserved EBX/ESI/EDI/EBP and zero
outstanding guest-span bytes. A null output checks D3DERR_INVALIDCALL.

The one authored program is vs_1_1 `mov oPos, v0; end`, using the token sequence
already accepted by the shader-object test. Creation must succeed; the test
does not convert unsupported shader creation into a passing skip. After
binding, it releases the creator reference. Each ordinary bound query obtains
and releases its own returned reference. A final shared-output reference
survives unbinding, returns the original authored bytecode through public
GetFunction, supports AddRef/Release and is finally released. Device and parent
final releases, window destruction, heap allocation/free, heap destruction,
DLL unloads and guest allocations all close in cleanup.

The focused fixture passed 45 public calls against module
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`.
No shader output defect was found, and production remains read-only. This is
an emulator API contract test, with no rendering or original-game claim.
Two initial fixture runs stopped before shader queries due to a missing local
COM-call helper; their failed receipts remain in the run folder. The corrected
fixture passed with full cleanup. The first mandatory locked build stopped at
the concurrently edited GetFileAttributesExA/W export gate; that failure is
retained separately and does not qualify as build acceptance.

After the export owner repaired its gate, the mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` retry passed. The final module
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`
also passed all 45 calls, with full cleanup. Its retained compiler facts match
all 152 source inputs at capture. Twelve relevant shader functions match HEAD;
this test needs no uncommitted shader repair. Test-tier membership passes.
