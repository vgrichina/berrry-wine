# D3D9 retained depth target rebind, 2026-12-04

One bounded Windows 98 emulator compatibility investigation. Production remained
read-only: the requested stale depth-binding defect did not reproduce.

`test/test-d3d9-depth-target-rebind-1331.js` uses a tiny authored PE and published
COM vtables, loading D3D9 and USER32 through public loader imports. It creates
one lockable 4x4 A8R8G8B8 color target and two distinct 4x4 D16 depth surfaces.
CheckDepthStencilMatch validates the X8R8G8B8 adapter/A8R8G8B8 target/D16 tuple.
All resources use no multisampling, quality zero; both depth surfaces use
Discard=FALSE and receive explicit color/depth clears before their first draw.

The public contract requires compatible formats, equal multisample types, and
depth dimensions at least as large as the target:
[SetDepthStencilSurface](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setdepthstencilsurface).
[CreateDepthStencilSurface](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-createdepthstencilsurface)
documents the discard option; this fixture disables it. It never relies on
initial allocation contents or clears depth during the subsequent rebinds.

Existing coverage inspected first: depth-release, depth-interface-shared-output,
target-interface-shared-output, target-viewport-reset, viewport-depth-range-1308,
viewport-triangle-pixels, gps-rt, stateblocks and viewport-stateblock tests.
These cover ownership, getters, target/viewport changes, state recording, and
single-depth occlusion/write toggles. The GPS RT test has one explicit depth
surface and later unbinds it. No equivalent two-retained-depth public pixel
transition was found. Software depth attachment tests were also searched.

The sole scene alternates A/B with LESS and depth writes enabled. An oversized
XYZRHW/diffuse triangle strictly contains all 16 integer pixel centers. Each
checkpoint checks all 16 literal color words through guarded public LockRect:

| Binding | Depth action | Expected color |
|---|---|---|
| A | Clear to 1, draw red at .25 | red |
| B | Clear to 1, draw blue at .75 | blue |
| A | Color-only clear, draw green at .5 | background: .25 retained |
| B | Color-only clear, draw green at .5 | green: .75 retained |
| A | Color-only clear, draw yellow at .125 | yellow |
| B | Color-only clear, draw red at .625 | background: written .5 retained |

The two initial clear checkpoints are checked too: 128 pixel words total,
six draws, six clears, zero declines, 100 public calls. Every rebind checks
GetDepthStencilSurface identity and releases its added reference. The fixture
checks complete pointer/LockRect output perimeters, presentation parameter
perimeters, immutable vertex allocations, x86 code perimeters, stack guards and
arguments, callee-saved registers, stdcall ESP, and zero remaining guest spans.
Finally paths unlock/end scenes, unbind depth, release both depths, restore the
backbuffer, release color/device/parent, destroy the window, unload DLLs, and
free every fixture guest allocation. HRESULTs and final reference counts are
asserted, including the emulator's external depth reference count convention.

Evidence: `scratch/runs/20261204-refill-1331-d3d9-depth-target-rebind/`.
Baseline passed with module SHA-256
`cd05f63d3207f7acdad67fba08e4569dc59fff53ab6252014ddfd68bf647d578`.
Final build/test identities and publication receipts are in that run's logs
and result.json. The mandatory locked build passed; the new fixture and existing
`test-d3d9-viewport-depth-range-1308.js` both passed with module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
No production function was claimed or edited, and no defect
fix is claimed. Shared foreign WIP was preserved.

Limits: synthetic public COM software-executor behavior only. No native Windows
reference, Wine, browser/WebGL pixels, game, performance measurement, stencil,
MSAA, incompatible-size/format cases, Reset, or stateblock rebind matrix was
tested. No boxes were created (ID/state/expiry/stop receipt all null).
