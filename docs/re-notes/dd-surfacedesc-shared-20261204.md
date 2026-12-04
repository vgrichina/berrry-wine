# DirectDraw GetSurfaceDesc into allocated shared storage, 2026-12-04

Wine Assembly Windows 98 game/API compatibility investigation. No game binary,
rendering route, real-user input, Wine reference, browser or external box was used.

## Prior coverage

Inspected `test/test-directdraw-surface-desc-output.js`: public compiled x86
factory/QI/slot 22, linear and split sparse buffers, but no HeapCreate/HeapAlloc
shared destination. `test/test-directdraw-shared-pixelformat-output.js` exercises
actual HEAP_SHARED output for GetPixelFormat (slot 21), not GetSurfaceDesc.
The descriptor consistency, allocation/caps, backbuffer, Surface3 and system-memory
blit tests likewise did not provide equivalent actual-shared GetSurfaceDesc coverage.

## Reproduction and narrow repair

The new `test/test-dd-surfacedesc-shared-output.js` creates one 5×3 offscreen
system-memory RGB565 surface through DirectDrawCreate/CreateSurface. It runs guest
x86 push/call/ret code through the public COM vtable. HeapCreate(HEAP_SHARED),
HeapAlloc, HeapSize and HeapValidate establish a live authority-owned allocation.
Only two descriptor queries are authored: a linear control and that shared output.

On the retained baseline module (`700d7beac7303b091d3c1d80ae3da49e1963d3b760b896505def6d26bac8850b`),
linear succeeds; shared returns E_INVALIDARG (`0x80070057`). Both output allocations,
creation input and decoy remain unchanged on rejection. The final baseline fixture
completes resource cleanup and all ABI checks (17 public calls including cleanup).
The baseline module's exact source correspondence is not established; its bytes
are retained. The owned handler itself matched HEAD before the repair.

`handle_IDirectDrawSurface_GetSurfaceDesc` used only process-local mapped-span
validation, which excludes authority-backed shared storage. Its narrow change
recognizes `$shared_heap_address` alongside that validation. Existing `$gl32`,
`$guest_span_in` and `$guest_span_writeback` perform authority-backed reads and
writeback; the repair changes no descriptor construction or shared-memory helper.
GetColorKey, GetPaletteEntries and other active WIP were preserved.

## Validation and limits

The fixture independently asserts DDSURFACEDESC size 108, width 5, height 3,
DDPIXELFORMAT size 32, RGB bit count 16, and masks F800/07E0/001F. Every remaining
byte, including pitch and lpSurface, is checked only for agreement with the linear
control. No pointer or pitch value is inferred. Each output has a complete
140-byte allocation with 16-byte guards, an inactive output, a 73-byte decoy and
a guarded creation descriptor. Every public call checks the complete 4096-byte
stack, stdcall cleanup, EBX/EBP/ESI/EDI, zero retained spans and zero span overflow.
Cleanup validates/frees the shared allocation, destroys its heap, releases both
COM objects, services FreeLibrary's unload yield and frees all guest allocations.

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS after the foreign
  storage callback-review seal was reconciled by its owner. Initial gate failure
  is retained; no foreign review or source was edited for it.
- Canonical module `7eb394088e1e50df505d5ef81655e5be6de117aba3316ae52312124917e4ae5a`:
  PASS, two queries, 17 public calls including full cleanup.
- Compatibility module `5eaa1be4b5877678e10a13a712323053b77645ad4da64dc4be9f8803db5208c4`:
  PASS, same assertions and cleanup.
- Existing `test/test-directdraw-surface-desc-output.js` against the retained final
  canonical module: PASS, 8166 calls, 6725 valid cases, 1260 rejected cases.
- All 152 captured compiler-input hashes matched the sources at final capture.
  The module is a shared-tree build containing unrelated WIP; no isolated
  HEAD-plus-repair build or Windows reference behavior is claimed.

The first draft fixture did not service FreeLibrary's yield 5: its failed cleanup
skipped guest frees, then its supervised process exited. The final call helper
services that unload and attempts every cleanup step. Subsequent baseline and
both final runs complete cleanup. An initial evidence-helper git-show ENOBUFS
occurred before source mutation; it was corrected by bounding a larger buffer.

Evidence: `scratch/runs/20261204-refill-1204-dd-surfacedesc-shared/` contains logs,
supervisor receipts, exact tested modules, compiler facts, relevant source diffs,
the minimal reverse-checked handler patch and owned new-file patches. These are
emulator regression results, not a rendering or game acceptance claim.

The source file contains foreign WIP. The exact handler repair and its dependent
new test remain uncommitted in the shared main checkout; this note is independently
publishable. Apply the retained patch only when absent, or reverse-check it to
verify the existing change. Recovery of the shared-tree module uses the captured
Git identity, source diffs and compiler-input hashes; the exact tested bytes are
also retained. No external box was created (ID/state/expiry/create/stop receipt:
all null). Task evidence remains below 48 MiB; supervised free-space samples
remained above 6 GiB. No performance numbers are claimed.
