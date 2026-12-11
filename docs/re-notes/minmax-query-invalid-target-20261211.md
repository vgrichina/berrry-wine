# IsIconic / IsZoomed invalid targets

This is original guest USER compatibility in the Win98 emulator, with no real
input capture or security research. Microsoft's primary
[IsIconic](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isiconic)
and [IsZoomed](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iszoomed)
contracts describe nonzero for the corresponding window state and zero otherwise.
They do not establish numeric Win98 LastError behavior for invalid handles.
The emulator's existing LastError preservation remains unchanged; no real
Windows or Wine reference run is claimed.

`wnd_show_state_addr` deliberately uses the raw window table lookup. Destruction
retires a row before host publication disappears, and clearing its HWND does not
clear its show-state byte. Consequently a retired HWND can read its old state;
NULL can match a free row and read stale state. Both are reachable through public
CreateWindowExA, ShowWindow and DestroyWindow, without writing table metadata or
show bits. Shared helpers also serve ShowWindow's internal lifecycle and remain
unchanged. Only `handle_IsIconic` and `handle_IsZoomed` admit a live local row
before reading their respective bits, using the existing `wnd_lookup_live`.

`test/test-minmax-query-invalid-target.js` loads the canonical production module
and a small authored PE, resolves USER32 exports and executes public x86 thunks.
Its literal BOOL expectations cover empty/partial/full/emptied tables, unknown
and retired HWNDs, real publication overlap, row reuse and new generations with
the same numeric HWND. Real WNDPROCs query themselves in WM_DESTROY and
WM_NCDESTROY while still live. Another callback destroys itself, queries the
retired handle and optionally creates and maximizes a replacement before the
outer SendMessage completes. `set_hwnd_base` selects actual allocator reuse;
the test never fabricates a row or changes show-state bytes.

Normal/minimized/maximized/restore-to-max, hide/show, custom/builtin/zero-WNDPROC,
child and owned popup controls preserve current behavior. SC_MINIMIZE/SC_RESTORE
use the actual DefWindowProcA path on a custom WNDPROC accepting WM_QUERYOPEN.
Desktop and registered renderer-only queries retain FALSE, without adding host
queries or importing host-side show state. Both query calls check exact ESP,
nonvolatile registers, continuation count, caller-frame canaries, callback depth,
window/paint/show/timer/queue state, allocation state and absence of host effects.

The same test's `--win16` mode loads a real NE and executes USER.31 and USER.272
far calls with production HWND mapping, USER.41 creation, USER.42 state changes
and USER.53 destruction. It covers normal, max, min-from-max, hidden state,
restore, unknown/NULL/FFFF, destroyed mapping and a new normal lifetime, with
Pascal SP cleanup, BX/SI/DI/BP and canaries. Actual far destruction callbacks
observe the still-live min+max state. Existing narrow translation and error
handling remain unchanged; unallocated narrow-index behavior is not expanded.

Evidence: `scratch/runs/minmax-query-invalid-target-fix-20261211T3296/`.
The original and guard-disabled controls must fail the public regression;
the fixed shipped module must pass it and the focused compatibility checks.

The retained original produces seven invalid BOOL failures in 687 public
assertions (1,120 calls), and four failures in 28 real Win16 cases. Removing
only the two admission guards from the candidate reproduces those failures.
The fixed module passes all 687 public assertions and all 28 Win16 cases.

Thirteen focused suites passed: min/max constraints, ShowWindowAsync, owned-form
activation, placement client/notifications/roundtrip/length admission, invalid
and foreign-thread destruction, IsWindow lifetime, actual Win16 DefWindowProc
positioning and deferred positioning. Node 24 locked builds passed.
