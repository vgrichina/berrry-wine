# GetWindowRect retired target admission

Guest Win98 USER/window geometry compatibility for the WebAssembly emulator.
No real input, security research, game route or Windows reference run is involved.

[Microsoft GetWindowRect](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect)
specifies screen coordinates, a nonzero success result, and zero on failure with
GetLastError for additional information. The
[window destruction description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#window-destruction)
states that destruction invalidates the handle. These references do not establish
Win98's numeric error or failure-buffer contents. This fix reuses the handler's
existing 1400/BOOL-zero branch and its unchanged-output implementation.

The public regression uses the full production module, a generated loaded PE,
GetProcAddress-resolved x86 USER thunks and registered guest WNDPROCs. A Proxy
observes the actual renderer deletion during public DestroyWindow: the existing
`wnd_lookup_retired` predicate reports a retired guest row while the real host
publication still exists. No retirement bit or window row is fabricated. Before
the fix, GetWindowRect returns 1, calls host geometry, allocates staging and
overwrites all 23 valid RECT mappings. This yields 115 failed assertions, with
1,680 other assertions passing. After the fix, all 1,795 assertions pass.

Only `handle_GetWindowRect` changes: its initial failure condition additionally
consults the existing retirement predicate. The guard precedes heap staging,
host geometry and caller output. The shared `window_handle_valid`, GetClientRect,
GetWindowPlacement, coordinate helpers and allocation-failure policy are untouched.
Removing only this guard in the canonical compiler closure reproduces the
original module byte for byte and recreates the 115 failures.

Controls preserve desktop 0x10000, public-IsWindow-validated renderer-only
lifetimes, custom/builtin/zero-WNDPROC windows, hidden/minimized/maximized
windows, owned popups, child screen coordinates, zero extents and signed LONG
coordinates beyond 16 bits. Outputs cover allocated HEAP_SHARED and ordinary
buffers at all four DWORD alignments, plus all fifteen noncontiguous page
splits. Complete backing/canary checks, unrelated window and host effects,
heap accounting, stdcall ESP, nonvolatiles and guest continuation checks cover
rejected calls. Real guest callbacks destroy a target and replace it with a new
lifetime using the same numeric HWND. Nested host geometry retains the outer
invocation's staging RECT.

Actual NE USER.32 far calls exercise the shared Win16 adapter, including public
USER.53 destruction, Pascal cleanup, nonvolatiles and RECT16 canaries. Its
inherited behavior differs from Win32: it forces AX=1 and copies/narrows the
existing scratch RECT even when the shared handler fails. In this controlled
fixture invalid calls copy the preceding valid `(0,0,40,30)` rectangle while the
shared error ends at 1400. Those bytes are logged, not asserted as a Windows
failure-output contract. The adapter is unchanged. The retirement overlap
reproduction is Win32; no arbitrary concurrent Windows race is claimed.

Run the new test with Node 24 and a module path; add `--win16` for the NE fixture.
The Node 24 locked build and twelve focused tests pass: rectangle shared output
and mapping/staging/OOM, client admission and Win16, placement shared output and
notifications, min/max, child coordinate transforms, owned activation, destruction
and callback lifetime, and Win16 positioning/default processing.

Evidence: `scratch/runs/getwindowrect-retired-target-fix-20261211T3280/`.
It retains original/candidate/shipped modules, exact compiler input hashes,
Git bases and binary patches, negative controls and native scope receipts.
Concurrent placement edits are identified separately and excluded from this
change. Early fixture attempts incorrectly expected no read-only host validity
query for NULL; the existing shared predicate evaluates that query eagerly.
That oracle was corrected without changing the validator. Two prelaunch helper
path/quoting errors launched no guests. All failed attempts remain disclosed in
the evidence; no API implementation was changed to satisfy them.
