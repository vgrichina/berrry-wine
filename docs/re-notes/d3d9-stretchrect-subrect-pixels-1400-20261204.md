# D3D9 StretchRect subrect pixels, 2026-12-04

Stopped: filtered StretchRect is not advertised by the public capability
implementation. Production remained read-only. No regression test is added.

The requested case was not equivalent to existing coverage:

- `test/test-d3d9-gps-rt.js:184` uses whole source rectangles, POINT and LINEAR,
  destination subrects, and an archived emulator oracle.
- `test/test-d3d9-gps-present-stretch.js:79` uses whole-source LINEAR scaling.
- `test/test-gpu-stream-webgl-copy-stretch.js:44` explicitly limits its cases to
  whole-source rectangles; it compares executors rather than public COM calls.
- `test/test-d3d9-render-target-readback.js` checks an asymmetric literal 5x4
  Clear/readback image, output guards, x86 COM ABI and cleanup, without StretchRect.
- The GPS lock/readback suite covers synchronization, not the requested subrect
  pixel mapping. Device-compatibility coverage rejects unadvertised 565 conversion.

The [public StretchRect contract](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-stretchrect)
requires DEFAULT surfaces and appropriate filtering capability flags.
[D3DCAPS9](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9)
defines MAGFPOINT in StretchRectFilterCaps as support for POINT magnification.
Source inspection of `$d3d9_fill_caps` in `src/09ad-handlers-d3d9.wat:946`
shows the entire 304-byte structure zeroed and no store to StretchRectFilterCaps
(byte offset 244, after NumSimultaneousRTs). The writes to TextureFilterCaps at
offset 64 advertise a separate capability. Thus filtered StretchRect support is
absent from the public capability implementation. This is a static finding;
GetDeviceCaps was not separately executed in this task.

An exploratory probe had already run before that prerequisite was noticed. It
returned exit 0 on the software executor: distinct non-lockable, non-multisampled
A8R8G8B8 render targets, source 5x4, source RECT (1,1,4,3), destination 8x6,
destination RECT (1,1,7,5), POINT. Six distinct ARGB source texels expanded to
2x2 blocks. Its literal complete 48-pixel destination check included 24 exterior
sentinels; all 20 source pixels were checked before and after the operation.
The [nearest-point rules](https://learn.microsoft.com/en-us/windows/win32/direct3d9/nearest-point-sampling)
motivate avoiding ties: these destination centers map to quarter/three-quarter
positions within source cells. No rounding tolerance was used.

Readback used public GetRenderTargetData into matching SYSTEMMEM surfaces and
LockRect with returned pitch (20/32/32/20 bytes). The probe exercised 39 public
x86 calls through real COM vtable thunks or an API thunk, checked EBX/EBP/ESI/EDI,
stdcall ESP, EAX and guest-span cleanup on each call, full prefix/suffix output
guards, entire guarded RECT inputs, surface descriptions and presentation-input
guards. Finally it unlocked surfaces, released four surfaces/device/parent to
zero, destroyed the window and freed guest allocations. No private surface bits
were read. Guard checks concern caller buffers, not inaccessible internal
allocation red zones. No gameplay, WebGL, Windows-reference or advertised POINT
contract pass is claimed. No pixel defect was reproduced.

Evidence: `scratch/runs/20261204-refill-1400-d3d9-stretchrect-subrect-pixels/`.
The exploratory test is retained only as `exploratory-test.patch`, not installed
as a regression test because the owner's stop condition applies. The supervisor
receipt records exit 0 and no leaked process. Its stdout was displayed by the
tool but not captured to a file; the pixel/ABI observations above are the reviewed
tool output, and this limitation is explicit. The first supervisor invocation
used invalid relative deadlines and exited before spawning a runtime; the
subsequent invocation used absolute epoch deadlines. The full required locked
build subsequently passed; no post-build runtime was run after discovering the
capability stop condition. The exploratory module SHA-256 was
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`;
loader `test/binaries/calc.exe` SHA-256 was
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
Relevant foreign working-tree diffs are retained without editing them. No module,
media or source-tree copy was made. No Boat box was created: id, state, expiry
and stop receipt are all null. All local emulator locks were released on exit.
