# EnableWindow whole supported API batch, 2026-12-12

`handle_EnableWindow` used a style snapshot taken before synchronous
WM_CANCELMODE. A guest callback could change unrelated style bits, reenable a
disabled target, or destroy it and create another window with the same numeric
HWND. The outer disable then overwrote the style change, could leave its target
enabled, or disabled/notified the replacement lifetime.

The handler now retains the original generation, checks that the original row
is still live after cancellation, and reads its current style before changing
WS_DISABLED. Its prior-disabled return remains an invocation local sampled at
entry. No window is accessed after WM_ENABLE. The entry admission repair and
the previously working WM_ENABLE self-destruction path remain intact. Only this
function changes; SetParent e767645d8 and the earlier positioning, showing,
placement and window-long repairs are preserved.

Microsoft documents the [previous disabled-state return and synchronous
notifications](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow),
[WM_ENABLE after WS_DISABLED changes](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-enable),
and [default WM_CANCELMODE capture release](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-cancelmode).
The parent-disable description specifies implicit child disabling without child
WM_ENABLE; it does not prescribe rewriting each child's own WS_DISABLED bit.
The [IsWindowEnabled query](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowenabled)
and existing input-eligibility distinction are preserved. No new foreign-setter
permission or numeric LastError contract is inferred. NULL, desktop, retired,
absent and known-foreign setter results below describe the existing emulator
support boundary, not measured Windows 98 behavior.

`test/test-enablewindow-api-batch.js` loads a generated PE into the whole
production module. Public loader-resolved x86 thunks, real PUSH/CALL/stdcall
continuations and guest WNDPROCs exercise the following in one batch:

| Dimension | Cases |
| --- | --- |
| Local targets | A/W custom top-level, child and owned windows; A/W BUTTON; live zero-WNDPROC |
| State and BOOL | Hidden, visible, iconic; initially enabled/disabled; 0, 1, 2, 0x100, 0x10000, 0x80000000, -1, -2 |
| Callbacks | A/W top-level/child/owned/subclassed BUTTON, each state/BOOL/previous-state combination at WM_CANCELMODE and WM_ENABLE; inert high-bit LRESULT, unrelated style write, nested self/sibling EnableWindow, self-destruction, destruction plus numeric reuse |
| Lifetime | NULL, desktop, unknown, removed/reused slot, actual renderer retirement; replacement generations cannot inherit an outer call |
| Ownership | Real init_thread TIDs 1–16, public creator TID/PID outputs, distinct process memories, known-foreign setter nonmutation |
| Publication | Local USER queries, renderer's authoritative selector, socket desktop, shared renderer; owner PID, generation, enabled and USER-style publication |

Every public call checks finite completion, exact stack cleanup, continuation
count, nonvolatiles, caller-frame preservation, code bytes and stack canaries.
Guest allocation guards and original authored code are checked at cleanup.
Callbacks journal HWND, message, both parameters, current style/enabled state and
creator TID. Ordinary notification assertions use documented cancel-before-enable
ordering. Callback-induced intermediate ordering and Win98 LastError parity are
not asserted as a Windows oracle. The replacement allocator is steered only at
actual destruction; public DestroyWindow/CreateWindowEx allocate all rows and
generations. No private handler exports or replacement window-table records
supply the outcome. All fixtures touch emulator guest windows/memory/queues.

The final unchanged fixture reports **87,137 PASS / 648 FAIL** on the original
module and **87,785 PASS / 0 FAIL** on the candidate. A candidate with only its
generation comparison removed reaches **720 public assertion failures**; a
candidate with only the post-cancellation style reread removed reaches **288**.
Both negatives complete normally with assertion exit 1 and no leaked tracked
processes. They are behavioral failures after public API calls, not admission
or harness failures. The separately compiled paired original is byte-identical
to the retained original canonical artifact after adding the normal region-layout
custom section; all 157 compiler inputs otherwise match.

Node 24 locked full builds pass, including the final test source. The retained
candidate is byte-identical to that final build. Full ShowWindow (28,246),
placement (16,140), SetWindowLong (36,480), SetWindowPos (135,732), and SetParent
lifetime (253) checks pass. Fourteen additional focused entries pass: the prior
EnableWindow test, actual NE USER.34/35, invalid-target and reentrant-destroy
controls, IsWindowEnabled desktop, invalid/foreign-thread destruction, callback
ownership, capture, Win16 positioning, timer lifetime, Win16 ordinary/modal
destruction, and enabled-popup public-only (35 checks on both original and
candidate). Existing fixtures remain unchanged.

The enabled-popup wrapper's small `.cjs` companion fails on both modules before
instantiating either: its mocked exports omit `wnd_get_style_export`, required
by current ProcessDesktop.rows. The supported `--public-only` path separately
executes the real module successfully. Three short additional scopes failed
nonblocking slot admission before executing their test; they have empty logs,
exit 1 and no leaked tracked processes, and are not behavioral RED results.

Evidence: `scratch/runs/enablewindow-api-batch-fix-20261212T3716/`. Initial fixture
attempts retained an out-of-range desktop allocator error and an incorrect final
state expectation when WM_ENABLE itself explicitly rewrote WS_DISABLED. Both
were corrected before the final unchanged comparisons. The first build refusal
was the new test spelling WS_DISABLED as a region-like raw hexadecimal literal;
the test now uses `1 << 27`. These failures are not counted as production RED.

No Wine or real Windows VM reference, game run, performance measurement,
capture, remote box or deployment was used. Exact historical ordering and
foreign-setter parity are not needed to establish this callback lifetime/style
defect. Existing SetParent oracle requests 4439 and 4352 remain separate.
