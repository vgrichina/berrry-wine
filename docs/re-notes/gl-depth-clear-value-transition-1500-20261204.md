# Public OpenGL depth-clear value transition

Windows 98 emulator guest API compatibility coverage. Production remained read-only;
no defect was demonstrated and no production repair was made.

Inspected `test-gl-depth-clear-mask-1404.js`, `test-gl-depthmask-restoration-1338.js`,
`test-gl-depth-range-transition-1440.js`, `test-gl-depth-function-restoration-1430.js`,
and the clear-depth section of `test-gl-software-lines.js`. These cover mask changes,
depth comparison changes, range reversal, or internal observer line draws. None
supplies the same public finite-triangle clear-value A/B/A sequence.

`test/test-gl-depth-clear-value-transition-1500.js` adds a public x86 DLL-export
fixture on one 4x4 drawable. Identity matrices, depth range [0,1], enabled depth
test, enabled writes and GL_LESS remain fixed. NDC z=0 maps to depth .5. Clear
values .75, .25, .75 should respectively admit, reject, and admit the identical
blue triangle. All 16 RGBA pixels are specified by literal rows, including black
background and opaque alpha. The six-pixel footprint avoids pixel-center edge
ties. A following coplanar red draw without clearing should leave the restored
blue image unchanged, demonstrating that the accepted restored draw wrote depth.

The fixture asserts guarded GL_DEPTH_CLEAR_VALUE double queries and full RGBA
readback, complete caller stack contents, stdcall cleanup (including two words
for GLclampd), preserved nonvolatile registers, immutable code/input allocations,
and zero temporary span usage. Its finally block checks unbinding, context
deletion, DC/window/DLL release and guest allocation cleanup. These assertions
were unexecuted at the original 1500 stop; fresh validation is recorded below.

Evidence: `scratch/runs/20261204-refill-1500-gl-depth-clear-value-transition/`.
Validation stopped before any emulator launch: the evidence launcher failed to
resolve its relative native-supervisor import. The next disk sample was
5,853,499,392 bytes free on /home, below the owner's 6,000,000,000-byte floor.
No retry, focused test, build, commit or publication followed in that attempt.
The test and this note were released as uncommitted WIP, with no
ABI/guard/pixel/cleanup PASS.

Initial HEAD was `2cd2d69615fdfdbae090c5fa9894feff31007cc6`; foreign source WIP
was preserved. No game binaries, media or modules were copied, no emulator locks
were acquired, no workers were spawned, and no Boat box was created (box ID,
state, expiry and stop receipt are null). Only an owned board watcher required
closure. The disk floor was not maintained for the whole task.

The 1520 successor inspected the same fixture without modifying it. Its corrected
`../../../tools/native-supervise.cjs` import preflight passed, but initial disk
space was already below 6 GB. It ran no emulator or build. That historical stop
is retained in `gl-depth-clear-value-repair-1520-20261204.md` and
`scratch/runs/20261204-refill-1520-gl-depth-clear-value-repair/`.

On 2026-12-04 the 1723 finish adopted the existing fixture byte-for-byte, including
its independent literal whole-image oracle; no matrix expansion or duplicate
fixture was added. The new ignored launcher's supervisor path and export were
verified before starting. Fresh validation passed:

- `flock /tmp/wine-build.lock bash tools/build.sh` (full mandatory build).
- `node test/test-gl-depth-clear-value-transition-1500.js`, canonical module:
  104 public calls, all four literal RGBA images, guarded clear-depth double
  queries, complete stack/input guards, stdcall cleanup, nonvolatile registers,
  span accounting and guest object/allocation cleanup.
- The same focused test with `build/wine-assembly.compat.wasm`: the same 104
  calls and assertions passed.
- Adjacent `test-gl-depth-clear-mask-1404.js` (106 calls),
  `test-gl-depthmask-restoration-1338.js` (100 calls), and
  `test-gl-depth-function-restoration-1430.js` (100 calls), on the canonical
  module: whole-image, ABI, guards and cleanup passed.

Evidence: `scratch/runs/20261204-refill-next-gl-depth-clear-value-finish-1723/`.
Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler input hashes matched the build facts; 397 observed relevant
files were unchanged across validation. The retained Git identity, relevant
binary diff, owned new-file patches and hashes describe the mixed tested tree;
no source tree, module or media copies were made.

All six native-supervisor scopes exited zero with `leaked:false`. The harness
has no disposal API; each fresh test process exited normally after guest cleanup,
and the supervisor closed its tracked process scope. Emulator tests used one
weighted slot each (512 MiB guest memory), sequentially; no emulator slot was
held waiting for the build. Minimum monitored free disk was 6,446,616,576 bytes,
above the 6,000,000,000-byte floor. These are sampled measurements, not continuous
disk-space proof. Production remained read-only and foreign WIP was preserved.
No performance, Windows reference or game-playability claim is made. No workers
or Boat boxes were created; box ID, state, expiry and stop receipt are null.
