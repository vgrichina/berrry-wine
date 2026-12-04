# D3D9 allocated shared material buffers — 2026-12-04

This is Windows game emulator compatibility work. The fixture executes ordinary
compiled x86 public IDirect3DDevice9 vtable calls. `calc.exe` supplies PE loader
context only; its application code does not execute. No game, browser, native
Windows reference, performance measurement or external box is involved.

Evidence: `scratch/runs/20261204-refill-d3d9-shared-material/`.

Existing `test-d3d9-light-state.js` tests linear material storage through private
handler exports, including source independence, defaults, validation and
stateblocks. Other material fixtures cover legacy interfaces or rendering.
The public allocated HEAP_SHARED viewport (`051548ea1`) and scissor
(`fd6cd8be3`) fixtures do not cover material. No equivalent public allocated
shared material regression was found.

On baseline module
`3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`,
the new fixture passes its linear control. Separate fresh supervised processes
then independently fail SetMaterial and GetMaterial with
`ESHAREDHEAP_LINEAR_ACCESS: use authority memory operations`. The failed
instances are discarded, and their receipts report no leaked tracked processes.

The fixture publicly creates a HEAP_SHARED heap and allocates two distinct
84-byte buffers. HeapSize returns 84 and HeapValidate returns TRUE for each.
Each D3DMATERIAL9 starts eight bytes into its allocation, leaving eight guard
bytes on each side. It does not manufacture shared addresses or confuse shared
WASM memory with authority-backed guest allocation.

`test/test-d3d9-shared-material.js` contains one focused regression: linear
control, shared input with linear output, linear input with shared output, then
the shared roundtrip. Seventeen distinct binary-exact float values cover every
RGBA component of Diffuse, Ambient, Specular and Emissive, followed by Power.
The shared value vector is
`[.9375,.8125,.6875,.5625, .4375,.3125,.1875,.0625,
1.9375,1.8125,1.6875,1.5625, 1.4375,1.3125,1.1875,1.0625, 43.5]`.
All 17 DWORD representations must match exactly. Every transfer also checks
immutable source bytes, both neighboring guards, D3D_OK, stdcall stack cleanup,
EBX/EBP/ESI/EDI preservation, bounded guest return and zero outstanding
guest-span scratch bytes. The 24 public calls include freeing both allocations,
destroying their heap, releasing both COM objects and destroying the window.

Only `d3d9_material` changes: authority-backed buffers use a 68-byte
`guest_span_in`, getter writeback releases that span, and the setter releases
its read span after copying into existing live or recorded material state.
The existing linear validation and stateblock paths remain. Protected
`d3d9_viewport`, `d3d9_scissor` and `d3d9_state_bytes` function hashes match
HEAD; concurrent transform, light and clip-plane edits belong to other workers.

The public regression passes on retained preliminary module
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`.
The existing material/light state and stateblock regressions also pass.
Initial mandatory locked builds hit foreign GDI fragment balance and audio
callback-census failures; their owners were notified and the logs retained.
The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes
with source reads x47.932. Its retained candidate module is byte-identical to
the tested preliminary module, so the public result applies to that build.

The material production repair and its dependent regression remain uncommitted
in the shared tree because the resource file also contains foreign work.
This note alone is published. Recovery uses the recorded Git commit, exact
relevant tracked diff, material-only patch, owned new-file patches and compiler
facts. Baseline and tested candidate modules are retained. The loader input is
`test/binaries/calc.exe`, SHA-256
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
Box ID, state, expiry and stop receipt are null.
