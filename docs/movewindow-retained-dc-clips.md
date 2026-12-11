# Retained DC clipping after window movement

2026-12-11. Guest USER/GDI compatibility in the Windows 98 emulator: no real
input, security research, game modification or Windows/Wine reference run.

`MoveWindow(FALSE)` moving an opaque child from parent-client x=20 to x=30
left a previously acquired lower sibling DC with `PtVisible(5,20)==0`.
The child's public rectangle had moved correctly, and a fresh sibling DC
returned 1 at that newly exposed point. The retained system region still
described the old occluder. Moving the occluder back also needs to exclude
newly covered pixels.

## Contract and cause

Microsoft's [MoveWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-movewindow)
and [SetWindowPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
make FALSE/`SWP_NOREDRAW` suppress repaint and leave explicit invalidation to
the application. The [visible-region contract](https://learn.microsoft.com/en-us/windows/win32/gdi/window-regions)
changes visibility when another window obscures or exposes the window.
[Private display DCs](https://learn.microsoft.com/en-us/windows/win32/gdi/private-display-device-contexts)
explicitly retain their attributes while the system adjusts clipping for
window movement and sizing. Keeping clipping coherent is distinct from
creating update regions or painting. These are documented contracts and an
emulator regression, not measurements from a native Win98 VM.

MoveWindow and SetWindowPos have separate geometry cores. Both already
called `gdi_refresh_window_dc_system_clips` after size changes, but skipped
that call when only the origin changed. SetWindowPos's separate child
Z-order refresh occurs before `ctrl_geom_sync`; even a simultaneous TOP
insertion cannot use that earlier refresh to publish the final geometry.

The commit sequence is host `move_window`, `ctrl_geom_sync`, client geometry
calculation, and host `sync_window_client`. The existing refresh then scans
bound live DCs and rebuilds their WAT-owned USER system regions from the
committed child/ancestor geometry and sibling ranks. Application clips stay
separate. Native `PtVisible` and raster operations consume these regions;
the renderer presents the resulting surface bytes. There is no missing
JavaScript clip-generation cache to repair.

Both existing post-geometry refresh predicates now accept either a size
change or an origin change. They remain outside repaint gating and before
the CHANGED notification. No new invalidation, painting, callback, activation
or Z-order operation was added. Existing geometry policy and packed-coordinate
representation remain in place.

## Regression and validation

`node test/test-movewindow-retained-dc-clips.js [MODULE.wasm]` uses the full
canonical module, a generated PE, actual public CreateWindowExA windows,
retained and independently acquired GetDC handles, and public USER/GDI thunks.
Its visibility oracle uses literal requested rectangles, not runtime clipping
helpers or renderer ranks. The 80,080 checks cover both directions and both
newly covered/exposed regions, MoveWindow FALSE/TRUE, SetWindowPos redraw and
NOREDRAW, NOSIZE/NOMOVE/NOSENDCHANGING/NOZORDER, pure TOP/BOTTOM insertion,
application clipping, parent bounds, negative origins, hidden windows,
hidden/moved ancestors and retained descendant DCs. An unrelated owned popup,
focus, capture, public rectangles and child order remain controlled.

Paint, erase, nonclient paint, sync-paint, activation and positioning messages
are counted by actual guest procedures. FALSE/NOREDRAW geometry changes retain
clean damage and add no paint or activation; TRUE retains synchronous paint.
Public PatBlt fills and literal black/white compositor pixels verify explicit
subsequent drawing in both directions. Callback controls destroy the target
and create a replacement during CHANGING for both APIs; the old request fails
without changing the replacement, and existing retained sibling/descendant
DCs remain coherent. These callback fixtures use an EBP frame across nested
public calls.

The final fixture fails on the original module at exactly the reported
retained `(5,20)` point, with fresh DC=1 and literal expected=1. It passes
81,013 public calls after the fix. Disabling both new predicates reproduces
that failure; disabling only SetWindowPos's predicate passes the MoveWindow
cases and fails the first same-size SetWindowPos move. All standard Wasm
sections of the both-disabled module equal the original.

Thirteen focused tests pass: the released child-size and public child-Z-order
fixtures, sibling enumeration, nested positioning, callback insertion-sibling
destruction, mutable WINDOWPOS, parent/child painting, child clip policies,
deferred visibility, placement/client geometry, Win16 positioning,
GetWindowRect lifetime/reuse, and public top-level order. Locked Node 24 full
builds pass. The Win16 test covers existing bridge behavior; no new Win16
retained-DC matrix or concurrent-thread clipping claim is made.

Evidence: `scratch/runs/movewindow-retained-dc-clip-fix-20261211T3288/`, with
public logs, native-scope receipts, module/input hashes, source patches and
negative-control recipes. Initial SetWindowPos-only candidate still failed
MoveWindow because its core is separate. An initial callback probe without an
EBP frame exited with an access violation on both original and fixed modules;
those scopes were closed. The corrected callback fixture passes on both.
No renderer rewrite, native Windows parity claim, game/performance run or
browser capture is part of this change.
