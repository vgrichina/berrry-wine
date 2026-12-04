# Cursor display count review — 2026-12-04

No concrete uncovered defect established in the selected stationary-pointer
ShowCursor / SetCursor(NULL) / handle-restoration connection. Production and
maintained tests remained read only, including foreign uncommitted changes.
This concerns Windows cursor APIs for original programs inside the emulator.

Evidence: `scratch/runs/20261204-cursor-display-count-review/` (ignored).
`baseline.json` records the reviewed Git commit, Node version and eleven source
hashes; `relevant-before.patch` retains relevant foreign changes. Recover the
reviewed sources from that commit plus that patch, not from this note's commit.

## Reachable connection

- `src/09a4-handlers-gdi.wat:$handle_ShowCursor` atomically adds +1 for any
  nonzero BOOL, -1 for zero, to the current thread's signed count, and returns
  the count. It does not replace the selected cursor handle.
- `src/09a-handlers1-user.wat:$cursor_thread_*` stores per-thread state in
  shared memory. The separate initialized flag preserves NULL as a valid
  selection; the uninitialized handle defaults to IDC_ARROW. `$set_cursor_internal`
  stores the handle and sends its image or host handle without altering count.
- `src/13-exports.wat:get_thread_cursor_display_count`, `get_thread_cursor`,
  `get_window_thread` expose the owning window thread's state to the host
  shadow. Current-thread exports provide the older fallback.
- `lib/renderer-input.js:wantsHiddenMouse` uses the window owner's count and
  handle: negative count or NULL hides. `lib/host-window.js:set_cursor` sets
  inline `none` for NULL and the selected CSS cursor for a restored system
  handle. These are separate presentation inputs.
- `lib/browser-input.js:syncGuestCursorVisibility` remembers the last canvas
  point. Its 100 ms callback polls without another pointer event and toggles
  `guest-cursor-hidden`. `index.html` gives that class `cursor: none !important`,
  so a selected inline handle cannot defeat a negative count. Polling permits
  a transient delay; actual browser scheduling/paint latency was not measured.

## Existing maintained coverage, located before writing controls

- `test/test-get-cursor.js:36`: real harness peer-instance thread 2 sets NULL,
  hides to -1, restores arrow and count 0, checks host-shadow readback and thread
  isolation, then checks thread-reuse reset. Read only; not executed here.
- `test/test-hidden-relative-mouse.js:25`: renderer negative/zero counts and
  independent NULL hiding; source assertions for the bridge and CSS precedence.
  It does not invoke the stationary polling callback.
- `test/test-renderer-input-cursor.js:183`: owning-thread count/NULL override
  visible host-shadow defaults. `test/test-worker-api-batching.js:516` checks
  actual host NULL => `none`, arrow => `default`.

No duplicate maintained matrix was added. One tiny run-local Node control
(`stationary-control.cjs`, output `stationary-control.log`) invokes the actual
browser adapter in an isolated JS context, the production renderer visibility
helper/window lookup, and actual host `set_cursor`. Guest exports are supplied
boundary values, not an implementation of ShowCursor. After ONE initial
mouse event, the actual registered 100 ms callback alone checks literal class
and inline-style expectations: arrow at 0 visible; -2 and -1 hidden; NULL at
0 still hidden/`none`; restored crosshair at 0 visible/`crosshair`; -1 hidden
despite selecting crosshair; return to 0 reveals crosshair. PASS. One control,
seven observations, no further pointer movement, no live timers.

Two setup errors preceded that control's successful execution: the inert canvas
first lacked `setAttribute`, then the setup incorrectly expected only one
registered interval (the bridge also registers a 500 ms keyboard poll). The
second error's raw log is retained; the first is recorded in `setup-errors.txt`.
Neither reached visibility observations or established a production defect.

UNKNOWN: actual Windows reference behavior beyond the reviewed contract;
execution of WAT/guest API returns in this task; browser computed CSS, visible
pixels and real stationary paint timing; worker transport timing; other cursor
types, thread races and pointer-lock lifecycle. No game, emulator, WASM,
browser, media, downloads, benchmark, Boat, or workers ran. No build was needed
for this note-only change. All box ID/state/expiry/stop-receipt fields are null.
