# D3D9 GetRenderState allocated shared output, 2026-12-04

Run: `20261204-refill-d3d9-shared-renderstate-output`.

No production defect reproduced. Existing `test/test-d3d9-stateblocks.js` and
`test/test-d3d9-light-state.js` query linear output storage; existing shared
viewport/scissor/material/transform/light/clipplane tests do not exercise this
getter with an allocated shared DWORD.

The new public x86 fixture calls Device9 slots 57/58 through the published COM
vtable, sets D3DRS_TEXTUREFACTOR (60) to asymmetric ARGB `0xa17c3e59`, and compares
linear and live HeapCreate(HEAP_SHARED)/HeapAlloc outputs. HeapSize and
HeapValidate confirm the 20-byte allocation. Both outputs match exactly, with
eight prefix and eight suffix guard bytes unchanged, S_OK, stdcall ESP cleanup,
EBX/EBP/ESI/EDI preservation, and zero outstanding guest span bytes. HeapFree,
HeapDestroy, final device/parent Release, and DestroyWindow pass (15 calls).

The existing handler delegates to `d3dim_get_render_state`, whose `$gs32` output
already detects shared-heap addresses and calls host shared authority operation
11 for a four-byte store. No getter/helper, renderer, state_bytes, transforms,
material, light, clipplane, or shader constants changes are needed.

The original stateblock regression also passes (recording/Capture/Apply,
266 MultiplyTransform selectors, device isolation, aliases, invalid input).
The retained initial module SHA-256 is
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`.
Evidence contains the module, relevant Git diff, provenance, logs, native scope
receipts, and owned new-file patches. Reproduce using
`node test/test-d3d9-shared-renderstate-output.js [MODULE]` under an emulator
slot and finite native supervision. The loader is existing `test/binaries/calc.exe`
(SHA-256 `cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`);
no source/media copies, game route, Wine reference, browser, or Boat box used.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed; the output
module is byte-identical to the initial tested module. A fresh public fixture
run against that build also passes. All three native scopes report exit 0 and
`leaked:false`; weighted slots were released. No production files were claimed
or edited, and no authority repair was attempted after the passing control.
