# D3D9 ALPHAREF draw transition — 2026-12-04

Run: `20261204-refill-1419-d3d9-alpha-reference-transition`.
Disposition: **STOP_UNSUPPORTED_PREREQUISITE**, static review only.
This is Windows98 emulator rendering compatibility engineering.

The requested case changes and restores only ALPHAREF between draws from one
bound tiny asymmetric ARGB texture, keeping ALPHAFUNC and enable fixed and
blending disabled. No new test or production change was made.

Microsoft's [alpha-testing contract](https://learn.microsoft.com/en-us/windows/win32/direct3d9/alpha-testing-state)
requires checking AlphaCmpCaps for the desired comparison. The
[D3DCAPS9 contract](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9)
identifies that member's bits as supported alpha comparisons. The
[render-state contract](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
defines ALPHAREF in the low eight bits and compares incoming alpha using
ALPHAFUNC. These primary sources were inspected on 2026-12-04; no Wine
reference was used.

`src/09ad-handlers-d3d9.wat` function `$d3d9_fill_caps` zeroes all 304 bytes
and never writes AlphaCmpCaps (DWORD at offset 52). Its stores to adjacent
ZCmpCaps (40), SrcBlendCaps (44), DestBlendCaps (48), and TextureCaps (60)
do not overlap that field. Both public parent and device GetDeviceCaps
handlers call this same producer. Thus no comparison bit is advertised in
any profile, including GREATER. This is a source-level prerequisite finding,
not an observed runtime HRESULT or a reproduced temporal rendering defect.
Existing backend alpha support does not establish an advertised public cap.
Per the task's stop-if-unsupported instruction, no capability repair was
attempted and no function ownership was expanded.

Before deciding, the existing alpha-test-sprite and stateblock suites were
inspected. `test/test-d3d9-alpha-test-sprite-pixels.js` already uses asymmetric
2x2 A8R8G8B8 texels with literal alpha 127, 128, 129 and 255, strict GREATER
128, blending disabled, and whole 8x8 literal buffers. It changes enable
between two draws, not reference. Its ABI checks cover bounded guest return,
stdcall ESP and nonvolatile registers; it balances GetTexture and retires
COM resources/window, but lacks whole-allocation output/stack guards and
comprehensive finally cleanup of DLLs and guest allocations.

`test/test-d3d9-stateblocks.js` and `test/test-d3d9-viewport-stateblock.js`
cover recording, last-write, Capture/Apply and preservation of unrecorded
state through internal harness exports. They do not establish this public
COM alpha-reference temporal pixel case.
`test/test-d3d9-stateblock-texture-lifetime-1346.js` provides public COM
texture ownership and Apply/draw coverage with whole literal buffers, full
output/stack/code/input guards, ABI checks, and finally cleanup of locks,
scene, bindings, COM references, window, DLLs and allocations; it disables
alpha testing. Backend/fixed-cascade alpha cases are also not equivalent
public COM reference restoration. No duplicate test matrix was added.

Evidence records the exact inspected Git identity, relevant source diff,
input hashes and static assertions. No emulator, build, game, browser,
Windows reference, performance, or Boat run occurred. No pixel, ABI or
cleanup runtime pass is claimed. No code commit requires a build here:
only this investigation note is committed. No workers or emulator slots
were started. Boat ID/state/expiry/create/stop receipt are null. Task
storage remains below 8 MiB; sampled /home free bytes exceeded 6000000000.
