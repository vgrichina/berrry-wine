# GetClientRect invalid target admission

This is guest Win98 window geometry compatibility, using generated PE/NE
programs in the emulator. No real-system exploitation, host input capture,
invalid-buffer testing or Windows/Wine reference execution is involved.

Microsoft's [GetClientRect contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclientrect)
requires a window handle and an output RECT, nonzero on success and zero on
failure. Successful client coordinates are `(0,0,width,height)`, with exclusive
right/bottom edges. The page directs callers to GetLastError but does not
specify a numeric invalid-window error or failure-buffer contents. Its modern
minimum-version table is not a measured Win98 reference.

The original `handle_GetClientRect` always called
`wnd_get_client_size_packed`, wrote four coordinates and returned one. With a
valid allocated RECT, NULL, unknown and actually destroyed handles therefore
reported success, commonly with the host's fallback 640x480 dimensions. Retired
rows could still report their previous dimensions.

The handler now rejects an invalid window domain or an explicitly retired row
before geometry or output work, returning zero and consuming the existing
12-byte stdcall frame. It reuses `window_handle_valid`, retaining the permanent
desktop, local rows (including zero WNDPROC), and registered renderer-only
windows. Retirement takes precedence over a remaining renderer publication.
It introduces no LastError value. The early return leaves the allocated RECT
untouched as an implementation property, not a Windows failure-buffer promise.
Sizing helpers, their other consumers and GetWindowRect are unchanged.

`test/test-getclientrect-invalid-target.js` loads the full production module
and generated PE, resolves USER32 imports and executes real x86 CALLs through
those public addresses. Registered guest procedures forward to DefWindowProcA.
Actual CreateWindowExA/DestroyWindow calls prove lifetime transitions and slot
reuse. Host destruction reentry tests the real retired-row interval; an
explicitly retired supplementary fixture checks precedence over its mirror.
Every query checks allocated RECT perimeter guards, caller frame, stdcall ESP,
nonvolatile registers and callback depth. Invalid cases also check absence of
host geometry work and unchanged window/paint/nonclient records.

Positive controls cover custom and builtin top-level/child windows, hidden,
minimized and restored states, zero dimensions, frame sizing, attaching and
detaching an 18-pixel menu, zero WNDPROC, desktop, renderer-only mirrors and
replacement lifetimes. These pin existing meaningful sizing behavior; they
are not a new Windows measurement of every geometry convention.

`test/test-getclientrect-win16.js` loads a real generated NE with relocated far
USER.33 calls. Live and hidden client dimensions, RECT16 guards, Pascal cleanup
and nonvolatile registers pass before and after. The existing Win16 adapter
unconditionally narrows its temporary RECT and forces AX=1. It is unchanged;
invalid-call checks retain its ABI and legacy result without asserting failure
coordinates. After admission, its temporary may retain previous coordinates.
This task makes no Win16 invalid-HWND parity claim.

Evidence: `scratch/runs/getclientrect-invalid-target-20261211T3116/`.
Canonical public result: **21 pass / 11 fail before**, **32 pass / 0 fail after**,
102 guest calls each; five NE cases pass on both. All 157 compiler inputs in
the baseline match `f55898d8ebbbc3a4f0b7328c7fa4dee91a31173f`; the candidate
differs only by the eight-line handler admission. Initial fixture assumptions
about menu height, retirement-hook ordering and retired-fixture cleanup were
corrected before the canonical comparison, with their logs retained.

Focused regressions cover effective client rectangles, regioned clients,
fullscreen D3D8, adjusted client roundtrips, window placement, Win16 rectangle
and window-position bridges, invalid DestroyWindow, and reentrant EnableWindow.
The Node 24 build runs under `/tmp/wine-build.lock` before publication.
