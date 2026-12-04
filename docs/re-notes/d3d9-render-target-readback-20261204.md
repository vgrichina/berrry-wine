# Public D3D9 render-target readback — 2026-12-04

Run: `20261204-refill-0933-d3d9-render-target-readback`.

No production defect demonstrated; no production edits or claims. This is
compatibility coverage of the emulator's Windows/Direct3D APIs.

Tracked coverage was checked first. `test-d3d9-gps-rt.js` includes an asymmetric
render-target image copied to system memory and compared to its retained old
software oracle, but uses named handler calls through the GPS session helper
rather than x86 COM vtable calls and does not assert pitch or output guards.
`test-d3d9-scissor-clear-pixels.js` uses public x86 COM and literal pixels but
locks its render target directly, without `GetRenderTargetData`. Neither is
equivalent to this bounded public COM chain.

`node test/test-d3d9-render-target-readback.js [MODULE]` loads the existing
`test/binaries/calc.exe` only to initialize the emulator; it never starts its
guest entry point. It creates a window and D3D9 device through public x86 API
thunks, then uses actual published COM vtables for every D3D method. One
non-lockable, non-multisampled 5×4 A8R8G8B8 render target receives a background
Clear and two asymmetric explicit rectangle Clears. `GetRenderTargetData`
copies it into a matching `D3DPOOL_SYSTEMMEM` offscreen plain surface. Only
that destination is locked read-only. All 20 literal ARGB pixels (including
three distinct alpha bytes) and the software allocator's exact 20-byte pitch
pass. Each row is addressed using the returned pitch.

The fixture checks the destination's public surface description, eight bytes
on either side of output pointers, the surface description and locked-rect
outputs, the input rectangle, HRESULTs, stdcall ESP, EBX/EBP/ESI/EDI and empty
guest-span scratch on each public return. It unlocks, restores the backbuffer,
releases surfaces/device/parent, destroys the window and frees its guest
allocations. No game, browser, native Windows or WebGL route was run.

Microsoft contracts consulted:

- [GetRenderTargetData](https://learn.microsoft.com/en-us/windows/win32/api/d3d9helper/nf-d3d9helper-idirect3ddevice9-getrendertargetdata): matching dimensions/formats, no multisampling, default-pool render target to system-memory destination.
- [Clear](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-clear): explicit rectangles select subsets; NULL with zero count clears the viewport.
- [LockRect](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3dsurface9-lockrect): returns locked bits and accepts READONLY.
- [Width vs. Pitch](https://learn.microsoft.com/en-us/windows/win32/direct3d9/width-vs--pitch): pitch is row distance in bytes and must be used for access. The exact 20-byte assertion records this software allocation contract; Windows drivers may pad rows, so it is not a universal native pitch oracle.

Baseline module `f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`
passed 22 public calls. Evidence retains the tested module, relevant uncommitted
Git diff, owned file patches, logs and finite supervisor receipts. Required
locked full build and the same focused fixture against its output are recorded
in the run's final `result.json`.
