# CloseWindow admission, 2026-12-11

CloseWindow minimizes a guest window; it does not destroy it. This change is
Win98 emulator USER compatibility work, with authored guest programs and no
real input capture. Only `handle_CloseWindow` admission changes.

Microsoft's [CloseWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-closewindow)
specifies minimization and nonzero success / zero failure.
[IsIconic](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isiconic)
queries the minimized state.
[GetWindowPlacement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement)
returns show state and placement, including SW_SHOWMINIMIZED for an iconic
window. These current contracts establish the behavior under test, not exact
Win98 LastError parity. The handler retains its existing invalid-handle error
1400 and leaves LastError unchanged on success.

`wnd_table_find(0)` intentionally locates an empty record. CloseWindow used
that result as window admission, so NULL succeeded whenever a slot was free,
called `host_sys_command(0, SC_MINIMIZE)`, and could set that empty slot's show
state. A retired row also matched directly, even during real DestroyWindow
host teardown while its renderer publication still existed.

Admission now follows the existing DestroyWindow pattern: require non-NULL,
reject a retired local row before consulting its host mirror, then accept a
live row or the supported renderer-only publication. Live rows with zero
WNDPROC remain valid. The existing minimize, activation and stdcall paths are
unchanged. No thread restriction, generic show-state rewrite, WM_SYSCOMMAND
delivery policy, or new callback race rule is added.

`test/test-closewindow-invalid-target.js` uses the full production module,
loader-resolved public x86 thunks, actual RegisterClass/CreateWindowExA/
SetWindowLongA/DestroyWindow calls, and guest RET 16 callbacks. It checks:

- NULL with empty, partial, full and emptied registries; unknown odd/even and
  negative handles; a destroyed handle before and after actual slot reuse.
- A production DestroyWindow retirement with the actual host publication
  still present. A Proxy pauses the renderer map's deletion, after the real
  host import has retired the row; a separate guest stack executes CloseWindow.
  The fixture restores CPU registers and its continuation counter afterward.
- Valid custom, builtin and public-created zero-procedure windows, hidden and
  already minimized windows, inactive siblings and a currently active target.
  Guarded placement output retains its positions, IsIconic/showCmd agree,
  host SC_MINIMIZE occurs, and no destruction occurs. Owner thread and lifetime
  generation remain intact. Active minimization delivers real WM_ACTIVATE /
  WM_KILLFOCUS with the minimized bit; inactive calls preserve focus/activation.
- Guest deactivation callbacks that destroy the target or create a fresh
  window in its slot and activate it. The callback observes the committed
  iconic state. Its explicit SetFocus(NULL) or replacement activation survives;
  the replacement starts non-iconic. Both already passed with the old handler,
  so no lifetime repair was justified. The explicit focus choice avoids making
  a new assertion about DestroyWindow's existing main-window focus fallback.
- Deliberate numeric HWND reuse with a new generation and the existing
  renderer-only fallback. Numeric reuse uses the existing allocator export;
  host-only creation uses the renderer's existing publication API.

Invalid calls assert false, existing error 1400, no observed host effects,
unchanged registry/show-state/retirement/generation/paint/frame flags,
callback log, focus/activation/capture, main/quit, queued host input, renderer
geometry and publication state. Every public call checks finite return, exact
ESP, EBX/EBP/ESI/EDI and a real guest continuation. CloseWindow's complete
caller frame and both stack perimeters are guarded. This is deterministic
single-thread reentry evidence, not concurrent teardown or Windows VM parity.

Evidence: `scratch/runs/closewindow-invalid-target-20261211T3200/`.
The final fixture gives 19 passing cases and four failures on the old handler,
then 23 passing cases with the guard. A matching-source compile pair replaces
only CloseWindow with its original body to isolate the admission change from
other workers' shared-tree edits. The shipped build also passes all 23 cases.
All 157 compiler inputs match the candidate; adding the build's 37-byte layout
custom section makes its bytes identical to the shipped module.
Initial fixture wiring failures and the earlier overly strict destruction
focus expectation are retained separately in the run; they are not counted
as emulator regressions. Node 24 `flock /tmp/wine-build.lock bash tools/build.sh`
passes, as do 17 focused placement, activation, destruction, timer-lifetime,
Win16 and callback regression entrypoints. Their exact commands and logs are
retained in the run.
