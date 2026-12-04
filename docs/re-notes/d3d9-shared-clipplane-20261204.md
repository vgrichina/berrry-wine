# D3D9 allocated shared clip-plane buffers — 2026-12-04

Run: `20261204-refill-d3d9-shared-clipplane`.

This is guest Windows game compatibility work. The existing public clipping
fixture `test/test-d3d9-gps-clip.js` exercises linear plane inputs and rendered
clipping. It does not check GetClipPlane or allocated HEAP_SHARED buffers.
The published viewport `051548ea1` and scissor `fd6cd8be3` fixtures establish
the public-call and shared-allocation pattern used here. No equivalent
allocated shared clip-plane regression was found.

`test/test-d3d9-shared-clipplane.js` is one bounded fixture. It loads the
existing calc PE only for interpreter context, creates Device9 through public
x86 COM thunks, and calls public HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize
and HeapValidate for two distinct live 32-byte allocations. Each four-float
plane starts eight bytes into its allocation; no reserved unallocated pointer
is used. The plane index is 1. Coefficients are `[1.25,-2.5,3.75,-4.125]` and
`[-5.5,6.25,-7.75,8.5]`, compared as exact float bit patterns.

The fixture checks linear control, shared input with linear output, linear
input with shared output, and a shared round trip. It verifies immutable
input, eight prefix and eight suffix guard bytes, D3D_OK, stdcall ESP cleanup,
EBX/EBP/ESI/EDI preservation, bounded return, and zero guest-span scratch bytes
after every public call. Success also frees the shared buffers, destroys their
heap, releases both COM objects and destroys the window.

Baseline module SHA-256 is
`3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`.
Two separate supervised baseline runs pass linear control, then independently
trap SetClipPlane and GetClipPlane with `ESHAREDHEAP_LINEAR_ACCESS`.
Each failed process scope is closed and its receipt records no tracked leaks.

The repair changes only `d3d9_clip_plane` in
`src/09ae-d3d9-resources.wat`: shared data uses a checked 16-byte guest span,
the getter writes it back, and the setter releases it after copying the raw
coefficients. Device validation precedes acquisition so no invalid-device
return can leak a span. The private-buffer validation path and existing
stateblock destination selection remain. There are no translator, shader or
renderer edits; viewport, scissor, state_bytes, material, light and transform
spans belong to other work and are preserved.

Candidate module SHA-256 is
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`.
The new fixture passes all 24 public calls. The original software GPS clipping
fixture and the published shared-scissor (24 calls) and shared-viewport
(32 calls, including stateblocks) regressions also pass on this retained
candidate. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes;
its module matches the tested candidate and all compiler input pins match the
current source. The first build stopped at another owner's host-audio callback
review gate; that owner supplied the required review before the passing build.

Only this note is published. The resources file contains concurrent transform,
material and light repairs, so committing that whole path would capture other
owners' work. The clip-plane repair and its dependent new test remain
uncommitted in the persistent shared tree. The run preserves the exact
`clipplane-only.patch`, `new-test.patch`, `new-note.patch`, relevant tracked Git
diff, source commit, module, compiler facts and all supervised run receipts.
The isolated clip-plane patch passes a reverse applicability check; protected
viewport, scissor and state_bytes helpers match published main byte for byte.

Reproduce the fixture after building with
`node test/test-d3d9-shared-clipplane.js`; an optional first argument selects a
retained module, and `--get-only` isolates the getter baseline after linear
control. The loader remains `test/binaries/calc.exe`, SHA-256
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
No game or browser route, Windows reference, performance claim, worker or
external box was used. Box ID, state, expiry and stop receipt are null.
