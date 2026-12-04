# Cursor confinement and release contract — 2026-12-04

Existing maintained assertions sufficiently cover the bounded request. No defect
was demonstrated, and no production code or tests were changed or executed.
This concerns guest Windows mouse state inside Wine Assembly, for original game
compatibility. No real user input capture or browser route was investigated.

The public API table and generated dispatch resolve ClipCursor and GetClipCursor
to `$handle_ClipCursor` and `$handle_GetClipCursor` in
`src/09a5b-handlers-window-late.wat` (3526 and 3577 at review). NULL clears the
active flag and publishes the tuple; the query returns current screen metrics
when inactive. SetCursorPos uses `host_set_mouse_position`; GetCursorPos in
`src/09a-handlers1-user.wat` uses `$cursor_screen_pos`. Production imports in
`lib/host-window.js` (1401–1407) forward position to the renderer and publish
confinement to the calling host owner. `lib/renderer-input.js` applies the clip
in `setMousePosition` and `_applyCursorClip`, excluding right/bottom pixels.

The decisive maintained test is `test/test-clipcursor-worker-publication.cjs`:

- Lines 63–96 resolve USER32 thunks and call production `win32_dispatch`, checking
  BOOL 1, stdcall cleanup, registers, stack guards and preserved state.
- Lines 149–159 use the fixed 640×480 emulated desktop, confine to
  `[100,80,200,140]`, assert outside input `[240,160]` becomes `[199,139]`,
  query the exact RECT, then release with NULL and assert the same outside input
  remains `[240,160]` and the query returns `[0,0,640,480]`.
- Both local and executing Worker scenarios are maintained, with production
  host imports and the renderer bound to an idle page instance. These are actual
  public-handler assertions, not a copied implementation model.

`test/test-clipcursor-mapping.cjs` independently supplies the ordinary valid
subrectangle `[7,11,600,470]` on a fixed 640×480 desktop (lines 15, 149–172),
checking literal query bytes, NULL release, full desktop output, BOOL and ABI
through resolved public thunks. Its contiguous and split-page assertions also
guard unrelated memory. `test/test-get-cursor-pos-screen-clamp.js` (70–78)
checks actual ClipCursor/GetCursorPos confinement and release.
`test/test-clipcursor-immediate-confinement.cjs` checks immediate existing-point
confinement, release, and subsequent unclipped SetCursorPos. Sufficient primary
coverage means no additional SetCursorPos fixture is needed for this task.

Microsoft documents screen confinement, automatic adjustment of subsequent
positions, NULL release, and nonzero success in [ClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor).
[GetClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclipcursor)
documents full screen dimensions when unconfined and nonzero success. The
[RECT definition](https://learn.microsoft.com/en-us/windows/win32/api/windef/ns-windef-rect)
gives four LONG coordinates. The maintained clamp assertions explicitly use
right/bottom minus one. No Wine reference behavior was used.

Evidence: `scratch/runs/20261204-cursor-confinement-release-contract/` contains
reviewed file hashes, the exact review commit and relevant foreign binary diff,
the assertion inventory and publication/recovery receipts. This is static
coverage review, not a claim that the tests passed in this session or that a
game was run. Per the task's sufficient-coverage stop condition, zero emulator,
browser, game, fixture, focused-test or build executions were needed. The only
commit is this note; foreign WIP remains untouched. No Boat box was created:
ID, state, expiry and stop receipt are all null.
