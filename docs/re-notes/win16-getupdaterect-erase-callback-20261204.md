# Win16 USER.190 erase callbacks and private DC retirement

Win16 GetUpdateRect now synchronously delivers a pending WM_ERASEBKGND to the
emulated guest's far Pascal window procedure. This is Windows 98 emulator game
compatibility work; callbacks and memory belong to the guest. The query snapshots
its RECT16 and BOOL before calling the procedure and never validates the damage.
An invocation-owned continuation retains full HWND/HDC identities across nested
calls and narrow-handle reuse. Completion interprets the full DX:AX result,
restores unhandled erase only on the original live window, preserves fresh erase
requests, and releases temporary DCs and their narrow mappings.

The required companion change in wnd_table_remove retires a window's private DC
when its HWND is removed, including destruction during the erase callback. Without
that reset, the outer release incorrectly preserves the destroyed window's DC.
Live private DCs persist, and replacement windows retain their own damage and DC
state. Registration, small icons, unregister, timers, BeginPaint adapters and
other Win16 message/thunk changes are outside this repair.

The released test/test-win16-getupdaterect-erase-callback.cjs is byte unchanged
(SHA-256 d003ea2e0faa81907a2669ffc6d1412639d34acac3772a39862bb15948c3bd9d).
Its 114 authored NE cases pass 2,676 checks in canonical and compatibility modes.
The historical baseline recorded 156 failed assertions, rather than 156 cases.
The test uses actual USER.190 and GDI.77 imports, far callbacks, and guarded
RECT16s; it covers erase 0/1/2, NULL output, LONG results 0/7/65536, reentry,
reinvalidation, destruction/replacement, full replacement DC equality, occupancy,
narrow mapping lifetime, caller stack and nonvolatile registers.

Fresh evidence is in scratch/runs/20261204-refill-1751-win16-update-rect/.
The same fixture also passes with the source reconstructed in memory from the
recorded Git HEAD plus only this repair and privateDC dependency. Adjacent public
Win32 GetUpdateRect passes 759 checks; BeginPaint erase, Win16 window positioning
and painting, Win16 GlobalSize/GetUpdateRgn, and 37 synthetic thunk offsets pass.
The original ordinary/private DC destruction probes pass 156/160 checks; their
module-save side effect is suppressed to honor the no-module-copies instruction,
with assertions unchanged. The full flock-protected build passes; its 152 compiler inputs match the
source checked after the build, and the receipt is retained in that directory.

Limits: authored API fixtures, one emulated thread and ordinary registered windows;
no Windows reference, game progress, pixel, class-DC or callback-fault claim.
The historical rm-f automatic-review rejection is untouched; its action was not
retried. No workers, Wine, Python, remote boxes, or source/module/media copies.
