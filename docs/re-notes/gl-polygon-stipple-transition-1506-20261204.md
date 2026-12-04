# Polygon stipple enabled/disabled/restored contract, 2026-12-04

Windows 98 emulator rendering compatibility. Production stayed read-only; no
defect was reproduced. No game binary, Wine oracle, worker, or Boat box was used.

Coverage inspected: `test/test-gl-stipple.js` checks sparse asymmetric samples,
window anchoring, unpack orders, mask getters and attribute/context behavior.
It uses injected dispatch helpers and direct framebuffer reads. The GPS frame
tests compare implementations and fallback behavior. Neither supplies this
public x86 enabled/disabled/restored whole literal RGBA contract. The period
server-state and WGL availability coverage also does not supply that contract.

The new test resolves real opengl32/user32 exports, executes guest x86 calls,
and checks the complete caller stack, callee-saved registers, immutable guarded
inputs/code, output guards and retained images. A fixed quad fills viewport
(2,1,4,2) within an 8x4 drawable. Explicit MSB-first unpacking gives byte A4 in
window row 1 and byte 58 in row 2. Distinct rows 0 and 3 discriminate a wrong
viewport-relative anchor. Three complete bottom-first RGBA literals check
enabled, disabled after GL_ENABLE_BIT push, and enabled again after pop.
The canonical 128-byte mask getter is checked in each stage. This is a bounded
single-context software contract, not GPU/browser/gameplay/performance coverage,
not a 32-pixel wrap test, and not an independent Windows reference recording.

Contract source: [Microsoft glPolygonStipple documentation](https://learn.microsoft.com/en-us/windows/win32/opengl/glpolygonstipple),
including unpack state, window-coordinate modulo-32 anchoring, and disabled
behavior. Expectations were authored before running the test, not captured
from its renderer.

Evidence: `scratch/runs/20261204-refill-1506-gl-polygon-stipple-transition/`.
The initial focused run passed 113 public calls, all three literal images,
mask/stack/input/output guards and context/DC/window/DLL/allocation retirement,
on module SHA-256
`23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`.
It used one weighted emulator lock, 512 MiB fixed memory, a finite native
supervisor deadline and disk guard. The receipt reports exit 0, leaked false,
and sampled minimum free space 6,092,689,408 bytes. Historical module-to-current
source correspondence was not established; source WIP is preserved as a diff.

The required `flock /tmp/wine-build.lock bash tools/build.sh` was terminated by
the disk guard at 5,992,800,256 bytes, below the 6,000,000,000-byte floor. Its
receipt reports SIGTERM, disk low space, and leaked false. This is not a build
pass; the whole-task disk floor was not maintained. No retry, commit, pull or
push followed. The final explicit host `closeAllDiskHandles`/`stopAudio` cleanup
calls were added after that focused run and were not rerun in 1506. Both owned
files were released as uncommitted WIP. No production edits or foreign WIP changes.

Own resources at closure: zero processes, emulator slots, workers and boxes.
Boat box ID/state/expiry/create/stop receipt: null. No continuous free-space or
untracked-descendant guarantee is claimed; supervisor process discovery and
disk measurements are sampled.

## Completion in refill 1658

Adopted the released fixture without changing its test bytes or independent
literal expectations. Reinspection found no equivalent public whole-image
transition contract and no ambiguity requiring a reference run.
Evidence: `scratch/runs/20261204-refill-1658-gl-polygon-stipple-transition/`.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. The unchanged
fixture then passed on both generated modules: 113 public calls and three
complete 8x4 RGBA images per module, canonical mask queries, full guards,
callee-saved registers, stack cleanup, zero active spans/overflows, retained
outputs, context/DC/window/DLL/allocation retirement and explicit host VFS/audio
cleanup. Tail-call module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
The original `test/test-gl-stipple.js` and adjacent
`test/test-gl-line-stipple-transition-1420.js` also passed fresh.

Runs were sequential under one weighted emulator slot each, with finite native
supervision; build waiting held no emulator slot. All five receipts report
exit 0 and leaked false. The minimum free-space sample across these scopes was
6,072,963,072 bytes, above the 6,000,000,000-byte floor. Sampling cannot establish
continuous free space or complete discovery of untracked descendants. Build
facts, input comparison, exact Git identity and relevant WIP patches are retained;
modules were reused at their existing build paths, with no module/media/source
copies. Production remained read-only and foreign WIP was preserved. No GPU,
browser, game, audio-rendering, performance, 32-pixel wrap, or Windows reference
claim is added. Watcher and all tracked run scopes closed; no workers or Boat
boxes were created (box ID/state/expiry/stop receipt: null).
