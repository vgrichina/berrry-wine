# Renderer mouse-capture owner retirement, 2026-12-04

No new reachable defect established in this bounded investigation. No production
change or new tracked regression test. This is original guest Windows input
compatibility work; it does not capture real users' input.

Evidence: `scratch/runs/20261204-renderer-capture-owner-retirement/`. Exact tested
Git revision, relevant uncommitted binary patch and source hashes are in
`source-before.json` / `relevant-before.patch`. The existing relative-motion
changes in `lib/renderer-input.js` and all caller WIP were read only.

## Production paths checked

- `handleMouseDown` records the actual renderer window object in
  `_directMouseDown`, plus the target HWND and origin. Deep-child moves also
  retain `_lastDeepChild` with the top/child HWNDs and WASM.
- `_resolveCaptureTarget` checks the authoritative capture export, WASM
  identity, exited process and any bound publication lifetime. WAT's
  `$capture_live` checks live row, allocation generation, thread and publication
  serial (`src/09a4-handlers-gdi.wat`). Legacy shadow capture alone is not
  authoritative in the current production module.
- Ordinary `$wnd_destroy_recursive` clears capture before `host_destroy_window`,
  then removes the guest row (`src/09c0-window-table.wat`). The actual
  `createWindowHost` destroy import removes renderer records, compacts queued
  input in place and clears matching down/dialog/deep-child caches. Modal
  `$wnd_destroy_children` also notifies the host for each descendant
  (`src/09c3a-dialog-runtime.wat`); the root's caller notifies for the root.
- `WineAssembly.stop` retires the process and its stamped queued input, then
  `_removeAppWindows` removes its range. Nested down/deep-child records can
  remain retained JS references. After this completed removal, capture
  resolution rejects the exited process; cached UP dispatch rejects a window
  object no longer installed at its HWND. The physical button is still released.
  A missing cached top does not take the deep-child move dispatch branch.
- `renderer.createWindow` and `renderer.createDialog` publish fresh JS records.
  The existing `test-renderer-mouse-up-origin.cjs` exercises direct public
  same-number replacement and verifies the cached-UP object guard. That is a
  guard test, not evidence that an original guest can reallocate an equal HWND
  while the old press remains cached. The inspected CreateWindow/CreateDialog
  allocators increment `$next_hwnd`; window-table slot reuse is a different
  identity. Browser launches allocate a new `nextAppIndex` range. The inspected
  dialog publisher mirrors a newly allocated dialog, not a second creation of
  an already clicked ordinary window. No wraparound or synchronous reentry was
  manufactured to justify a fix.

## Finite validation

The run-local `lifecycle.cjs` uses unchanged actual renderer methods,
`WineAssembly.getImports().host.create_window` / `activate_window`, the real
destroy import and real `WineAssembly.stop`. It performs 16 cases:
top/deep child × local/Worker-selected owner × held capture/owner destruction/
owner Stop/unrelated window close. The real DOWN establishes the cached owner;
move and UP occur outside every live window after the lifecycle operation.
All 16 pass: legitimate captured MOVE/UP remains ordered, destruction/Stop
produces no new mouse event to the retired recipient, closing the unrelated
window preserves capture, surviving neighbor records remain byte-identical,
physical buttons balance and the owed DOWN retires.

USER exports are inert JavaScript boundary doubles. Worker selection is the
production `_guestWorkerWasms` membership path, not a running Worker. The
fixture models the inspected USER capture-clear boundary before ordinary host
destruction; Stop deliberately leaves the double's shadow capture nonzero to
exercise exited-owner rejection. It does not claim native SetCapture,
GetMessage consumption, intermediate concurrent Worker teardown scheduling or
original-game delivery. Two setup failures are retained: missing inert document
adapter (`lifecycle.log`), then missing accepted USER activation publication
(`lifecycle-second.log`). Corrected fixture passes in `lifecycle-third.log`;
neither initial failure establishes a product defect.

Seven existing finite Node suites pass (exact argv/results in `tests.json`):

- `test/test-renderer-mouse-down-mask.cjs`
- `test/test-renderer-mouse-up-modifiers.cjs`
- `test/test-renderer-mouse-move-modifiers.cjs`
- `test/test-renderer-mouse-up-origin.cjs`
- `test/test-renderer-mouse-drag-mask.js`
- `test/test-renderer-injected-mouse-modifiers.cjs`
- `test/test-renderer-mouse-wheel-modifiers.cjs`

The origin suite uses an inert DOM adapter and allocates WASM memory for host
state; it executes no WASM. `test-mouse-capture-retirement.cjs` and the existing
native/game drag suites were read as relevant context but not executed because
they compile/execute WASM or run games, outside this task's authorization.
There is no baseline-fail/candidate-pass claim. With no concrete reachable
defect, no speculative fix, tracked test or full build was introduced.

All fixture processes exited; no real browser listeners, Workers, guest runs or
owned timers remain. The board watcher was interrupted with exit 130. Disk
headroom stayed above 6 GB. No download, emulator, browser, game, benchmark or
box was used; box ID/state/expiry/create/stop receipt fields are all null.
Original game behavior remains unknown. Evidence metadata is written last.
