# Public indexed DirectDraw Flip pixels — 2026-12-04

Wine Assembly compatibility proof for original Windows games. Production files
were read-only; no defect or production change was needed.

Coverage inspection found separate proofs, not this combined public path:
[flip-chain pixels](../../test/test-directdraw-flip-chain-pixels.js) allocates
a public chain but uses 32-bit pixels;
[live palette colors](../../test/helpers/directdraw-live-palette-colors.js)
checks real indexed conversion without Flip and seeds private process/window
state; [palette rebind](../../test/test-directdraw-palette-rebind.js) and
[palette format](../../test/test-directdraw-palette-format.js) likewise do not
prove an ordinary public allocated indexed flip chain.

[The new test](../../test/test-directdraw-indexed-flip-pixels.js) executes 30
bounded x86 calls through the shipped API/COM thunks. Public CreateWindowExA,
SetCooperativeLevel, SetDisplayMode(640,480,8), CreateSurface and
GetAttachedSurface allocate the actual primary/back-buffer chain. CreatePalette
and primary SetPalette bind six explicit non-gray RGB colors at sparse indices.
Public Lock/Unlock writes a literal asymmetric 5×3 index tile across the back
buffer; one Flip presents it. A separately literal RGBA tile checks all 307,200
pixels both at the production putImageData conversion/upload boundary and in
the renderer-owned adapter canvas. Post-Flip public locks check every index
byte, exchanged allocation pointers, stable COM identities, indexed format and
front/back role caps. Public teardown releases the chain, palette and window.
No production-private setup setter is used.

Validation: focused test and locked full `tools/build.sh` passed. Evidence is
`scratch/runs/20261204-directdraw-indexed-flip-pixels/`; tested module SHA-256
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
Run with `node test/test-directdraw-indexed-flip-pixels.js [module.wasm]`;
the existing `test/binaries/calc.exe` loader fixture is required.

Scope: production canvas upload payload in the local render harness, with
scheduled repaint suppressed and the normal lazy upload explicitly flushed.
Native display, browser/Worker presentation, games and Windows reference
behavior are untested. No Boat box was created (ID/state/expiry/stop receipt
all null). The earlier rejected grouped cleanup involving watcher PID 972778
and `/tmp/directdraw-flip-board-tail.txt` was not retried or rerouted; both were
left untouched. Its recorded reason was that `rm -f` style commands were not
permitted. No new automatic review rejection occurred in this task.
