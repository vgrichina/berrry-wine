# D3D9 same-slot vertex buffer identity, 2026-12-04

Windows 98 emulator compatibility regression coverage. Production remained read-only;
no defect was reproduced and no production fix is claimed.

Inspected first: `test-d3d9-gps-streams.js` (different layouts/strides across
frames), `test-d3d9-fixed-cache.js` (semantic packet constants and cache lifetime),
`test-d3d9-buffers.js` (internal binding retention),
`test-d3d9-stateblocks.js` (buffer replacement changes offset/stride), and
`test-d3d9-shared-stream-output.js` (getter output and returned references).
The basevertex 1310 and bound vertex shader 1335 tests also do not perform this
identity-only draw transition. No equivalent was found in the inspected tests.

Contract: [SetStreamSource](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setstreamsource)
binds the specified vertex buffer, byte offset and stride to the stream; FVF
stride must match the vertex size. The public Device9 vtable slot is 100,
GetStreamSource is 101 and DrawPrimitive is 81. SetStreamSource has five x86
arguments including `this` and cleans 24 bytes including the return address.
`handle_IDirect3DDevice9_SetStreamSource`, `d3d9_buffer_bind`,
`d3d9_stream_slot` and `d3d9_stream_pointer` were inspected read-only: the
binding record stores the buffer, offset and stride and draw preparation resolves
its current buffer data.

`test/test-d3d9-stream-rebind-draw-1338.js` uses the ordinary prebuilt module,
a generated PE fixture, public DLL loading/GetProcAddress and guest x86 vtable
calls. Two distinct simultaneously live managed 80-byte VBs both contain
XYZRHW+DIFFUSE vertices at byte offset 20, stride 20, stream 0. Both are uploaded
before drawing. The only stream binding argument changed between draws is the
buffer pointer. Each draw uses the same primitive type, start and count.

The 4x4 literal masks (R=`ffff4020`, G=`ff20d060`, B=`ff102080`) are:

```text
A           B
RRRR        GGGG
RRRB        BGGG
RRBB        BBGG
RBBB        BBBG
```

Each frame first checks all 16 clear pixels, then all 16 draw pixels through a
public lockable render target. Public GetStreamSource checks pointer/offset/stride
before each draw, balances its returned reference, and proves zero values after
unbind. Full 80-byte VB contents, including the unused offset prefix, are checked
unchanged afterward. Every output allocation has its complete perimeter checked.
Every public call checks HRESULT/return value, stdcall ESP, EBX/ESI/EDI/EBP,
argument preservation, code bytes/perimeter, stack guards and zero outstanding
guest span bytes. Cleanup covers lock/scene unwinding, stream unbind, both VBs,
target restoration/release, returned backbuffer reference, device, parent, window,
DLL references and all fixture guest allocations.

Evidence: `scratch/runs/20261204-refill-1338-d3d9-stream-rebind-draw/`.
The focused run reports 67 public calls, two draws, two clears, zero declines and
both exact frames. Build and final focused outcomes are recorded in `result.json`.
No native Windows reference, WebGL/browser route, shader matrix, performance
measurement, buffer-release-while-bound draw, or device Reset is claimed.
No Boat box was created (ID/state/expiry/stop receipt all null).
