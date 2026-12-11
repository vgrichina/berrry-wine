# IsWindowEnabled on the shared desktop (2026-12-11)

This change implements Win98 emulator guest USER compatibility over the internal
shared desktop. It does not collect real input or contact a network target.

[Microsoft IsWindowEnabled](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowenabled)
returns nonzero for an enabled window and zero otherwise.
[EnableWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow)
describes initial WS_DISABLED and implicitly disabled descendants;
[WM_ENABLE](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-enable)
identifies the changed enabled state with the window's WS_DISABLED style bit.
The query retains the emulator's own-flag semantics: a child without WS_DISABLED
returns TRUE even when its parent is disabled. Visibility and effective input
eligibility are separate. These are contract-based tests, not Windows VM
measurements; no Win98 numeric LastError parity is asserted.

## Fault and narrow repair

The former handler required `wnd_lookup_live(hwnd)` in the calling instance.
A live foreign window has no local WND row. The original full module therefore
returned FALSE for enabled foreign windows despite accepted live authoritative
rows, independent TRUE owner-local queries and an independently checked clear
WS_DISABLED bit. The initial real two-client Worker/socket proof reports
59 PASS / 11 FAIL, all failures enabled foreign answers; eight actual far
USER.35 cases pass. Both disabled and enabled windows are created through public
CreateWindow calls, including registered guest WNDPROCs and native controls.

`IsWindowEnabled` now uses local live USER style first. NULL and known local
retirement remain rejected. Only the absent-local-row route calls existing
`get_window_info` with selector 6, meaning **live USER own enabled flag**:

- `lib/host-window.js` answers from a live registered context on the same
  renderer, reading current USER style. Native rows need no compositor surface.
  Exited owners and renderer-only metadata supply no authority.
- `lib/process-desktop.js` answers from the authority's accepted foreign row's
  explicit enabled boolean. The existing producer obtains this boolean from
  live USER style. Missing rows do not imply an enabled default style.

The existing import signature and dispatch need no changes. Selectors 0–5,
class registration, helpers, conversion, enabled-popup selection, ordering,
publication timing and lifetime transitions are unchanged. Owners publish after
ordinary guest batches; a reader cannot refresh another owner's unpublished
memory. The test explicitly publishes each owner's EnableWindow/style changes,
matching that existing protocol. The host query does not inherit enabled state
from a parent or guess metadata for an unseen HWND.

## Reproduction and validation

The tracked `test/test-iswindowenabled-desktop.js` uses the full production
module and resolves `IsWindowEnabled` by its literal public name through
GetProcAddress. It checks stdcall frames, guest continuations, nonvolatile
registers, code/stack guards and absence of USER/renderer query mutations.
It accepts `WINE_TEST_WASM=/path/module.wasm`; otherwise it compiles the canonical
source closure. `ISWINDOWENABLED_NEGATIVE=1` corrupts only accepted disabled
foreign selector-6 answers and must fail.

The matrix includes both directions between real Worker/socket clients,
independent owner queries and disabled-style oracles, hidden/visible builtin,
registered ANSI/Unicode, zero-style and zero-WNDPROC windows; disabled-parent
own-flag behavior; fresh EnableWindow and SetWindowLong style publication;
live guest WM_DESTROY/WM_NCDESTROY owner and foreign queries; the retirement gap;
process retirement, invalid/unknown/desktop policy and numeric HWND reuse.
A second pair shares the actual renderer registry, including a real native
USER row with its compositor projection omitted, renderer-only rejection and
an exited owner retaining rows. A generated NE executable uses loader-relocated
far USER.35/34 calls, actual creation/destruction callbacks, narrow handles,
Pascal cleanup and register/output guards.

Evidence and terminal results are retained in
`scratch/runs/iswindowenabled-desktop-fix-20261211T3392/` (ignored, not a tracked
test input). The original module and candidate have matching ABI and only the
IsWindowEnabled body differs (body 4461 in that pair); no import or dispatch
change. The final fixture reports 73 PASS / 17 FAIL with the original handler, versus
90 PASS / 0 FAIL after the repair, plus eight actual USER.35 cases passing in
both. Corrupting accepted disabled foreign answers produces ten failures. The
Node 24 locked build passes, and its code bodies exactly match the tested
candidate. All 13 focused suites pass: enabled state, activation, enabled-popup host and
public routes, IsWindow/Unicode retirement, class mapping and actual Win16 class
bridging, owned-popup Win16 lifetime, foreground/constructor retirement, window
timers and real OS-process desktop routing. The exact locked-build module also
passes the 90-check public matrix and eight Win16 cases. The published commit is
in that run's
`result.json`, written last.
