# SetScrollRange invalid-target admission (2026-12-11)

Win98 guest USER/scrollbar compatibility for original guest programs; no real
input capture, security research, game-route or performance claim.

The Microsoft [SetScrollRange contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollrange)
requires a window/control target and defines zero as failure. It provides no
numeric Win98 LastError for these invalid targets. The existing LastError is
therefore preserved without claiming Windows parity for that choice.

`wnd_table_find(0)` can select an unused row. The original handler wrote its
range, could invalidate a retired control during actual DestroyWindow host
retirement, and returned TRUE even for unknown HWNDs or a full table. The repair
adds only an early `wnd_lookup_live` guard in `handle_SetScrollRange`, returning
FALSE and consuming the five-argument stdcall frame before any range/style read,
store or redraw. Live target range writes, BOOL, axis selection and redraw
remain unchanged. No range arithmetic, clamping, custom SBM_SETRANGE forwarding,
equal-range hiding, threading or broader paint behavior is implemented here.
GetScrollRange and SetScrollPos are independently owned handlers and are not
part of this change.

`test/test-setscrollrange-invalid-target.js` uses the full production module,
loader-resolved Win32 exports, actual guest procedures, public creation and
DestroyWindow. It verifies NULL with empty, partial, full and emptied tables;
unknown, destroyed, row-reused and numerically reused HWNDs; and retirement while
the host mirror still exists. Invalid calls must preserve all position/range,
page/tracking/arrow, window/layout, update-rectangle, paint-work, callback and
host state. Guest continuation, exact ESP, stack perimeter, nonvolatile registers
and code bytes are checked. Live custom/builtin/zero-procedure, hidden/minimized,
standard horizontal/vertical and both visible/hidden SBS_VERT control orientations
use literal signed ranges and independent public output buffers. Opposite bars,
position/page/arrows and existing redraw true/false behavior are retained.

The initial public baseline had 48 invalid-target failures (9 state changes,
1 host effect, 48 incorrect BOOLs); its 145 other cases passed. The final fixture
also checks the old valid lifetime before destruction: baseline and guard-disabled
modules have the same 48 failures; candidate passes all 201 cases. Removing only
the seven-line guard produces byte-identical baseline module
`333c525a425750a39c8fb7616bb4ae728d4c994c643c415448fb7c866918bf17`.
The candidate module is
`036d0791c8d9cc692f08d7f195d5ef44f71c5a05841187db4abf9bd127c8a097`.
Concurrent independently owned SetScrollPos work is included in both compared
modules; the exact compiler-input manifests and relevant diffs are retained.

Actual far Pascal USER.64/65 NE imports pass 48 candidate steps, including
WORD arguments, full internal signed ranges, low-WORD output copies, SP,
nonvolatiles and continuation gates. The guard-disabled/original bridge has six
invalid-state failures. Existing adapter differences are explicit: USER.64 forces
AX=1 after the shared handler, passes local arg4=0 even after staging redraw,
and uses `win16_coord`, so input 0x8000 becomes INT_MIN (USER.65 copies WORD zero).
Other negative WORD inputs sign-extend. These are retained observations, not
new Win16 correctness/parity claims. The Win16 adapter is untouched.

An initial Win16 oracle incorrectly expected ordinary sign extension for 0x8000;
inspection of the existing adapter corrected the fixture. Adding a WORD-copy
check after every range then exceeded the NE fixture's 4 KiB code segment; the
fixture now checks that copy for each axis/control at the sentinel case. Both
failed harness scopes are retained and closed; neither required a production
change.

Evidence: `scratch/runs/setscrollrange-invalid-target-fix-20261211T3256/`.
Validation/publication details are recorded there in `result.json` (written last).

Both Node 24 locked builds passed. Eleven focused regressions passed: shared
range output, all 9904 shared-client queries, control axis, page clamp, Win16
control routing, real destruction lifetime, visibility, GetScrollRange,
SetScrollPos, BeginPaint erase callbacks and RedrawWindow internal paint. The
supplementary paint-work-count fixture traps during its foreign-dirty setup at
line 159, before any SetScrollRange call; a fresh compile disabling only this
guard reproduces the same trap. It is retained as a separate pre-existing
failure, not waived or counted as a pass. A final shared build including the
other workers' independent guards passes this task's 201 Win32 and 48 Win16
cases as well; compiler facts pin all 157 inputs.
