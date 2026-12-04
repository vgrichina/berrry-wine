# Public OpenGL texture border color transition

This Windows 98 emulator rendering compatibility test adds the missing public
x86 A→B→A border-color sequence on one unchanged RGBA texture. Production code
remained read-only; no defect was reproduced.

Inspected `test-gl-software-raster.js`, `test-gl-software-multitexture.js`,
`test-opengl-texture-state-query.js`, and the texture filter/wrap restoration
tests before adding the case. Existing coverage includes individual sampler
taps, parameter round-trips and queued border snapshots, but not this public
whole-image restoration sequence. The wrap-restoration-1440 worker confirmed
disjoint ownership and coverage on the messageboard: its case changes WRAP_S
with NEAREST, while this case changes only border color with LINEAR.

The independent oracle follows [OpenGL 1.1, section 3.8](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf).
CLAMP clamps coordinates before filtering. With a borderless 2×2 image,
s=-2 or 3 and t at a texel center produce half border and half edge texel;
interior texel centers produce unchanged texels. This does not claim that
CLAMP returns pure border outside the image. Both filters are LINEAR, both
wrap axes CLAMP, and the texture environment REPLACE. All four border channels
differ: A=(32,96,160,224), B=(224,160,96,32). Interior channels are independent,
and the selected blends are integral. Constant coordinates avoid derivatives
or edge-position interpolation as an oracle dependency.

`test/test-gl-texture-border-color-transition-1446.js` exercises public exports
through guest x86 calls, one generated name, one bind and one upload. It checks
three complete literal 4×2 RGBA images, all four queried border floats, unchanged
binding/filter/wrap parameters, entire output buffers and guards, retained
images, input/code guards, full caller stack, stdcall ESP and callee-saved
registers. Finally it checks texture deletion/unbinding, context detachment and
deletion, DC/window/DLL release, guest-span state and guest allocation cleanup.

Validation: focused test PASS (236 public calls); required
`flock /tmp/wine-build.lock bash tools/build.sh` PASS. Both used the same module
SHA-256 `945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
No additional sampler/backend suite was rerun: their existing coverage was
inspected, and the bounded new test targets the missing public sequence.
This establishes the software WAT rendering route, not browser GPU parity or
real Windows reference behavior. No Wine reference or game binary was used.

Evidence: `scratch/runs/20261204-refill-1446-gl-texture-border-color-transition/`.
Native scopes exited normally with `leaked:false`. Disk guard minima are
sampled observations, not proof of continuous free space between samples.
No bench box was created (box ID/state/expiry/stop receipt all null).
