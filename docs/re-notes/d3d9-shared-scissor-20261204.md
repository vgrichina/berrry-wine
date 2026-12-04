# D3D9 allocated shared RECT transfer — 2026-12-04

This is Windows game emulator compatibility work. The bounded fixture executes
ordinary compiled x86 public IDirect3DDevice9 vtable calls, not private WAT
handler exports. `calc.exe` supplies PE loader context only; its application code
does not execute. No game, browser, native Windows reference or performance claim.

Evidence: `scratch/runs/20261204-refill-d3d9-shared-scissor/`.

## Demonstrated failure

The published triangle-scissor regression `ade37c346` and existing
`test-d3d9-viewport-stateblock.js` cover linear RECT storage. No equivalent
allocated HEAP_SHARED scissor round trip was found. The viewport fixture was
inspected read only for its public-call and shared-allocation helpers.

Baseline module SHA-256:
`a2f70e9bfba6dfe5c3dfef949d3ad978a4678f9627f4756e639a5980d3b11a1d`.
The new fixture first passes a linear control. Separate fresh supervised runs
then independently fail SetScissorRect and GetScissorRect with
`ESHAREDHEAP_LINEAR_ACCESS: use authority memory operations`. Both receipts
record exit 1 and no leaked tracked processes; failed instances are discarded.

The fixture calls HeapCreate(HEAP_SHARED), then HeapAlloc for two distinct
32-byte allocations; HeapSize returns 32 and HeapValidate returns TRUE for each.
It never manufactures shared addresses. RECTs start eight bytes into these
allocations. Thus SharedArrayBuffer backing alone is not being mistaken for
allocated authority-backed guest storage.

## Minimum repair and regression

Only `d3d9_scissor` changes in `src/09ae-d3d9-resources.wat`. Shared RECTs use
`guest_span_in`; the getter writes back and releases its span, and the setter
loads four fields and releases its span before validating them. The setter
stores those captured fields into existing live or recorded state. Linear
pointer validation, RECT validation and stateblock behavior retain their
existing paths. Neither `d3d9_viewport` nor `d3d9_state_bytes` changes.

`test/test-d3d9-shared-scissor.js` is one focused regression: linear control,
shared input with linear output, linear input with shared output, then shared
input and output. It verifies all four exact signed LONG fields for valid RECTs
`[3,7,103,179]` and `[11,19,211,229]`; valid coordinates here are nonnegative.
It checks immutable input bytes, eight prefix and eight suffix guard bytes,
D3D_OK, stdcall stack restoration, EBX/EBP/ESI/EDI preservation, bounded guest
return, and zero outstanding guest-span bytes after every public call. Finally
it frees both shared allocations, destroys the shared heap, releases both COM
objects, and destroys the window. All 24 public calls pass on the repair.

Candidate module SHA-256:
`dc67cac7cf7cce8b8a6ebcce1fefeee579fbafee6f03e7b3dc18685c245dd61f`.
Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The original
public triangle-scissor and scissor-clear pixel regressions also pass on this
retained candidate. The existing viewport/scissor stateblock regression checks
linear validation, recorded state, Capture/Apply and empty RECT behavior.

Recovery uses the recorded Git commit, exact tracked diff, owned new-file
patches and compiler-input facts in the evidence directory. The baseline module
is retained compressed; the candidate is retained as `candidate.wasm`. The PE
loader input stays at `test/binaries/calc.exe`, SHA-256
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
No external boxes were created: box ID, state, expiry and stop receipt are null.
