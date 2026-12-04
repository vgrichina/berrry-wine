# Explicit OpenGL scissor state transition (2026-12-04)

Windows 98 emulator compatibility regression coverage. Production remained
read-only; no defect reproduced. The released fixture and independent literal
oracle were adopted unchanged. Fresh build and focused/adjacent checks passed
in the completion run below. Earlier disk-stopped attempts remain historical.

Inspected `test-gl-period-server-state.js`, `test-gl-attrib-stack.js`,
`test-opengl-client-attrib.js`, `test-gl-software-raster.js`,
`test-gl-scissor-coordinate-transition-1404.js` and
`test-gl-scissor-attrib-selective-1417.js`. Existing coverage includes enabled
rectangle changes followed by disable, and selective GL_SCISSOR_BIT push/pop
restoration in both directions. The missing sequence uses explicit setters:
enable A, disable, set B while disabled, re-enable without reissuing B, manually
restore A. No new push/pop matrix was added.

[Microsoft glScissor contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glscissor):
box coordinates use the lower-left window origin; enabled drawing modifies only
the box, while disabled drawing reaches the whole window. The box is queried
with GL_SCISSOR_BOX; enable is queried with glIsEnabled(GL_SCISSOR_TEST).
The test uses public DLL exports resolved through GetProcAddress and actual
x86 stdcall execution, not direct internal rendering calls. WAT software GL is
selected; the host override rejects unexpected GL command batches.

In the original 14:50 attempt, the finite test passed 116 public calls on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
A=[1,0,3,1], B=[0,1,1,2], viewport=5x4, fixed full-window quad. Four whole
literal RGBA images (rows listed bottom-to-top):

| State/draw | Literal rows |
| --- | --- |
| Enabled A, red | BRRRB / BBBBB / BBBBB / BBBBB |
| Disabled after B setter, green | GGGGG / GGGGG / GGGGG / GGGGG |
| Re-enabled retained B, yellow | GGGGG / YGGGG / YGGGG / GGGGG |
| Manually restored A, cyan | GCCCG / YGGGG / YGGGG / GGGGG |

B is blue, R red, G green, Y yellow, C cyan; all alpha bytes are 255.
Every 80-byte image has checked 16-byte guards on both sides. Complete box
queries, input/code allocations, the full caller stack, callee-saved registers,
ESP cleanup, public export identity/arity and bounded return are checked.
Cleanup passed: detach/delete context, current context/DC zero, release DC,
destroy window and confirm invalidity, unload DLLs, free guest allocations,
and zero guest-span cursor/overflow. Both existing public scissor suites also
passed in one finite sequential adjacent scope.

Evidence: `scratch/runs/20261204-refill-1450-gl-scissor-state-transition/`.
Receipts record no tracked leaks. The locked build scope was terminated by its
100 ms disk guard at 5,995,077,632 available bytes; its build log is empty.
The receipt does not establish that build.sh acquired its lock or started.
No build PASS, post-build test, commit, pull or push is claimed. No runtime was
retried after that prerequisite failure. Whole-task disk floor was not
maintained; disk observations are sampled. No module/media/source copies,
bench boxes, workers, deployment, Wine reference, or production edits.
Boat ID/state/expiry/create/stop receipt are all null. Evidence plus owned
files are below 8 MiB; fleet reservation is 80 MiB.

## Completion attempt at 17:08 UTC

Adopted the released fixture byte-for-byte, including its independent literal
whole-image oracle; no duplicate tests or matrix expansion. Fresh syntax check
passed. The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` scope
(with a finite lock wait) was stopped by its 100 ms disk guard at 5,998,120,960
available bytes, below the required 6,000,000,000. The build log is empty;
lock acquisition and build start remain unknown. No current build pass is
established. Focused and adjacent runtime tests were not launched, and the
failed scope was not retried. Historical focused passes above remain historical.

Evidence: `scratch/runs/20261204-refill-1708-gl-scissor-state-transition/`.
The supervisor reports no tracked leaks, and the board watcher was closed.
No emulator slot was acquired. Production stayed read-only; both owned files
remain uncommitted WIP because the required build and fresh tests are missing.
No commit, pull, push, performance or Windows-reference claim. Foreign WIP was
preserved. No boxes were created: Boat ID/state/expiry/stop receipt are null.
The sampled disk floor was breached; no whole-task floor compliance is claimed.

## Completion run: 20261204-refill-1720

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed freshly
(with a finite lock wait). The unchanged focused test passed on both canonical
and compatibility modules: 116 public x86 calls, four complete literal 5x4 RGBA
images, state queries, guards, ABI and cleanup on each. Fresh adjacent
`test-gl-scissor-coordinate-transition-1404.js` (113 calls) and
`test-gl-scissor-attrib-selective-1417.js` (153 calls) passed on the canonical
module. No duplicate fixture or matrix expansion was added.

Canonical SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler input hashes still matched after testing, and both module
hashes were unchanged. This is sampled shared-tree provenance, not an atomic
source snapshot. Recovery uses the recorded Git revision, relevant binary
diff, owned new-file patches and the ordinary build; no module copy was made.

Evidence: `scratch/runs/20261204-refill-1720-gl-scissor-state-transition/`.
All six supervised scopes exited zero with no tracked leaks. Emulator tests
ran sequentially under one weighted slot, acquired only after releasing the
build lock. The 100 ms scope disk samples stayed above 6,000,000,000 bytes;
sampling does not establish a continuous whole-task floor. This covers the
WAT software GL path with GPS disabled. No browser/GPU, game, performance or
Windows-reference claim is made. Foreign WIP was preserved; production stayed
read-only. No workers or boxes were created: Boat ID/state/expiry/stop receipt
are null. Publication and final resource receipts are recorded in result.json.
