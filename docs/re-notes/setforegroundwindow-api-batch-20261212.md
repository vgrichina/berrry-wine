# SetForegroundWindow supported API lifetime batch, 2026-12-12

This work operates only on emulated Win98 guest windows and input queues.
It uses no host windows, real-user input capture, external targets, games,
Wine reference runs, benchmarks, screenshots or deployments.

Microsoft's [SetForegroundWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow)
describes activating the specified window and bringing its creator thread to
the foreground. Its BOOL indicates whether the window was brought forward.
[GetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getforegroundwindow)
queries foreground identity. These current public contracts inform expectations;
they do not establish complete historical Win98 behavior for unusual targets
or reentry. This batch adds no foreground-lock timeout, AttachThreadInput,
foreign activation authority, undocumented LastError or WM_NCACTIVATE policy.

The defect was a mismatch between guest activation admission and renderer
publication. `activate_window_with_host` accepted a retained retired USER row
and only checked its lifetime after activating its top-level. A retired child
could therefore return FALSE after changing the active HWND and focus to its
live parent. A retired top-level could send the old active window WA_INACTIVE
before rejection. A live grandchild underneath a retired ancestor had the same
problem even though its own public IsWindow query remained TRUE.

Real x86 callbacks exposed two publication faults. SetParent could move the
still-live requested child under another top-level while the activation callback
ran. The old helper then returned TRUE and published that new top-level to the
renderer while the guest active queue still selected the originally admitted
top-level. A callback could also temporarily reparent the child, destroy its
original top-level, create a replacement under the same numeric HWND, reattach
the unchanged child and independently foreground the replacement. The outer
helper then published the child again on behalf of a top-level generation it
had never admitted. The existing child generation check could not detect this.

`activation_target_chain_live` follows the same bounded WS_CHILD ancestry as
`wnd_top_level`, rejecting retired rows while preserving renderer-only and
known-foreign delegation. Owner links remain separate from child ancestry.
`activate_window_with_host` validates that chain before any transition. After
callbacks it retains the existing target-generation and active-winner guards,
then revalidates the chain, current top-level relationship and the admitted
top-level generation before calling the renderer. An abandoned outer request
returns FALSE; an independently completed nested activation keeps its own
publication. These are emulator lifetime invariants, not a measured Windows
nested-callback ordering oracle.

| Target or transition | Supported behavior checked |
|---|---|
| Local custom A/W, builtin A/W and subclass top-level | Nonzero BOOL; actual active/focus notifications and foreground publication |
| WS_CHILD | Existing promotion to its top-level, including hidden/disabled child controls |
| Owned popup | Activated independently of its owner |
| Hidden / disabled / iconic top-level | Existing activation admitted; disabled/iconic focus refusal retained; hidden/iconic public foreground query filters to desktop |
| NULL | FALSE; active/focus retained; existing harmless host delegation retained |
| Unknown / desktop / destroyed | FALSE; queue and window state retained |
| Retired target or ancestor | FALSE before callbacks, active/focus changes or renderer publication (repaired) |
| Fresh numeric reuse | New generation admitted by a fresh public request |
| Retired previous active row | Existing SetActiveWindow lifetime guard preserved |
| Real other-TID local HWND | Existing renderer delegation; no invented owner-queue activation or cross-thread callback |
| Known foreign process HWND | Existing shared-renderer or ProcessDesktop routing retained; owner/caller queues unchanged |
| Callback selects another window | Existing nested winner preserved |
| Callback destroys / retires / replaces target | Existing target-generation guard preserved; no abandoned renderer publication |
| Callback retires a child ancestor | Chain rechecked before renderer publication (repaired) |
| Callback reparents live child | Changed top-level relationship invalidates outer publication (repaired) |
| Callback replaces top-level while preserving child | Top-level generation invalidates outer publication; nested winner retained (repaired) |
| WM_NCACTIVATE | Existing missing emission explicitly observed; real explicit SendMessage controls prove journal coverage |

`test/test-setforegroundwindow-api-batch.js` loads the full canonical source
module and resolves public PE x86 thunks with GetProcAddress. A/W registration,
creation, subclassing and callback reentry execute actual guest code. Allocated
code/data/stacks have canaries; calls use real PUSH/CALL stdcall frames,
nonvolatile register checks, RET 16 callbacks and an actual caller continuation.
Guest TIDs 1..16 share memory. Independent processes exercise both a shared
renderer and the actual socket ProcessDesktop publication/query/routing path.
Host retirement uses the existing deterministic lifecycle seam. It is not an
invented Win16 adapter, a concurrent Windows race oracle or a host-input test.

WM_NCACTIVATE emission/veto/ordering remains an uncertain separate lane requiring
an owner real-Windows VM reference. Current hidden/iconic query filtering,
child promotion and foreign routing are observed emulator policies, not newly
asserted full Win98 parity. The 47db06329/73bd131d0 SetActiveWindow guards,
65f6cefcd/f9b41fd90 SetFocus, DestroyWindow, EnableWindow, ShowWindow, placement,
SetWindowLong, SetWindowPos and SetParent repairs remain intact. Parked 4439/4352,
Turok's DirectInput work and its supplemental Unacquire gap, frozen Arcanum2928
and Unicode3404 actions, and Jazz2 fixtures are untouched.

Validation evidence and source/module identities live in
`scratch/runs/setforegroundwindow-api-batch-fix-20261212T3756/`.
The final candidate passes 8,906 public checks. All nine full neighboring USER
suites pass (360,350 checks). The frozen whole public baseline has 252 failures (84 local);
removing admission, child-chain admission, chain publication, reparent validation,
top-level generation or the preserved target-generation guard produces 38,
10, 12, 18, 12 and 32 local failures respectively. Original foreground/input routing, public BringWindowToTop and actual
NE USER.45, held-keyboard state, foreground DirectInput, window timers, actual
NE dialog focus/destruction, PE/NE callback generation and synchronous ownership,
ProcessDesktop foreground queries and host shutdown controls pass. Legacy tests
that read the mutable standard build artifact use an exact read-only redirect
to the retained candidate; test source and guest/host semantics are unchanged.
Earlier fixture cleanup
failure and intermediate candidates' incomplete lifetime coverage are retained
and excluded from final acceptance. No Boat box was created. `result.json` is
written last.
