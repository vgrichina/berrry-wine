# D3D9 bound vertex shader DrawPrimitive lifetime — 2026-12-04

Bounded Windows 98 emulator game compatibility investigation. Production code
remained read-only. No defect was reproduced.

Inspected coverage before writing the test: `test-d3d9-shared-vertexshader-output.js`
releases the creator reference while bound, then exercises getter resurrection
and bytecode survival, without drawing. `test-d3d9-shader-objects.js` proves
internal binding and retained IR without drawing. `test-d3d9-gps-vs.js` draws
with the caller reference still held, and releases only after unbinding.
The shader portions of `test-d3d9-gps-streams.js`, `test-d3d9-gps-flat-vs.js`,
`test-d3d9-gps-clip.js`, and `test-d3d9-gps-wbuffer.js` likewise do not establish
the requested release-before-draw transition. Task 1325's
`test-d3d9-bound-shader-render-lifetime-1325.js` exercises a pixel shader and
DrawPrimitiveUP with a fixed vertex stage. No equivalent public vertex shader
bind → caller Release → DrawPrimitive → literal readback → unbind test was found.

Microsoft's [SetVertexShader](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setvertexshader)
documents binding and null unbinding. Its
[reference-counting comparison](https://learn.microsoft.com/en-us/windows/win32/direct3d10/d3d10-graphics-programming-guide-api-features-reference-counting)
explicitly states that D3D9 set functions retain device object references.
[CreateVertexShader](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-createvertexshader)
takes token DWORDs and returns an interface pointer.
[DrawPrimitive](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-drawprimitive)
reads nonindexed primitives from bound streams and requires a vertex declaration
for a programmable vertex shader. These contracts support drawing after the
caller releases its shader reference while the device binding retains it.
The exact zero Release result asserted here checks the emulator's external
reference bookkeeping, not a universal Windows reference-count value.

Read-only implementation inspection found separate external and internal
shader references in `src/09ad-handlers-d3d9.wat`: `d3d9_shader_binding`
increments binding ownership, `handle_IDirect3DShader9_Release` retires external
ownership while preserving a bound object, and `d3d9_shader_unbind` frees it
when both ownership counts reach zero. The public Device9 slots dispatch
through these existing functions; no source patch or function ownership was needed.

`test/test-d3d9-bound-vertexshader-draw-1335.js` uses the real prebuilt module,
an authored synthetic loader PE, public DLL exports and published COM vtable
calls executed as guest x86. Its single shader is supported `vs_1_1`:
`dcl_position v0; mov oPos,v0; mov oD0,c0; end`. The explicit declaration is
FLOAT3 POSITION plus D3DCOLOR COLOR0. A 48-byte managed vertex buffer supplies
three clip-space vertices with green diffuse; c0 is opaque red. An oversized
triangle strictly contains the 4×4 viewport. A lockable A8R8G8B8 target is first
cleared blue, with all sixteen literal blue pixels checked.

The test then creates and binds the shader, releases its sole caller reference,
and issues exactly one `DrawPrimitive(TRIANGLELIST,0,1)` inside BeginScene and
EndScene. No GetVertexShader or AddRef restores an external shader reference
before drawing. Before unbinding, public LockRect readback must contain sixteen
literal `0xffff0000` pixels, different from both input diffuse and clear.
Only afterward does it unbind and check null GetVertexShader output.

Checks cover HRESULTs, published creation/binding/draw slot IDs, stdcall ESP,
preserved arguments and EBX/ESI/EDI/EBP, span cursor retirement, whole generated
x86 code allocations and perimeters, adjacent return-address guards, 3072 lower
and 4092 upper stack guard bytes (ordinary call scratch is reserved below the
arguments), full pointer and LOCKED_RECT output allocations, presentation
parameter perimeters, and full shader/constants/vertices/declaration input
allocations and perimeters. Buffer upload checks all 48 bytes. Readback follows
the returned bounded pitch. One buffer draw, one clear and zero declines are
required. Cleanup ends any active scene, unlocks resources, unbinds shader,
stream and declaration, releases caller buffer/declaration references, restores
the backbuffer, releases surfaces/device/parent, destroys the window, unloads
both DLLs and frees every fixture guest allocation. Final caller resource,
device and parent releases are checked.

Evidence: `scratch/runs/20261204-refill-1335-d3d9-bound-vertexshader-draw/`.
The initial and final new test passed 54 public calls. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed between those runs.
The original shared vertex shader output/lifetime test passed 45 public calls
and seven guarded readbacks in the final supervised scope. Both final tests
loaded module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
All recorded compiler input hashes matched the shared tree when final build
provenance was captured; the evidence retains commit identities, relevant
tracked binary diffs, input hashes, host hashes, owned new-file patches and
finite supervisor receipts. The module was not copied. Rebuild using the
recorded Git base and relevant diff, then compare the module hash; concurrent
foreign WIP means this is not a claim of an independently archived full source
tree. All supervised scopes exited zero with `leaked:false`; sampled actual
free disk remained above 6,000,000,000 bytes. Scope limits are explicit in
`result.json`.

This proves one shader and one public release-before-DrawPrimitive transition
on the local software executor. No browser/WebGL, original game, Windows VM,
Wine reference, threads, reset, asynchronous lifetime across unbind or performance
claim. No module/media/source copies, workers, benchmark boxes or deployment.
Box ID/state/expiry/create/stop receipt are null. Foreign WIP was preserved.
