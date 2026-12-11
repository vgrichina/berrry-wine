# IsWindowUnicode target lifetime

Win98 emulator guest USER A/W compatibility for original guest programs; no
real input, security research, Wine reference run or Windows VM measurement.

The primary [IsWindowUnicode contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
describes the window's native character set, registration and automatic message
translation. It specifies no numeric invalid-handle LastError. Rejecting a
retired target follows the emulator's existing public lifetime boundary; no
undocumented Win98 error or timing parity is claimed.

The public regression loads an authored PE into the whole canonical module,
resolves USER exports through GetProcAddress and executes real x86 calls and
WNDPROCs. CreateWindowExA/W establishes the rows and encoding. Actual
DestroyWindow retires a W window while its renderer publication still exists:
IsWindowUnicode incorrectly returns TRUE at renderer deletion and again at
the later row-removal notification before the Unicode flag resets. Neither
the flag nor the retirement state is fabricated. The baseline has 180 passing
assertions and exactly these two failing BOOL assertions over 692 public calls.

Only handle_IsWindowUnicode changes. A local wnd_lookup_live admission selects
the retained encoding for live rows and FALSE otherwise. Shared unicode get/set,
class encoding, text conversion and destruction helpers remain unchanged. The
candidate passes all 182 assertions. Removing only this guard in the canonical
compiler closure restores both original failures; its standard Wasm sections
are identical to the baseline (the build adds a region-layout custom section).

Controls cover A FALSE/W TRUE for custom and builtin classes, hidden windows,
owned popups, children, zero WNDPROC and both A/W subclass setters. Real
WM_DESTROY and WM_NCDESTROY callbacks query their still-live HWND and preserve
its encoding. SendMessage callbacks destroy themselves, query the dead HWND,
and optionally create and query a same-number replacement before returning.
Opposite-encoding reuse of the freed slot and fresh numeric-HWND generations
also pass. Desktop and renderer-only answers retain the existing FALSE policy.
NULL is FALSE with empty, partial, full and emptied tables, and during actual
retirement. Normal public teardown already resets free-slot Unicode flags;
these controls do not establish a publicly reachable stale-NULL flag failure.

Every query checks exact stdcall cleanup, callee-saved registers, one guest
continuation, frame canaries, callback depth, guest window/encoding/geometry/
paint state, allocation counters, callback logs, renderer state and absence of
host calls. A LastError sentinel remains unchanged as existing emulator policy.

No IsWindowUnicode Win16 adapter, ordinal or dispatch route is implemented in
the production Win16 bridge. No synthetic bridge is added. Nearby actual NE
USER.47 IsWindow calls and far destruction callbacks, Win16 class/window-long
and positioning tests cover the existing bridge without claiming Unicode
Win16 parity. Focused class, A/W window and message conversion, IsWindow,
destruction/foreign-thread lifetime and activation regressions accompany the
Node 24 locked build.

Run `node test/test-iswindowunicode-invalid-target.js MODULE.wasm`.
Evidence: `scratch/runs/iswindowunicode-invalid-target-fix-20261211T3300/`.
Initial fixture assertions mistakenly required host existence/publication at
the later removal notification, after renderer deletion. Their failed scopes
are retained; the corrected oracle checks publication at deletion and retirement
at row removal. An initial scratch editing command had a JavaScript syntax
error without modifying a file, and the disabled compiler helper initially had
an incorrect relative require path. Both were corrected without changing the
production scope. Comparing raw compiler output to the stamped build first
reported the expected extra custom section; standard-section comparison is
used explicitly. All failures and cleanup receipts are retained.
