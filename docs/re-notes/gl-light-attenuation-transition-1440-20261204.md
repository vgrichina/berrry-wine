# Positional-light attenuation transition — 2026-12-04

Windows 98 emulator compatibility task; production remained read-only. Added
`test/test-gl-light-attenuation-transition-1440.js` as uncommitted WIP. No
production defect was reproduced. Work stopped at the disk prerequisite.

Coverage inspection found setters, queries, invalid coefficients and list
capture in `test-opengl-integer-light-material-fog.js` and
`test-opengl-light-material-query.js`. The former draws one isolated positional
attenuation case, resetting lighting before each later draw; it accepts matching
nonblack pixels with tolerance. The light-position/modelview and normalization
tests cover different transitions. No equivalent coefficient-change/restore
draw sequence was found.

The [public glLightf contract](https://learn.microsoft.com/en-us/windows/win32/opengl/gllightf)
defines positional attenuation as `1/(kc + kl*d + kq*d*d)`, with nonnegative
coefficients. The new test uses a real public window/DC/WGL context, resolves
exports with GetProcAddress, and invokes x86 stdcall frames. One point at the
eye origin faces a white light at `(0,0,2,1)`. With normal +Z, diffuse material
`(1,.5,.25,1)`, and zero ambient/specular/emission, distance is exactly 2 and
the diffuse dot product is 1. Quadratic attenuation stays zero. Successive
`(kc,kl)` values `(1,0)`, `(2,0)`, `(2,1)`, then `(1,0)` yield literal RGBA8
point channels `(255,128,64,255)`, `(128,64,32,255)`, `(64,32,16,255)`, then
the original channels. The same point, context and drawable survive all four
draws; seven untouched pixels remain green. Each full 4×2 image is specified
literally, independently of implementation helpers or earlier observed pixels.

Each draw also checks guarded coefficient query outputs, GL errors and the
entire readback allocation. Every public call checks bounded x86 return,
stdcall ESP cleanup, preserved EBX/ESI/EDI/EBP, the full caller stack and
all guarded input/code allocations. Final cleanup checks context detachment,
deletion, DC/window release, DLL unloading, guest span balance and frees all
guest allocations.

Evidence: `scratch/runs/20261204-refill-1440-gl-light-attenuation-transition/`.
Initial focused run passed 119 public calls, four whole images, guards, ABI
and cleanup on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed under native supervision.
The post-build scope (new test followed by the existing light-position test)
was terminated by its disk guard at its first sample: 5,984,083,968 free bytes,
below the required 6,000,000,000. It produced no test output. There is no
post-build or adjacent-test pass, no retry and no commit/pull/push. Both own
files remain persistent uncommitted WIP; foreign changes were preserved.

All three supervised scopes closed with `leaked:false`. The task used one
nonblocking emulator slot at a time and held none while building. No worker,
Boat box, browser, game binary, module copy, media copy, Wine reference or
deployment was used. Boat ID/state/expiry/create/stop receipt are all null.
Task evidence stays below 8 MiB; fleet reservation is 80 MiB. The whole-task
disk floor was not maintained. Disk samples do not establish continuous free
space. The test covers native software rendering only, not GPU/Worker/browser
transport, quadratic attenuation transitions, spotlights or Windows reference
equivalence. Shared WIP and build identity observations are not an atomic
source-to-module provenance claim.

## Completion attempt at 17:08

The successor adopted the existing fixture and independent literal whole-image
oracle unchanged after reviewing the prior result and latest ownership releases.
Evidence: `scratch/runs/20261204-refill-1708-gl-light-attenuation-transition/`.
The pre-build disk check found 5,986,344,960 available bytes on `/home`, below
the required 6,000,000,000. No build or test process launched; no fresh focused,
adjacent or mandatory-build pass is established by this attempt. No retry,
production edit, staging, commit, pull or push occurred. Both files remain
uncommitted WIP. The board watcher was closed, no emulator/build locks remain,
and no Boat box was created (ID/state/expiry/stop receipt are null).

## Completion at 17:20

Adopted the released fixture byte for byte, preserving the independent literal
whole-image oracle and its existing four-draw matrix. Production remained
read-only; no production defect was reproduced. Fresh evidence is in
`scratch/runs/20261204-refill-1720-gl-light-attenuation-transition/`.

`flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused test then
passed on both canonical and compatibility modules: 119 public calls and four
complete literal 4×2 RGBA images each, including coefficient queries, allocation
guards, x86 ABI checks and public resource cleanup. Fresh adjacent tests passed:
`test-gl-light-position-modelview-capture-1422.js` (84 public calls),
`test-opengl-integer-light-material-fog.js` (299 checks) and
`test-opengl-light-material-query.js` (469 checks). The latter two compile their
existing harness exports from current source rather than consume the supplied
module argument.

Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler-input hashes matched at closure, as did 224 observed host,
harness and adjacent-test hashes. Relevant uncommitted binary diffs and owned
new-file patches are retained; shared-checkout observations do not establish
atomic source-to-module provenance.

All six native scopes exited zero with `leaked:false`; all 67 tracked PIDs
were absent at closure. One emulator slot was used at a time, none while
building. The minimum free-space sample across scopes was 6,486,163,456 bytes,
above the 6,000,000,000-byte floor; sampling does not prove continuous free
space. No workers or Boat boxes were created; Boat ID/state/expiry/stop receipt
are null. The global evidence checker retained 176 existing foreign errors,
so no repository-wide evidence pass is claimed. Historical disk stops above
remain historical. Validation covers native software rendering only, with no
performance or Windows-reference claim.
