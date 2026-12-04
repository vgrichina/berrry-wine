# D3D9 color-write channel changes — 2026-12-04

Stopped at the advertised-capability prerequisite. Production stayed read-only;
no test was added and no emulator, build, browser or game was run.
This is Windows 98 emulator graphics compatibility investigation only.

Microsoft's [D3DRS_COLORWRITEENABLE contract](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
requires D3DPMISCCAPS_COLORWRITEENABLE in D3DCAPS9.PrimitiveMiscCaps.
Enabled channels receive draw results; disabled channels retain their previous
values. The default mask is 15, and Clear ignores this state.

In `src/09ad-handlers-d3d9.wat`, `d3d9_fill_caps` zeroes all 304 bytes.
Its only store to PrimitiveMiscCaps (offset 32) selects 0x800 (BLENDOP)
for the software profile or zero otherwise. Neither advertises channel writes.
Both parent GetDeviceCaps and device GetDeviceCaps call this same helper;
software vertex processing changes vertex-blend caps, not this field.
This finding is static source evidence, not a query against a running module.
Per the task's stop condition, do not introduce a channel-restoration test or
expand caps as part of this investigation.

Existing coverage inspected before stopping:

- `test/test-d3d9-valid-alpha-blend.js` uses public guest x86 COM on an
  8x8 A8R8G8B8 target. It sets state 168 through all 16 masks, clears before
  each draw, and checks all pixels and all four channels against destination
  bytes for disabled channels. It covers 1,152 blend/mask cases. It does not
  establish preservation across successive draws without intervening Clear.
- `test/test-d3d9-software-backend.js` covers all 16 masks after blending and
  RGB565 masks through the direct backend, rather than public COM state calls.
- `test/test-d3d9-stencil-mask-pixels.js` uses zero color-write mask for a
  stencil pass. `test/test-d3d9-separate-alpha-blend.js` checks full 5x3 literal
  images while toggling separate-alpha blending, with mask 15 throughout.
- `test/test-d3d9-shared-devicecaps.js` guards the complete 304-byte caps
  output in linear and shared memory, checks stdcall/nonvolatile registers,
  and releases device, parent, window, heap, DLLs and guest allocations.
  The separate-alpha fixture also guards output pointers, surface descriptions
  and lock records, checks ABI returns, and restores/releases COM resources.

These are inspection findings only. No current guards, ABI, resource-cleanup,
pixel correctness, restoration, Windows-reference or build pass is claimed.
No equivalent complete successive-draw restoration case was established; the
unadvertised capability alone is sufficient to stop.

Evidence: `scratch/runs/20261204-refill-1404-d3d9-colorwrite-channel-pixels/`.
Source pins and relevant binary diffs identify the inspected working files;
Git remains the source archive. Only this note is published. No source/module/
media copies, emulator slots, workers, benchmark boxes or deployment were used.
Boat ID, state, expiry and stop receipt are null. Task storage is below 8 MiB;
free disk checks use the owner's decimal 6,000,000,000-byte floor.
