# GetMenu and known retired windows

`handle_GetMenu` read an attached menu's retained source key, or the existing
legacy `0x80001` fallback, after the local window had been retired but before
menu cleanup. It now returns zero for a known retired local row before either
lookup. This is the only production function changed. Shared menu helpers,
source identities, fallback behavior for live windows, menu destruction and
window retirement timing are unchanged. No LastError assignment is added.

Microsoft's [GetMenu contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenu)
retrieves the assigned menu and returns NULL when there is no menu; child-window
results are undefined. The [window destruction description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#window-destruction)
describes handle invalidation. The historical [Windows 3.0 SDK GetMenu entry](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmenu)
also describes assigned-menu retrieval and NULL without a menu. These references
support the menu/lifetime distinction, not a particular Win98 numeric error or
an independently measured Windows result. No Wine reference run was used.

`test/test-getmenu-retired-target.js` loads an authored resource-bearing PE into
the complete production module and resolves public x86 imports. Actual
CreateMenu/AppendMenu/SetMenu and CreateWindowExA/DestroyWindow calls reproduce
the fault. A read-only accessor observes the existing host lookup of
`menu_clear`, after the host's real retirement and before real menu cleanup;
it returns the original export. It does not write retirement flags, replace
teardown, postpone menu destruction or synthesize the faulty menu state.

The final original module reports **233 PASS / 7 FAIL**; the candidate reports
**240 PASS / 0 FAIL**, over 336 public calls. Six failures are public dynamic
menus on normal, hidden, builtin and zero-WNDPROC windows, plus numeric and
named class-resource menus. The seventh is a supplementary legacy `menu_set`
control. A full-source compile restoring only the original handler, with the
normal layout stamp appended, is byte-identical to the original module and
reproduces all seven failures. The named module audit changes only function
12336, `handle_GetMenu`; other functions and ABI sections match.

Controls retain exact dynamic HMENU and named string-pointer identities,
resource detach/reattach and command IDs, the current live legacy fake handle,
live WM_DESTROY/WM_NCDESTROY queries, unrelated attached menus, slot reuse,
same-number new lifetimes and guest self-destruction/replacement inside a
SendMessage continuation. Queries compare window/menu metadata, attached blob
contents, heap statistics, notifications, renderer state and host effects.
Public calls check continuation count, stack guards, stdcall cleanup and
nonvolatile registers. NULL, unknown, desktop and renderer-only observations
retain existing emulator behavior; no new child or invalid-handle policy is
claimed. This is a sequential lifetime check, not a concurrent-race proof.

The actual generated NE guest exercises **10 USER.157 cases** on original and
candidate modules: mapped dynamic HMENUs, NULL, detach/reattach, destroyed
handles, later lifetimes and real far WM_DESTROY/WM_NCDESTROY callbacks, with
Pascal cleanup and register guards. The existing `win16_hwnd_query(5)` maps
HWND with `win16_h32` and HMENU with `win16_h16`; it does not merely truncate a
full HMENU. Those policies and the strict unmapped-index behavior are unchanged.
The test does not claim far-bridge host-teardown reentry, arbitrary invalid
narrow indices, Win16 resource-name parity or concurrent teardown coverage.

Eleven focused tests pass: public SetMenu target/menu admission, dynamic bars
and attached refresh, detached and nested-resource menus, public DestroyWindow
target/thread admission, timer retirement, the extracted Win16 timer lifetime
fixture and actual Win16 destruction notifications. The additional existing
**untracked** `test-win16-setmenu-result.cjs` fails before instantiation because
its extracted SetMenu closure omits `wnd_lookup_retired`. It contains no GetMenu
dependency; its SetMenu source matches HEAD. It is unchanged and unpromoted.

Initial test failures are retained: the first observer ran after the host had
already cleared the menu; an accessor was then observed twice because the
host checks and calls the property; the first NE fixture attached an empty
menu whose existing serialization path supplies no bar. The final observers
sample once before cleanup and the NE fixture appends an actual command.
No production assertion was waived. No automatic-review rejection occurred.

Evidence and recovery: `scratch/runs/getmenu-retired-target-fix-20261211T3336/`.
Git supplies source; retained patches, full compiler facts, unique compressed
modules, logs, native supervision receipts and SHA-256 manifest supply the
run-specific evidence. No game, browser, capture, performance or bench-box run
was needed. Box ID/state/expiry/stop receipt are all null.
