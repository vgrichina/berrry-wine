# Public OpenGL color-material transition (2026-12-04)

Windows 98 emulator compatibility task; production stayed read-only. Added only
`test/test-gl-color-material-transition-1450.js` for one missing temporal case.

Inspected `test-gl-period-server-state.js` first: it covers face/parameter
selectors, errors, emission tracking, disabled material retention, and lighting
attribute restoration via internal encoder calls with sampled 64x64 output.
`test-gl-software-raster.js` covers lit diffuse tracking through internal raster
entry points. Color scalar dispatch fixtures deliberately keep tracking disabled.
These are adjacent coverage, not the public x86 whole-image sequence added here.

Public contract: [glColorMaterial](https://learn.microsoft.com/en-us/windows/win32/opengl/glcolormaterial)
selects the material fields that track current color while enabled;
[glPushAttrib](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib)
includes material and color-material state in GL_LIGHTING_BIT, and current color
in the separate GL_CURRENT_BIT. Disabling tracking retains the last material;
restoring lighting attributes does not restore current color.

One 4x2 drawable, identity matrices, constant +Z normal and white directional
+Z diffuse light; ambient, specular and emission are zero. All contributing
channels are 0 or 1, so only exact RGBA8 endpoints occur. Dithering is disabled.
The same full-viewport quad is drawn at every stage; clear yellow exposes
missing coverage. The eight pixel centers are strictly interior and neither
possible diagonal passes through a center.

| Stage | Tracking | Diffuse material | Current color | Whole image |
|---|---|---|---|---|
| Initial | disabled | red | blue | red |
| Save GL_LIGHTING_BIT, enable | enabled | blue | blue | blue |
| Disable, change current color | disabled | blue | green | blue |
| Pop lighting attributes | disabled | red | green | red |

Each stage checks both public material vectors, public current color, enable
state and selectors, plus all 32 literal RGBA bytes and both 16-byte guards.
Public DLL exports are resolved with GetProcAddress and invoked by guest x86
code. Every call checks argument count, export identity, stdcall ESP, full
caller stack, callee-saved registers, immutable input/code guards, and span
cursor. Cleanup checks unbinding/deletion, DC/window destruction, DLL release,
span accounting, and releases guest allocations.

Initial focused run passed 159 public calls, four whole literal images and
cleanup against module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
No defect reproduced. No Windows/Wine reference run, browser/GPU route,
performance claim, or broader selector matrix is asserted.

Evidence: `scratch/runs/20261204-refill-1450-gl-color-material-transition/`.
Build and publication status are recorded in its final `result.json`.
No Boat box was created (ID/state/expiry/stop receipt: null).

Final status: STOP_BUILD_DISK_PREREQUISITE. The locked full build was terminated
by the native supervisor at 2026-12-04T14:51:27.031Z when sampled free space was
5,993,631,744 bytes, below the required 6,000,000,000 bytes. It returned SIGTERM,
with `leaked:false`; this is not a build pass. Later recovery does not erase
the floor violation. No retry, post-build runtime, commit, pull or push occurred.
Both task files remain uncommitted persistent WIP. Initial focused PASS remains
valid only for the recorded prebuilt module, not a completed current-tree build.
Whole-task disk floor was not maintained; sampling does not prove continuous
headroom. No module, media or source-tree copy was created. No owned background
watcher, emulator, build lock, emulator lock, or Boat resource remains.

## Completion attempt at 17:08

Adopted the released fixture and independent literal whole-image oracle
byte-for-byte unchanged. Production remained read-only; no duplicate test or
matrix expansion was added. Fresh evidence is in
`scratch/runs/20261204-refill-1708-gl-color-material-transition/`.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` scope started
at 2026-12-04T17:07:30.424Z. Its disk guard sampled 5,996,244,992 free bytes
at 17:07:35.737Z, below the required 6,000,000,000 bytes, and terminated the
scope with SIGTERM. The terminal receipt reports `leaked:false`. This attempt
does not establish a build pass. No fresh focused or adjacent test was
launched, and no retry, commit, pull or push occurred. Both files remain
uncommitted WIP; the original focused evidence retains only its original
prebuilt-module scope. The sampled whole-task disk floor was not maintained.

No rendering defect was reproduced in this attempt. No Windows reference,
browser/GPU, gameplay or performance claim is made. The board watcher closed;
no emulator slots, build locks or owned live processes remain. No Boat box
was created (ID/state/expiry/stop receipt: null). Completion still requires
adequate disk headroom, a fresh completed build and fresh focused/adjacent
checks before publication.

## Completed validation at 17:21

The successor adopted the existing fixture and independent literal oracle
byte-for-byte unchanged, with production read-only and no matrix expansion.
Fresh evidence: `scratch/runs/20261204-refill-1720-gl-color-material-transition/`.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed
by focused runs on both canonical and compatibility modules, and the existing
`test-gl-period-server-state.js` and `test-gl-software-raster.js` adjacent tests.
Each focused run passed 159 public calls, four complete literal 4x2 RGBA images,
material/current-color queries, output/input guards, ABI and resource cleanup.
The canonical module SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.

All 152 compiler-input hashes matched build facts and stayed unchanged through
validation. All five supervised scopes exited zero with `leaked:false`, and
their tracked processes were absent afterward. The minimum free-space sample
was 6,473,408,512 bytes; sampling does not prove continuous headroom. Earlier
disk-stopped attempts remain historical failures. No rendering defect was
reproduced; this completes the missing regression coverage. Publication status
is recorded in this run's final `result.json`. No Boat box was created
(ID/state/expiry/stop receipt: null), and no Windows-reference, browser/GPU,
gameplay or performance claim is made.
