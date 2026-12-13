# Relative to absolute browser DirectInput transition, 2026-12-13

The production browser input bridge mixed two independent coordinates. Relative
motion advanced the virtual guest cursor and also replaced the renderer's last
absolute DirectInput reference. Chromium's physical pointer remained at its
capture anchor. The first unlocked absolute sample consequently subtracted the
virtual cursor, introducing the inverse of the preceding relative motion.

`Win98Renderer.handleMouseMove` now publishes that reference only for absolute
samples. Relative counts still enter DirectInput immediately. The first unlocked
event is processed normally, including its cursor, window message and real motion.
Capture selection, clipping, guest SetCursorPos, queues and button policy are
unchanged.

## Independent executed proof

`test/test-relative-absolute-directinput-web.js` loads the production browser
scripts, host imports and full Wasm module. It checks the authored PE load result
and executes guest x86 calls to the public DirectInput COM API: Acquire,
GetDeviceState and GetDeviceData (PEEK and consume), with real TIDs 1 through 16.
Public USER cursor APIs and DirectDraw exclusive presentation select the ordinary
input path. Chromium receives trusted CDP mouse input and performs native pointer
lock/unlock; this is neither a mocked DOM nor a hardware mouse measurement.

The controlled Fit viewport has a CSS offset of (40,60), an 800x720 element and a
640x480 guest image with 60 pixels of vertical letterbox. CSS (165,240) maps to
guest (100,96). A locked movement of (+20,-10) leaves the DOM client anchor fixed
and advances the guest cursor to (120,86). Guest SetCursorPos then moves the
virtual cursor to (320,240), without generating relative counts. After unlock,
CSS (170,245) maps to guest (104,99): the independently calculated first delta is
(+4,+3). Baseline DirectInput instead reports (-16,+13), although GetCursorPos
and WM_MOUSEMOVE already agree on (104,99).

The test checks literal immediate counts, ordered buffered records, cursor and
WM coordinates, sequence/timestamp metadata, and balanced acquisition clicks.
It covers 32 explicit/automatic capture cycles across all 16 TIDs, plus two
unread-motion/stationary boundary cycles using Chromium's real methods through
the prefixed-method fallback. Those boundary records must retain (+20,-10)
before (+4,+3), rather than cancel or reorder them. This does not qualify a
native WebKit browser. A deterministic test timestamp isolates queue metadata.

Evidence is in ignored run
`scratch/runs/quake3-mouse-lock-loss-transition-fix-20261213T4604/`.
The pinned tested module is SHA-256
`b4a2429114f123fc514fa67951141ce4138487ebacff009dbe4d070604fd24c4`.
Per-run reports hash every served production script; later full builds include
the concurrently owned profile setter work and are recorded separately.
Baseline has 64 precise count/FIFO failures in 32 cycles; the candidate passes
all 34 cycles. Serving the exact original renderer again restores 68 failures,
including both unread-motion boundaries. Separate targeted mutations produce
8, 10 and 16 failures respectively for using the virtual cursor as the reference,
discarding absolute counts, and discarding the whole first event (four cycles
each, TID 1). All three browser processes exit normally with no page errors.

## Validation and limits

The Node 24 locked full build and load-PE caller gate pass. Existing relative
input, clip edge, automatic capture, browser latch/lock gate, hidden input,
held-focus, cursor mapping, DirectInput reacquisition/foreground focus, process
retirement and pointer receipt checks pass. The inherited untracked transition
fixture also changes RED to GREEN without edits.

Ten other inherited fixtures fail on both baseline and candidate: pointer-lock
release (a third, unowned mouseup), clip transitions/reacquisition, relative
count/owner rounding, outside-viewport mapping, pending cancellation, request
failure, guest replacement, and DirectInput focus-acquire policy. Their original
failures and baseline comparison remain in the run; none was rewritten or
promoted. Some clip observations differ when the residual is removed; this is
not an all-suite-green claim or a new Windows policy assertion.

An additional held-button cancellation probe is preserved separately as
`unqualified-cancellation-probe.patch`. Its first attempt observed a held right
button immediately after loss; strengthened event-order waits then failed to
establish a fresh native lock after the preceding cycles. The cause is unknown,
so this probe does not qualify native blur/visibility/cancellation behavior and
is not part of the maintained motion regression. Existing focus and retirement
checks establish only their own tested scope. No expectations were changed to
match that observation.

This is Win98 emulator guest input/API compatibility work. No original Quake III
or Dungeon Keeper was launched, and no game-specific fix or Windows reference is
claimed. The page-cooperative module fixture does not run the application Worker
Stop protocol: memory-release ACK is null. Browser exits, pipe EOF and supervised
process closure are recorded separately. No Boat box was created (ID, state,
expiry and stop receipt are null).
