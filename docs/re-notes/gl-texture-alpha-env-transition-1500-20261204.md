# RGBA texture alpha environment transition (2026-12-04)

Windows 98 emulator guest OpenGL API compatibility only. Production remained
read-only; no defect was demonstrated and no production repair was made.

The requested exact coverage was not found. The 1409 environment transition
uses RGB internal storage, so its alpha remains vertex alpha. The existing
`test-opengl-texture-state-query.js` checks RGBA REPLACE and MODULATE (and
DECAL/BLEND) on a uniform image, but switches to RGB before returning to
REPLACE. The 1450 alpha-function transition changes alpha comparison while
keeping REPLACE fixed. None supplies the requested nonopaque RGBA texture
REPLACE/MODULATE/restored-REPLACE sequence with independent vertex alpha.

The original `test/test-gl-texture-alpha-env-transition-1500.js` drafted that contract:
one generated 2x2 RGBA texture, one bind/upload, nearest filtering, and four
constant texel-center quadrants filling a 4x2 image. Texel alpha values are
64,160,192,224; vertex RGBA is (.5,.25,.5,.5). The three independently literal
whole RGBA images require REPLACE alpha 64,160,192,224, MODULATE alpha
32,80,96,112, and restored REPLACE alpha 64,160,192,224. RGB bytes are checked
alongside alpha. Blending, alpha/depth/stencil tests, scissor, lighting, dither
and color logic are disabled. The mode and unchanged texture binding are
queried on every draw.

All calls use public DLL export resolution and authored x86 calls. Assertions
cover bounded return, stdcall ESP, callee-saved registers, full caller stack,
input/code guards, exact query-output extents, full readback buffers and guards,
retained outputs through object retirement, guest span balance, and public
texture/context/DC/window/DLL cleanup. These assertions were authored but not
runtime verified in the original attempt; the finish below verifies them.

Contract references: [Microsoft glTexEnvf](https://learn.microsoft.com/en-us/windows/win32/opengl/gltexenvf)
describes the four-component MODULATE product including alpha (read during this
task); [OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
is the texture-function table reference for RGBA REPLACE. The Khronos online
reference fetch failed; no Windows or Wine oracle was used.

Original validation stopped at the disk prerequisite. `node --check` passed, but the
next `/home` sample was **5781688320 bytes**, below the owner's 6000000000-byte
floor (earlier samples were above it). No emulator, focused runtime test,
mandatory locked build, commit, pull or push was attempted. At that release,
the two owned files remained uncommitted WIP. That attempt produced no runtime
PASS or tested module, and did not maintain the floor throughout the task.

Original evidence: `scratch/runs/20261204-refill-1500-gl-texture-alpha-env-transition/`.
Only syntax checking and source inspection were performed; browser/GPU,
threaded execution, game behavior and performance are untested. No emulator
slots, external boxes or owned background processes were opened.

Finish on 2026-12-04, run `20261204-refill-1730-gl-texture-alpha-env`:
read the original evidence and subsequent board releases, and found no published
equivalent. Adopted the released fixture byte for byte (SHA-256
`7d331b11e4536c5d1d8e0c79c8dd1845003fc8287d866ca764e8c086d49a636d`),
including its independent literal oracle. No matrix expansion or production
change was needed; no implementation defect reproduced.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused
test passed on both canonical and compatibility modules: 226 public calls per
run, all three whole 4x2 literal RGBA images, unchanged binding, exact output
extents, retained buffers, guards, stdcall/register checks, guest span balance
and public resource cleanup. Adjacent
`test/test-gl-texture-env-mode-transition-1409.js` passed (119 public calls),
and `test/test-opengl-texture-state-query.js` passed (437 direct checks, with
its extra probe exports). The canonical SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
the compatibility SHA-256 was
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler-input hashes and both module hashes matched at completion.

All five supervised scopes exited zero with `leaked:false`. The validation
controller subsequently exited one because its broad 429-file hash guard
observed another worker's `lib/audio-worklet-host.js` cursor initialization
edit. The retained diff changes audio resume-cursor publication only; this
fixture never creates an audio router or voice. The other 428 observed inputs,
fixture and rendering/compiler inputs matched. The controller failure is
retained in `validation.json` and assessed separately in
`validation-review.json`; no runtime failed or was repeated. Foreign WIP was
preserved. These are shared-working-tree results, without a separate clean-HEAD
isolation claim.

The minimum sampled free space during validation was 6361890816 bytes, above
6000000000; sampling does not establish a continuous floor. Historical disk
stops above remain historical. Emulator slots were acquired only for runtime
tests, after the build, and released with their processes. The board watcher
closed. No external box was created (box ID/state/expiry/stop receipt all null).
Evidence, relevant binary diff, owned new-file patches and publication receipts
are in `scratch/runs/20261204-refill-1730-gl-texture-alpha-env/`, with
`result.json` written last. Browser/GPU rendering, threads, gameplay,
performance and Windows-reference behavior remain outside this check.
