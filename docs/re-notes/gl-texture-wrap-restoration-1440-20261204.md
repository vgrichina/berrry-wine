# Public x86 texture WRAP_S restoration — 2026-12-04

Windows 98 emulator compatibility task. Production remained read-only; no
defect reproduced. Added only
`test/test-gl-texture-wrap-restoration-1440.js` and this note.

## Contract and coverage gap

[Microsoft glTexParameteri](https://learn.microsoft.com/en-us/windows/win32/opengl/gltexparameteri)
defines the three-argument WINAPI entrypoint and accepts GL_TEXTURE_2D,
GL_TEXTURE_WRAP_S, GL_REPEAT and GL_CLAMP. Repeat uses the fractional
coordinate; clamp restricts it to [0,1].
[OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf),
sections 3.8.1–3.8.2, equations 3.13–3.14 (printed page 96), specifies the
NEAREST texel index, including the last texel at coordinate 1. Both filters
are explicitly NEAREST here. This case does not substitute CLAMP_TO_EDGE
or assume that linear GL_CLAMP avoids border blending.

Existing `test-gl-software-raster.js` covers direct sampler border taps,
CLAMP/EDGE/REPEAT addressing and observer-driven rendering.
`test-gl-software-multitexture.js` covers unit-1 borders, CLAMP_TO_EDGE
transition, invalid parameters and queued sampler state.
`test-gl-gps-caps.js` compares software/GPU linear-clamp borders and fallback
capabilities. `test-gl-gps-front-1d.js` covers 1D filter/wrap combinations.
`test-gl-texcoord4.js` covers projective/repeating coordinates.
`test-gl-texture-filter-restoration-1430.js` is another owner's uncommitted
NEAREST–LINEAR–NEAREST test. None supplies this public x86 temporal
WRAP_S REPEAT–CLAMP–REPEAT literal whole-image case. No existing matrix
was duplicated or modified.

## One bounded case

The test loads a synthetic PE using the existing fixture helper, loads
opengl32/user32 through public LoadLibraryA, resolves actual public exports
through GetProcAddress, verifies each thunk's API identity and argument
count, then executes x86 PUSH/CALL/RET sequences with bounded run loops.
No GL state, sampler or pixel path is called through an internal test export.
The harness selects the WAT software path (`gps:0`); its host bridge rejects
unexpected GL command batches.

One public window/DC/context and one generated texture are used. The
asymmetric 2×2 RGBA texture contains A=(16,32,48,64), B=(80,96,112,128),
C=(144,160,176,192), D=(208,224,240,0), uploaded once and bound once.
REPLACE preserves all four texture channels. The same four constant-UV
quads cover the entire 4×2 drawable in every phase. S=-0.25/1.25 selects
right/left texels under REPEAT and left/right under CLAMP; T=0.25/0.75
selects bottom/top. Every patch occupies two pixels, away from primitive
edges. Matrices remain identity. Only WRAP_S changes between phases;
binding, WRAP_T=REPEAT and both NEAREST filters are queried each time.

Literal bottom-to-top complete images, expressed as texel labels:

| Phase | Bottom row | Top row |
| --- | --- | --- |
| REPEAT | B B A A | D D C C |
| CLAMP | A A B B | C C D D |
| REPEAT restored | B B A A | D D C C |

Every glReadPixels output has 16-byte guards on both sides; all three
distinct output allocations are compared in full and retained through
resource retirement. Query/name outputs check every byte of their guarded
allocations. Every public call checks the full 4096-byte caller stack,
stdcall ESP recovery, EBX/ESI/EDI/EBP preservation, all input/code bytes
and their guards, and zero active guest spans. Texture deletion/unbinding,
current-context/DC retirement, context deletion, DC release, window
destruction and DLL unload have explicit public result checks. Guest
allocations are freed in finally; span overflow is checked too.

## Validation and limits

Evidence: `scratch/runs/20261204-refill-1440-gl-texture-wrap-restoration/`.
Focused test passed before and after the locked build: 230 public calls,
three exact whole RGBA images, all ABI/guard/cleanup checks passed.
`flock /tmp/wine-build.lock bash tools/build.sh` passed (exit 0).
Both focused executions loaded module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
No additional runtime matrix was needed for a test-only change.

The three finite native-supervisor scopes exited 0 with `leaked:false`.
Emulator execution took one available global slot and never held a slot
while waiting for the build lock. Disk guards used 6000000000 bytes and
100 ms sampling; the minimum across these scopes was 6049427456 bytes.
Sampling does not prove a continuous free-space floor between observations.
Task artifacts remain below 8 MiB; fleet reservation is 80 MiB.

Finalization then observed actual free disk **5962518528 bytes**, below
6000000000. The whole-task disk floor was not maintained. No runtime or
build was retried after that observation. Both owned files remain
uncommitted persistent WIP; no commit/pull/push was attempted. The global
evidence checker failed to complete (`spawnSync node ENOBUFS`), so no
global evidence-check pass is claimed. Native-scope test/build passes
above remain the actual observed results.

This establishes only the synchronous WAT software public path, one 2D
RGBA texture, NEAREST filtering and WRAP_S restoration. It establishes no
GPU/browser execution, queued draw interleaving, linear-border result,
mipmapping, other axes/units, game progress, reference-Windows comparison
or performance result. Shared foreign WIP was preserved. The run retains
the observed Git SHA, relevant binary diff, owned new-file patches and
module hash; concurrent source observation is not atomic build provenance.
No module/media/source copies, external boxes, deployment or workers were
created. Boat box ID/state/expiry/create/stop receipt are all null.

## Completion attempt at 17:08 UTC

Evidence: `scratch/runs/20261204-refill-1708-gl-texture-wrap-restoration/`.
Read the released 14:40 evidence and board history, then adopted the existing
fixture and independent literal whole-image oracle byte-for-byte unchanged
(fixture SHA-256 `f984b892f28f2d55f81cb207e3093bb694156fdabb5247e2df83507e5bcc2a60`).
Production remained read-only; no additional test or matrix was added.

The fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` scope
was stopped while waiting for the lock: its build log is empty. The native
supervisor sampled **5998538752 free bytes**, below the required 6000000000,
and terminated the scope with SIGTERM (`exit:null`, `leaked:false`). This
does not establish a current build pass. No fresh focused or adjacent test
was launched; no emulator slot was held. The earlier passes above remain
historical evidence only. No build or runtime was retried after this failure.

Both files remain uncommitted persistent WIP; no staging, commit, pull or
push was attempted. Foreign WIP was preserved. The run retains the exact
observed Git revision, relevant binary diff, owned file patches and scope
receipt. No module, source tree or media copy, external box or worker was
created. Boat box ID/state/expiry/stop receipt are null. Ownership was
released and this bounded task stopped with completion still outstanding.

## Completion at 17:20 refill

Fresh evidence: `scratch/runs/20261204-refill-1720-gl-texture-wrap-restoration/`.
The released fixture and independent literal oracle were adopted unchanged,
with the same fixture SHA-256 recorded above. Production remained read-only;
no duplicate test or expanded matrix was added. The earlier attempts remain
historical results, including their disk failures.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed freshly.
The focused test then passed all 230 public calls, all three complete literal
4×2 RGBA images, ABI/guard checks and resource retirement. The loaded module
SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Fresh adjacent `test-gl-software-raster.js` and
`test-gl-software-multitexture.js` passed. Those existing adjacent tests
compile their own harness extensions; they do not establish use of the
focused test's module. All 152 recorded canonical compiler input hashes
still matched at closure; shared source observation is not atomic provenance.

All four finite native-supervisor scopes exited 0 with `leaked:false`, and
all tracked PIDs were absent at closure. Emulator scopes each used one of
the three global slots; no emulator slot was held while waiting for the
build. The minimum sampled scope free space was 6512574464 bytes, above
6000000000; sampling does not prove a continuous whole-task floor. The
global evidence checker still reports foreign containment errors; no global
checker pass is claimed. Exact Git observations, relevant binary diff,
owned new-file patches, logs and receipts are retained in the run.

Only this note and the unchanged fixture are included in the completion
commit, followed immediately by the canonical pinned-SSH pull/push. Foreign
WIP is preserved. No production defect, game progress, GPU/browser result,
Windows-reference behavior or performance result is established. No source,
module or media copies, workers or external boxes were created. Boat box
ID/state/expiry/stop receipt are null.
