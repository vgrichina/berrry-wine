# SetSysColors notification

`SetSysColors` previously changed the shared system-color overrides and cached
brushes but omitted `WM_SYSCOLORCHANGE`. The public x86 regression reproduces
this independently: the original palette and subsequent `GetSysColor` answers
are correct, while registered top-level window procedures receive no message.
This is guest Windows palette/window compatibility, not real input capture.

Microsoft's [SetSysColors contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setsyscolors)
requires notification and repainting of affected visible windows.
The [WM_SYSCOLORCHANGE contract](https://learn.microsoft.com/en-us/windows/win32/gdi/wm-syscolorchange)
identifies top-level recipients and requires applications to forward the message
to common controls. The [SendMessage broadcast contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagea)
includes hidden/disabled top-level windows and popups and excludes children.
These are documentation-based expectations, not measured historical Windows
results or numeric error claims.

`handle_SetSysColors` keeps its existing sequential scalar reads, override
semantics, brush recoloring and BOOL/stdcall cleanup. Only after the entire pair
of arrays has been consumed does `syscolor_notify` snapshot top-level HWNDs and
their generation tokens in an invocation-owned allocation. Owned popups qualify
regardless of their owner field; WS_CHILD and message-only records do not.
The existing general SendNotify broadcast uses a zero-parent test, which would
exclude owned popups, so it cannot be reused unchanged. The scoped snapshot
follows the existing WM_FONTCHANGE broadcast's lifetime checks and uses the
existing synchronous `wnd_send_message` for local x86/native recipients.

Each target is revalidated against retirement and generation before delivery.
A callback can query colors, make another complete palette change, destroy
itself or a later target, and create a replacement without overwriting the outer
iteration or receiving a stale outer notification. Registry, palette and heap
locks are released before guest entry. Callback results do not replace the
caller's BOOL. A bounded incomplete x86 send traps instead of reporting successful
notification; the existing sender retains responsibility for CPU/token/stack
restoration. No new callback producer or export is introduced; the ownership
census remains unchanged.

Visible recipients use the existing client damage/erase propagation and deferred
NC paint flags. Default window background painting then reads the changed system
class brush. Caption gradients currently use fixed classic colors; the NC test
verifies an actual scheduled repaint by replacing and recovering one pixel,
without asserting that this repair changes those hardcoded gradient colors.
DefWindowProc does not provide automatic common-control notification forwarding
in this route; the test separately proves explicit application forwarding.

Other owning threads retain queued delivery through the existing shared queue;
far procedures retain Pascal message-pump delivery rather than being entered as
near x86 callbacks. No cross-process broadcast or new cross-thread synchronous
fidelity is claimed. The separate Win16 USER.181 WORD-index bridge is unchanged.
Its real far-call, shared cached-brush and local/cooperative/Worker regression
continues to pass.

`test/test-set-sys-colors-notification.js` uses a generated PE, public imports,
RegisterClassEx/CreateWindowEx, real RET 16 WNDPROCs, public GetSysColor and
GetPixel, and a real caller continuation. It checks all top-level recipient
categories, child exclusion/explicit forwarding, zero message parameters,
full-width callback results, duplicate indices, untouched/default colors,
valid sparse page-crossing arrays, actual HEAP_SHARED allocations and aliased
input arrays. Every public call checks ESP, nonvolatiles, callback depth, guest
continuation, code and stack perimeter preservation. Nested palette/destruction
and real registry-slot replacement are exercised from the guest callback.

Evidence: `scratch/runs/setsyscolors-change-notification-20261211T3204/`.
The final public suite reports **59 PASS / 25 FAIL before**, **84 PASS / 0 FAIL
after**, and **63 PASS / 21 FAIL** when only local notification is disabled while
repainting remains enabled. The gated Node 24 build and 20 focused test
entrypoints pass, including the unchanged original roundtrip test, Win16 system
brushes, message dispatch, callbacks, window lifetime, painting, FlashWindow and
CloseWindow. An initial roundtrip compile detected a concurrent source edit;
the fresh unchanged test passed. An accidentally selected historical browser
palette fixture stopped at its missing-output-directory argument check before
launching anything and was not retried. The additional
`test-systempalette-shared-output.js` test fails with
`ESHAREDHEAP_LINEAR_ACCESS` in GetSystemPaletteEntries, identically on the
retained original module; it does not call SetSysColors and remains unfixed.
Early notification-test assumptions about message-only creation (currently
normalized by CreateWindowEx) and variable caption gradients were corrected;
their initial logs remain in the evidence directory.
