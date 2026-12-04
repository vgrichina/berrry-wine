# D3D9 COLORWRITEENABLE capability contract — 2026-12-04

This Windows 98 emulator graphics compatibility task reproduced an
advertisement gap, with the required software rendering behavior already
implemented. Only `d3d9_fill_caps`'s software-profile PrimitiveMiscCaps constant
changes: `0x800` becomes `0x900`. The new bit is `0x100`; existing BLENDOP remains.
The nonsoftware branch and all other capability fields remain unchanged.

Microsoft documents [COLORWRITEENABLE](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
as four independent channel enables, initially 15. Disabled channels retain
their destination values, and Clear ignores this render state. The associated
[PrimitiveMiscCaps bit](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dpmisccaps)
is `D3DPMISCCAPS_COLORWRITEENABLE = 0x100`.

The earlier run `20261204-refill-1404-d3d9-colorwrite-channel-pixels` stopped
after inspecting the missing advertisement. This task tested the actual
behavior before changing that advertisement:

- Existing `test/test-d3d9-valid-alpha-blend.js`: 1,152 public guest COM cases,
  all 16 masks, source/destination alpha and separate blending combinations;
  zero pixel error. It clears between cases, so does not prove accumulation.
- Existing `test/test-d3d9-software-backend.js`: per-channel masks after
  blending, RGB565 channel preservation and opaque alpha, plus existing
  resource ownership checks. This is direct backend coverage, not public COM.
- Existing `test/test-d3d9-shared-devicecaps.js`: both linear and allocated
  shared outputs, all 304 bytes, guards, stdcall, nonvolatile registers and
  public resource cleanup; 29 calls.
- One new oracle, `test/test-d3d9-colorwrite-capability-contract-1411.js`:
  5x3 A8R8G8B8 target, eight draws, two Clears and nine complete literal images.
  With initial destination `0x11223344`, masks 1, 2, 4 and 8 successively produce
  `0x11663344`, `0x11667744`, `0x11667788`, `0x99667788` at the six covered
  pixels, without intervening Clear. Mask zero preserves those values despite
  a different source; mask 15 writes `0xaabbccdd`. With mask zero, Clear writes
  `0x12345678` everywhere; another draw preserves it, and mask 15 restores full
  writes. Nine exterior pixels remain exact through each draw.

The new test uses a generated tiny PE rather than game media. It queries both
parent and device caps through real x86 COM vtables, compares all 304 bytes,
guards their full outputs, checks null-output HRESULTs and initial mask 15,
and checks state readbacks. All public calls check stack guards, argument
preservation, stdcall, nonvolatile registers and released guest spans. Pointer,
description, state and lock outputs have full neighboring guards; geometry
and matrices remain unchanged. Finally it restores the backbuffer and releases
surfaces, device, parent, window, DLLs and guest allocations, including on the
intentional baseline assertion failure.

On baseline module `a704709e36d1b782940d7dec3e84f4892f2870d771bd220e1dfc70fa54d50329`,
all pixel, state and cleanup checks passed; the sole failure was
PrimitiveMiscCaps `2048 !== 2304`. Exact ownership was then claimed for the
offset-32 software select constant and its adjacent explanatory comment inside
`src/09ad-handlers-d3d9.wat:d3d9_fill_caps`. The file was otherwise Git-clean.
No renderer implementation changes or broader capability audit were needed.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The same
four focused tests then passed on module
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
The capability oracle reports 114 public calls including cleanup, eight draws,
two Clears and no declined commands. Build and emulator scopes are separate;
each emulator execution takes one of the three global weighted locks.

Evidence: `scratch/runs/20261204-refill-1411-d3d9-colorwrite-capability-contract/`.
It retains baseline failure, focused logs, native supervision receipts, exact
Git/source/module identities and relevant patches. No module, source-tree or
media copies were retained. Shared-tree provenance is non-atomic; module
hashes identify the bytes actually loaded, not an isolated checkout. No
Windows reference, WebGL/browser, original-game, performance or unadvertised
profile behavior is claimed. No benchmark box was created: box ID, state,
expiry and stop receipt are null. No workers or deployment were used.
