# Public x86 two-sided lighting transition (2026-12-04)

Bounded Windows 98 emulator OpenGL compatibility investigation. Production
remained read-only. No lighting defect reproduced. The initial attempts left
the test uncommitted because their required locked builds did not complete;
the fresh completion below supplies current validation.

Existing coverage inspected: `test-gl-software-raster.js` exercises normal
reversal and disabling through internal raster calls; `test-gl-edge-flag.js`
has a two-sided boundary/cyclic matrix; `test-opengl-integer-light-material-fog.js`
checks nonzero two-sided back emission; `test-opengl-light-material-query.js`
and `test-gl-dlt1-lighting.js` cover query/list behavior. None supplies this
public x86 false → true → false temporal whole-image oracle. No matrix was added.

The contract is [glLightModeli](https://learn.microsoft.com/en-us/windows/win32/opengl/gllightmodeli):
zero selects front materials for every polygon; nonzero selects back materials
and reverses normals for back-facing polygons. Material selection follows
[glMaterialfv](https://learn.microsoft.com/en-us/windows/win32/opengl/glmaterialfv).

`test/test-gl-two-sided-lighting-transition-1440.js` loads `opengl32.dll` and
`user32.dll`, resolves exports via guest GetProcAddress, and calls their actual
x86 stdcall thunks. One clockwise quad on one 4×2 drawable retains N=-Z and
directional light +Z. Front emission is red, front diffuse blue; back emission
is blue, back diffuse green. Global/light ambient and specular are zero.
Thus false gives literal red, true gives literal cyan (back material plus
normal reversal), and false restores literal red. Missing reversal gives blue;
using front material with reversal gives magenta. Yellow clear exposes gaps.
The three complete eight-pixel RGBA readbacks include 16-byte guards on both
sides, with no tolerance or raster-edge oracle. Pixel centers are strictly
inside the quad; neither triangulation diagonal intersects a center.

Each stage checks the guarded TWO_SIDE/front-face query and all four guarded
front/back emission/diffuse outputs. Every public call checks argument count,
bounded return, ESP cleanup, EBX/ESI/EDI/EBP, the full caller stack, and all
input/code buffers with guards. Cleanup checks unbinding/deleting the context,
releasing DC, destroying window, unloading DLLs, and freeing guest allocations;
span cursor and overflow are checked. Host mode forces WAT software rendering
and rejects unexpected GL command batches.

Validation: syntax passed. Focused run passed 132 public calls and all three
literal images, query guards, ABI and cleanup on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
Required `flock /tmp/wine-build.lock bash tools/build.sh` scope was terminated
by its disk guard at 5,999,214,592 free bytes, below 6,000,000,000. Its receipt
records SIGTERM and `leaked:false`; this is not a build pass. No retry or
post-build runtime was run. The whole-task disk floor was not maintained.
Production changes and foreign WIP were preserved. Only this note is published.

Evidence: `scratch/runs/20261204-refill-1440-gl-two-sided-lighting-transition/`;
logs, native receipts, initial Git identity, relevant binary diff, and owned
new-file patches; `result.json` published last. No module/media/source-tree
copies, screenshots, Windows/Wine reference, browser/GPU/Worker claims, or
performance claims. Shared working-tree provenance is not atomic. This is a
synthetic API test, not gameplay evidence. No Boat box was created: box ID,
state, expiry, creation and stop receipt are null.

## Completion attempt at 17:08 UTC

The successor worker adopted the released fixture and independent literal
whole-image oracle byte-for-byte, with no duplicate test or wider matrix.
Production remained read-only. Syntax passed again. The fresh mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` scope was stopped by its
100 ms disk guard at 5,994,229,760 free bytes, below the required
6,000,000,000-byte floor. The scope recorded SIGTERM and `leaked:false`;
its empty build log does not establish that the build acquired its lock or
started. This is not a current build pass. The sampled whole-task disk floor
was not maintained.

No fresh focused or adjacent runtime was launched, and the historical focused
pass above is not promoted to current acceptance. No defect was established,
no production repair was made, and no code was staged, committed or pushed.
The unchanged fixture and this note update remain honest uncommitted WIP.
The build scope was closed without retry; foreign changes were preserved.

New evidence is in
`scratch/runs/20261204-refill-1708-gl-two-sided-lighting-transition/`, including
the native receipt, initial Git identity, relevant binary diff, fixture patch,
and note patch. `result.json` is written last. There were no emulator slots,
workers or Boat boxes; box ID, state, expiry and stop receipt are null.
Completion still requires a fresh locked build and fresh focused/adjacent
tests after disk headroom is restored. No Windows-reference, gameplay,
browser/GPU/Worker or performance claim is made.

## Completion at 17:20 UTC

Adopted the released fixture and independent red → cyan → red whole-image
literal oracle byte-for-byte, verified against the retained 17:08 fixture
patch. No duplicate test or wider matrix was added. Production remained
read-only and foreign working-tree changes were preserved.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused
test then passed on both canonical and compatibility modules: 132 public
calls each, three complete eight-pixel literal RGBA images, all guarded
queries, caller/input guards, ABI checks and resource cleanup. Canonical
module SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module SHA-256 was
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
Fresh adjacent light-position/modelview capture passed 84 public calls;
integer light/material/fog passed 299 checks; light/material query also
passed. The 152 compiler-input hashes matched current source; all 386
observed source/helper/module hashes were unchanged across these tests.
These are sampled shared-tree checks, not atomic provenance.

All six native scopes exited zero with `leaked:false`. Their disk guards
sampled at least 6,473,121,792 free bytes, above the 6,000,000,000-byte floor;
the earlier disk-stopped attempts remain historical failures. The global
evidence checker reported 176 foreign containment errors and no errors for
this run; no global pass is claimed.

Evidence: `scratch/runs/20261204-refill-1720-gl-two-sided-lighting-transition/`,
including native receipts, logs, exact Git identity, relevant binary diffs,
fixture/note patches, hash checks and publication receipt; `result.json` is
written last after ownership release and resource closure. Only this fixture
and note are included in the completion commit. No source/module/media
copies, workers or Boat boxes were created; box ID, state, expiry and stop
receipt are null. No Windows-reference, gameplay, browser/GPU/Worker or
performance claim is made.
