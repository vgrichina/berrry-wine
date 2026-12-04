# Allocated HEAP_SHARED D3DMATRIX buffers — 2026-12-04

Run: `20261204-refill-d3d9-shared-transform`.

This is Windows game emulator compatibility work. The existing transform and
shared viewport/scissor fixtures were read first. Existing transform/stateblock
coverage uses private handler exports and linear guest buffers; no equivalent
public allocated HEAP_SHARED transform roundtrip was found.

One new regression, `test/test-d3d9-shared-transform.js`, uses ordinary x86
Device9 vtable slots 44/45 (SetTransform/GetTransform), selector WORLD (256).
The existing calc PE supplies loader context only. Public HeapCreate with
HEAP_SHARED and HeapAlloc create two distinct 80-byte allocations; public
HeapSize and HeapValidate verify them before access. Matrices occupy 64 bytes
after eight prefix bytes, with eight suffix bytes. No reserved unallocated
shared addresses are used.

The one asymmetric matrix has sixteen distinct exactly representable floats:
`[1.25,-2.5,3.75,-4.125,5.5,-6.75,7.125,-8.25,9.5,-10.625,11.75,-12.875,13.125,-14.25,15.5,-16.75]`.
The fixture checks every float bit, an identity-matrix linear control (which
also excludes a successful no-op shared setter), unchanged input and
adjacent guards, D3D_OK, stdcall ESP, EBX/EBP/ESI/EDI, bounded guest return and
zero outstanding span bytes after every public call. Successful runs free both
shared allocations, destroy the heap, release both COM objects and destroy the
window. An optional `--get-only` after the module path isolates the getter.

Baseline module `3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`
passes the linear control. Separate fresh supervised instances fail the public
shared setter and shared getter with ESHAREDHEAP_LINEAR_ACCESS. Both failures
close their process scopes; neither failed instance is reused.

The minimum repair is confined to `$d3d9_transform`. Shared matrices acquire a
64-byte guest span; setters release the gathered input after copying, and
getters write back and release it. Private translation and stateblock selection
retain their existing behavior. The authority continues to own allocation
validity. Viewport, scissor, state_bytes and renderer code are untouched.

Evidence retains baseline failures, supervision receipts, tested modules,
compiler facts, exact relevant Git diff and owned new-file/minimum patches.
Validation and publication status are recorded in the run's `result.json`.
The final retained candidate passes all 20 public calls. The original D3D9
stateblock/266-selector transform regression and both published shared
viewport/scissor fixtures pass. The mandatory locked full build passes; earlier
foreign GDI fragment and audio callback-review gate failures are retained.

Concurrent foreign material/light/clipplane edits remain in the resources
file. Under the explicit-path commit rule, the transform-only repair and its
dependent new regression remain uncommitted in the shared tree with exact
minimum/new-file patches retained. Only this independent note is published.

No game/browser route, native Windows reference, performance measurement or
external box was used; box ID/state/expiry/stop receipt are null.
