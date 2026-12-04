# D3D9 same-format index-buffer identity rebinding (2026-12-04)

No defect reproduced on the software GPS executor. Production stayed read-only.
The bounded public x86 test is `test/test-d3d9-index-rebind-draw-1346.js`.
Evidence: `scratch/runs/20261204-refill-1346-d3d9-index-rebind-draw/`.

## Existing coverage and public contract

Inspected before implementing:

- `test-d3d9-buffers.js`: internal buffer creation/binding, descriptor, lock,
  interface and lifetime checks; no rendered identity transition.
- `test-d3d9-stateblocks.js`: index identities recorded/applied/captured with
  reference checks; no draws in that transition.
- `test-d3d9-basevertex-indexed-draw-1310.js`: one INDEX32 buffer and one draw
  using negative base vertex and nonzero start index; no identity rebinding.
- `test-d3d9-gps-vs.js`: indexed draws reuse one IB while vertex shader and
  vertex-buffer dirty state change.
- `test-d3d9-gps-streams.js` and `test-d3d9-gps-blend.js`: indexed cases change
  declarations, streams, shader or blend configuration between frames.
- `test-d3d9-shared-index-buffer-output.js`: public GetIndices ownership and
  output guards, without drawing. The recent stream-rebind-1338 suite changes
  VB identity and uses DrawPrimitive, not index-buffer identity.

None is equivalent to this two-draw case. No additional matrix was added.

Microsoft documents [SetIndices](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setindices)
as selecting the index buffer shared by input streams.
[DrawIndexedPrimitive](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-drawindexedprimitive)
reads current streams, with indices relative to BaseVertexIndex, bounded by
MinVertexIndex/NumVertices, and starting at startIndex in the index array.
[GetIndices](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-getindices)
returns an interface reference the caller must release.
Local `09ad` public handlers and `09ae` buffer bind/descriptor logic were read,
as was GPS buffer draw coverage. Public Device9 slots 27/82/104/105 are checked
against the API table before invocation; calls use the object's vtable.

## Single test

The generated minimal PE loads D3D9 and user32 through public loader APIs.
It creates a 4×4 lockable A8R8G8B8 target and one managed 140-byte VB with a
20-byte unused prefix. Stream 0 is bound once, offset 20, stride 20, XYZRHW
plus diffuse color. Six vertices contain two differently shaped and colored
triangles. Two distinct managed 8-byte INDEX16 buffers have identical public
descriptors and payloads `[5,0,1,2]` and `[5,3,4,5]`.

Both draws are exactly `DrawIndexedPrimitive(TRIANGLELIST,0,0,6,1,1)`.
Only SetIndices changes draw state; VB, stream offset/stride, base vertex,
start index, target, FVF and render states stay fixed. Identical clear and
BeginScene/EndScene/readback operations bracket each draw. Getter AddRef/Release
pairs observe bindings without changing selected state. No buffer is relocked
between draws.

All 16 pixels of both frames, including untouched blue, are literal lists:

```text
R R R R     G G G G
R R R B     B G G G
R R B B     B B G G
R B B B     B B B G
```

Here R=`ffff4020`, G=`ff20d060`, B=`ff102080`. Each blue clear control is also
a literal complete buffer. A stale IB would produce the first red triangle
again, failing the second frame. Both public GetIndices identities and the
unchanged public stream tuple are asserted. Whole VB/IB payloads, including
unused prefixes, are compared after both draws.

Every pointer output, descriptor and LOCKED_RECT has its entire 48-byte
allocation checked outside its exact output extent. Presentation parameters
have prefix/suffix guards. Every x86 call checks bounded return, exact stdcall
ESP, EBX/ESI/EDI/EBP, arguments, full code allocation/perimeter, immediate
below-return guard, 3072 lower-stack bytes and 4092 upper-stack bytes, plus
zero public span cursor. The reserved stack working area is not asserted
immutable because callees may use it.

Cleanup in finally unlocks active resources, ends any scene, unbinds indices
and stream, releases getter references and all three buffers, restores the
backbuffer target, releases target/backbuffer/device/parent, destroys the
window, unloads both DLLs and frees fixture allocations. Public Release return
counts are asserted. The success path uses 82 public calls, two GPS buffer
draws, two clears and zero declines.

## Validation and limits

Initial focused run passed on module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
Native supervisor receipts record deadlines, sampled free disk above
6,000,000,000 bytes, process termination and leak status. Each emulator run
holds one global weighted emulator lock; none is held while building.
`flock /tmp/wine-build.lock bash tools/build.sh` passed (wall-time budget
warning only). The final focused run passed with the same module hash and
82 calls. The existing stream-rebind-1338 suite also passed with 67 calls.
All three native scopes exited 0 with `leaked:false`; the complete logs and
receipts are in the evidence folder. Syntax and own-path whitespace checks
passed. No native Windows result was used.
The recorded compiler facts matched all current source input hashes at capture.
The repository-wide evidence checker exited 1 on existing foreign archive
references outside their run directories; bounded excerpts are retained.
There is no global archive PASS claim.

This is synthetic emulator compatibility evidence on the Node software GPS
executor. It is not a native Windows reference, browser/WebGL check, game
playability result, performance measurement, INDEX32 matrix or stateblock
test. Existing foreign source WIP is preserved and its relevant binary diff
and hashes are retained; an unchanged historical module hash alone does not
establish correspondence to every current dirty source input. No module,
media or source-tree copy was made. No workers or Boat boxes were created;
box ID, state, expiry and stop receipt are null.
