# OpenGL color-mask restoration (2026-12-04)

No production defect reproduced. Production files remained read-only.
Run: `20261204-refill-1430-gl-color-mask-restoration`.

Inspected coverage before adding the test:

- `test/test-opengl-color-mask.js`: all 16 masks, clears and primitives,
  blending, formats, state and queued snapshots; internal encoder calls and
  selected-pixel/generated-merge expectations.
- `test/test-opengl-drawable-color-buffers.js`: attachment selection and masks;
  selected pixel checks, without the requested later full-mask draw.
- `test/test-gl-bitmap-boundary-native.js`: literal native bitmap stores,
  including alpha, without a whole-image selective-to-full restoration sequence.
- `test/test-gl-gps-frames.js`: public thunks and whole-frame software/executor
  comparison, but no literal oracle or draw after full-mask restoration.
- Query suites, accumulation, color-priority and logic-operation tests exercise
  related masking behavior, without this equivalent public temporal case.

The [public glColorMask contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glcolormask)
specifies four GLboolean arguments, defaults all true, and preserves disabled
destination components regardless of drawing operation. It returns void.
The test uses canonical boolean values; existing coverage owns low-byte
normalization and the invalid-operation case inside glBegin/glEnd.

`test/test-gl-color-mask-restoration-1430.js` adds only the missing sequence:
one 4x2 window, one DC/context and back buffer, asymmetric background
RGBA=(32,64,128,192), and foreground=(224,160,96,48). Three full-image
literal readbacks prove the initial clear, R/B-only rectangle with destination
G/A preserved, then the identical rectangle after all channels are re-enabled.
There is no clear, context/drawable switch, viewport change or color change
between the two draws. Both outside columns remain background throughout.
Blending, dithering, depth/stencil/alpha tests, scissor, lighting and logic
operations are disabled explicitly.

The synthetic PE calls LoadLibraryA/GetProcAddress and executes real x86
push/call/ret instructions through the public thunks. All 81 invocations check
export identity/argument count where applicable, stdcall ESP cleanup, preserved
EBX/ESI/EDI/EBP, the full 4096-byte caller-stack allocation, and every immutable
input/code allocation with both guards. Mask queries check all 16 output bytes
and both guards; each pixel read checks all 32 RGBA bytes and both guards.
Public cleanup unbinds/deletes the context, verifies null current context/DC,
releases the DC, destroys/verifies the window, unloads DLLs and frees all guest
allocations. Guest span cursor and overflow checks pass.

Validation: focused test PASS before and after
`flock /tmp/wine-build.lock bash tools/build.sh` PASS. Both tests loaded module
SHA-256 `945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
Finite native supervision receipts report exit 0 and no tracked process leaks.
Runtime uses one nonblocking global emulator-slot lock; the build holds no
emulator slot. Disk supervision uses the owner's 6000000000-byte floor.

Limits: synchronous WAT software GL only (`gps:0`), 8-bit RGBA window back
buffer; no browser/GPU executor, threaded replay, 16-bit format, Windows VM,
gameplay or performance claim. The shared checkout contains foreign WIP;
retained Git/diff/hash provenance is sampled, not an atomic source snapshot.
No module/media/source copies or Boat boxes were created. Box ID/state/expiry/
create/stop receipt are null. Evidence includes logs, receipts, provenance and
owned-file patches; `result.json` is written last. Test discovery uses the
repository's automatic tier conventions.
