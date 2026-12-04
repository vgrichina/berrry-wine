# Public spotlight cutoff transition — 2026-12-04

No compatibility defect demonstrated. Production files remained read-only.
The released fixture and independent literal whole-image oracle were adopted
unchanged for completion in run `20261204-refill-1708-gl-spotlight-cutoff-transition`.
The fresh mandatory locked build and focused/adjacent tests passed. Only this
note and the existing fixture are included in the completion change.

## Coverage and independent contract

Inspected `test/test-opengl-integer-light-material-fog.js`: direct internal
dispatch tests already cover scalar/integer cutoff validation, list validation,
spot exponent, a 90-degree boundary, and isolated cutoff masking with emission.
`test/test-opengl-light-material-query.js` covers defaults, float/integer cutoff
queries, and invalid parameters. `test/test-gl-light-attenuation-transition-1440.js`
is adjacent public temporal coverage for attenuation, not spotlight cutoff.
A repository test search found no equivalent public x86 wide–narrow–wide
whole-image case with simultaneous distinct inside/outside points.

[Microsoft glLightf contract](https://learn.microsoft.com/en-us/windows/win32/opengl/gllightf):
cutoff permits 0 through 90 degrees or 180; points beyond the cutoff have the
light contribution masked. Exponent zero gives uniform intensity inside the
cone; constant/linear/quadratic attenuation defaults are 1/0/0.

Inspected `$gl_lmf_light_factor` in `src/09a8g-gl-raster.wat`, including light
vector sign, positional distance, cone comparison, exponent, and attenuation.
No production edit or function ownership was needed.

## Tiny public case

`test/test-gl-spotlight-cutoff-transition-1450.js` uses the ordinary prebuilt
module and real LoadLibraryA/GetProcAddress exports, then interpreted x86
stdcall calls. There are no added internal exports or expected-image reads
from scratch. One WGL context/window/DC persists for the sequence.

Identity matrices; positional light (0,0,1); spot direction (0,0,-1); points
(0,0,0) and (0.75,0,0). Their cone cosines are exactly 1 and 4/5, or angles
0 and approximately 36.87 degrees. Both fit cutoff 60; only the axial point
fits cutoff 20. Geometry, light direction, material and other state stay fixed
through 60 → 20 → 60. Exponent zero and attenuation one eliminate attenuation
arithmetic from the oracle. White light ambient times material (1,0.5,0),
plus emission (0,0,0.25), yields literal RGBA8 (255,128,64,255) when lit and
(0,0,64,255) when masked. Global ambient, diffuse and specular are zero.

Each frame compares all eight RGBA pixels and both 16-byte output guards.
The two points occupy (2,1) and (3,1); the six other pixels remain green.
Light queries check the entire scalar output allocation and guards. Every
public invocation checks export identity/arity, bounded guest return, stdcall
ESP, callee-saved registers, full caller stack, all input/code allocations and
guards, and guest span balance. Cleanup detaches/deletes the context, checks
current context/DC reset, releases DC, destroys window, verifies IsWindow,
unloads DLLs, checks span overflow, and frees guest allocations.

## Earlier incomplete attempt

Evidence: `scratch/runs/20261204-refill-1450-gl-spotlight-cutoff-transition/`.
Syntax check passed. The focused run passed 119 public invocations, three whole
4×2 literal images, guards, ABI and cleanup on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
Native supervisor exit 0, leaked false; focused sampled minimum free space
6,128,349,184 bytes. One free emulator slot was held only for that run.

The subsequent `flock /tmp/wine-build.lock bash tools/build.sh` scope was
terminated with SIGTERM on free space 5,987,102,720 bytes, below the required
6,000,000,000. Its receipt reports leaked false. This is an interrupted build,
not evidence of a source compatibility regression or a build pass. No retry,
post-build run, adjacent runtime suite, commit, pull or push was performed.
The earlier attempt's overall disk floor was not maintained despite later recovery. Sampling
does not establish the floor between samples. No Windows/Wine reference,
browser/GPU backend result, gameplay or performance claim is made.

## Fresh completion validation

Evidence: `scratch/runs/20261204-refill-1708-gl-spotlight-cutoff-transition/`.
The fixture reverse-checks against the earlier retained new-file patch and its
bytes are unchanged. No additional test or matrix cases were added.

`flock /tmp/wine-build.lock bash tools/build.sh` passed on the shared working
tree. The focused run used ordinary module SHA-256
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`
and passed 119 public invocations, all three full 4×2 literal images, guarded
queries/readback, ABI checks and context/DC/window/DLL/allocation cleanup.
Fresh adjacent tests passed:

- `test/test-gl-light-attenuation-transition-1440.js`;
- `test/test-opengl-integer-light-material-fog.js` (299 checks);
- `test/test-opengl-light-material-query.js`.

All five native supervisor scopes exited 0 with `leaked:false`. Each emulator
test acquired one free global slot; none was held during the build. The
supervisors sampled disk space at 100 ms and used a conservative 6.1 GB stop
threshold. The minimum scope sample was 6,616,031,232 bytes, above the owner's
6,000,000,000-byte floor; this does not establish free space between samples.

No production defect was demonstrated and no production file was edited.
Foreign WIP was preserved. Evidence records Git identities, the relevant
working-tree binary diff, owned new-file patches and compiler-input hashes,
without source/module/media copies. The build pass describes the recorded
shared tree, not an independently reconstructed clean checkout. This remains
public x86/WAT software rendering evidence, with no Windows/Wine reference,
browser/GPU backend, gameplay or performance claim. No workers or Boat boxes
were created (box ID/state/expiry/stop receipt all null).
