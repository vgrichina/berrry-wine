# Public GL_BLEND environment color restoration (1506)

Windows 98 emulator rendering compatibility. Production stayed read-only; no
production defect reproduced. Earlier task 1450 stopped before authoring any
tracked test or note; its released result and board entry were inspected.

Coverage inspection: `test-opengl-texture-state-query.js` checks uniform-image
BLEND and queued color snapshots; `test-gl-texture-env-mode-transition-1409.js`
changes modes; released `test-gl-texture-alpha-env-transition-1500.js` changes
REPLACE/MODULATE with nonopaque texels. None tests this asymmetric fixed-texture,
fixed-vertex-color, constant-color A/B/A sequence. Foreign WIP was preserved.

The oracle is OpenGL 1.1 section 3.8.5, table 3.11 (printed page 104):
[original specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf).
For RGBA BLEND each RGB component is Cf*(1-Ct)+Cc*Ct; alpha is Af*At.
The older Microsoft glTexEnvf component-count table labels RGB/RGBA BLEND
undefined; the explicit OpenGL 1.1 base-format table supplies the intended
versioned contract. No Wine or Windows execution supplied expected pixels.

The new test fixes Cf=(.2,.4,.6,.5), a single 2x2 RGBA texture, NEAREST filtering,
identity matrices and four finite quadrants sampling constant texel centers.
A=(1,0,1,0), B=(0,1,0,1), then A. There is one upload and one binding.
Texels, bottom row first:

- (40,80,120,64), (200,160,60,160)
- (100,220,180,192), (240,20,140,224)

All RGB values are multiples of five. With Cf byte values (51,102,153),
A computes (51+.8R,102-.4G,153+.4B), and B computes
(51-.2R,102+.6G,153-.6B). Every result is an integer byte value, safely away
from a quantization boundary despite float32 input representation. Alpha is
half the even texture alpha, independent of the changed environment alpha.
Two explicit complete 4x2 RGBA literals are used for three comparisons;
restoration compares against the original literal, never a captured baseline.

Public DLL exports execute through x86 call stubs. The test verifies export
identity/argument count, bounded return, exact stdcall ESP, preserved EBX/ESI/
EDI/EBP, the full 4096-byte caller stack, all code/input allocations and guards,
full query outputs, whole readback allocations including both guards, retained
images through later draws and retirement, and guest-span counters. Cleanup
retires the texture/context/DC/window/DLLs, frees guest allocations, closes
host disk handles and stops host audio. The harness asserts 512 MiB memory.

Validation evidence: `scratch/runs/20261204-refill-1506-gl-texture-env-blend-color/`.
Initial focused test: PASS, 232 public calls, all three literal images, guards,
ABI and cleanup. Adjacent mode-transition test: PASS. Required locked build: STOPPED by the disk guard (SIGTERM, no leaked tracked
processes). The guard sampled 5,978,624,000 available bytes below the required
6,000,000,000; a later independent sample was 5,959,389,184. No build PASS,
post-build run, commit, pull or push is claimed. Both new files remain
uncommitted WIP. No retry; later recovered headroom does not erase the violation.

Owner-authorized continuation 1658 adopted both released files without adding
another test or changing the literal oracle. Fresh evidence:
`scratch/runs/20261204-refill-1658-gl-texture-env-blend-color/`.
Required `flock /tmp/wine-build.lock bash tools/build.sh`: PASS. The existing
module at `build/wine-assembly.wasm` was reused directly, without copying;
SHA-256 `29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
All 152 compiler-input hashes matched the current source after the build.
Fresh post-build focused test: PASS, 232 public calls and all three whole-image
literals, guards, ABI and cleanup. Adjacent mode-transition: PASS, 119 calls;
adjacent RGBA texture-alpha transition: PASS, 226 calls. All three used the
same module SHA-256. Production remained read-only with no defect reproduced.

The continuation's native supervisor sampled disk free space every 100 ms;
the build minimum was 6,005,104,640 bytes, above the 6,000,000,000-byte floor.
Each runtime held one weighted emulator slot; the build held none. All four
native scopes exited zero with `leaked:false`. No workers, boxes, media copies
or module copies were created. These fresh passes do not relabel the earlier
disk-stopped build as successful. The publication and terminal resource
receipts are in the continuation's `result.json`, written last.

Limits: this tests the WAT software OpenGL path with owned host fallback
(gps=0), one context/unit/level, RGBA, nearest filtering and finite geometry.
It does not establish browser/WebGL/queued behavior or gameplay. No benchmarks,
media/module/source copies, workers or Boat boxes were created. Native scopes
have finite supervision, sampled 6,000,000,000-byte disk guards and one weighted
emulator lock; build waits hold no emulator lock. Continuous disk-floor
compliance between samples is not claimed. Exact final build identity,
publication status and resource receipts live in result.json, written last.
