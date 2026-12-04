# Public OpenGL blend-factor transition (2026-12-04)

Outcome: **PASS**, adopting the released fixture byte for byte with its
independent literal oracle unchanged. Production remained read-only; no
production defect was found. The original disk stop is retained below.

This is Windows 98 emulator guest OpenGL compatibility work. Existing
`test-opengl-fragment-composition.js` changes SRC_ALPHA/ONE_MINUS_SRC_ALPHA
to DST_ALPHA/ONE_MINUS_DST_ALPHA and back, but combines texture/fog changes,
changes source colors, and permits two-byte error. The queued composition
test changes texture, fog and factors together. Raster-pixel tests cover
isolated alpha factors; software-line tests cover ONE/ONE. None inspected
provides this isolated, exact, channel-dependent fixed-geometry A/B/A case.
The earlier blend-equation investigation found no public equation API;
this fixture uses only already-supported ordinary `glBlendFunc` factors.

The new fixture resolves public exports with GetProcAddress and executes
x86 PUSH/CALL/RET. A 4x2 drawable starts with D=[15,30,45,60]. The same quad
covers its middle two columns with S=[51,85,119,153] on every draw. Clearing
to D between draws keeps destination contents constant. Only blend factors
change: DST_COLOR/ONE, ONE/SRC_COLOR, DST_COLOR/ONE. There is no attribute
stack, texture upload, changing geometry or changing source color.

Each channel product S*D/255 is integral: [3,10,21,36]. Therefore A is
[18,40,66,96], B is [54,95,140,189], and final A equals initial A. There is
no saturation or rounding ambiguity in these byte equations. Each complete
32-byte RGBA image is literal, including the two untouched outside columns.
Different source and destination channels expose channel/factor confusion;
alpha participates in the same equation. No runtime oracle is calculated
using renderer helpers.

The fixture asserts whole readback buffers and guards, retained readbacks,
state-query buffers and guards, immutable code/string inputs and guards,
full caller stack contents, stdcall cleanup, callee-saved GPRs, bounded guest
return, GL errors, guest-span counters, and context/DC/window/DLL/allocation
cleanup. Fresh canonical and compatibility-module runs pass these assertions.

Historical validation: `node --check test/test-gl-blend-factor-transition-1500.js`
passed. Initial free space was 6,105,714,688 bytes; a later pre-runtime
sample was 5,871,804,416 bytes, below the required 6,000,000,000 floor.
No emulator, build, browser, Windows reference, benchmark or Boat box ran.
No commit, pull or push occurred because required tests/build did not run.
Foreign changes remain untouched; both owned files are persistent WIP.
No continuous free-space guarantee is claimed.

Evidence: `scratch/runs/20261204-refill-1500-gl-blend-factor-transition/`.
Own new-file patches, relevant dirty production diffs, source/module hashes
and exact Git identity are retained without copying modules, media or source
trees. Boat box ID/state/expiry/create/stop receipt are all null.

## Fresh completion (17:24 handoff)

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed before the
following focused and relevant adjacent tests:

- `node test/test-gl-blend-factor-transition-1500.js`: PASS, 113 public calls,
  all three literal whole 4x2 RGBA images, retained outputs, guards, ABI and
  resource cleanup.
- The same command with `build/wine-assembly.compat.wasm`: PASS, the same
  113-call contract and cleanup.
- `node test/test-opengl-fragment-composition.js`: PASS on canonical and
  compatibility modules, 173 public calls each.
- `node test/test-opengl-raster-pixels.js`: PASS, 92 checks in its ordinary
  synchronous instrumented harness. Its logged rejected `glDrawPixels` span
  is an asserted negative case, not a failing test.

Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler input hashes matched after validation; module hashes and
observed host/compiler file hashes also remained unchanged. Fixture SHA-256
`e176cc6b32d20df13666b6e20133c4f69ee1d1fd8705d8c10ed18610d792075d`
matches the original released evidence. No matrix was added or expanded.

Each of the five supervised scopes exited zero with `leaked:false`; the
board watcher closed. Emulator tests ran sequentially under one weighted
slot, with no emulator lock held during the build. Minimum observed free
space across scope samples was 6,421,143,552 bytes, above 6,000,000,000;
sampling does not establish a continuous free-space guarantee. No workers,
Boat boxes, browser routes, performance measurements or Windows references
were used. Foreign work was preserved.

Fresh evidence:
`scratch/runs/20261204-refill-next-gl-blend-factor-finish-1724/` contains
validation logs and process receipts, exact Git identity, relevant binary
diffs, owned new-file patches and hashes, with `result.json` written last.
This verifies emulator compatibility for this bounded synthetic rendering
contract; it makes no original-game or browser/GPU coverage claim.
