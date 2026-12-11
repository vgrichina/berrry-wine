# ShowWindow whole API batch

Run: `showwindow-api-batch-fix-20261211T3656`.

This is Windows 98 emulator guest compatibility work. Authored PE/x86 fixtures
operate on guest windows and allocated guest memory, with no host windows,
real-user input, external targets, game runs, performance measurements or Wine
reference. This is an API-wide audit and regression batch, not a claim of full
Win98 behavioral parity.

Microsoft's [ShowWindow reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showwindow)
defines entry visibility as the BOOL result. It distinguishes restoring normal
state without activation (4) from showing the current state (5/8). The
[WM_SHOWWINDOW reference](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-showwindow)
describes pre-transition notification and zero lParam for explicit show calls.
These are documented contracts, not measurements from a Windows 98 VM. No
foreign setter permission, numeric LastError, undocumented message ordering or
legacy parity is inferred. Telegram 4352's foreign-extra reference is unrelated
and is not duplicated here.

| Commands | Audited state behavior | Activation boundary |
|---|---|---|
| 0, HIDE | Clears visible, retains min/max | Successor selection remains an existing gap. |
| 1, SHOWNORMAL/NORMAL | Shows and clears min/max | Existing activation path retained. |
| 2, SHOWMINIMIZED | Shows iconic, retains previous maximized bit | Startup main path activates; ordinary secondary activation remains a gap. |
| 3, SHOWMAXIMIZED/MAXIMIZE | Shows maximized and clears iconic | Existing activation and repeated-maximize sizing retained. |
| 4, SHOWNOACTIVATE | Restores normal without activation | Guest queue activation remains unchanged. |
| 5, SHOW | Shows current min/max state | Existing activation path retained. |
| 6, MINIMIZE | Shows iconic, retains previous maximized bit | Next-top-level activation remains a gap. |
| 7, SHOWMINNOACTIVE | Shows iconic, retains previous maximized bit | Does not activate the target. |
| 8, SHOWNA | Shows current min/max state | Does not activate the target. |
| 9, RESTORE | Existing one-level restore: minimized maximized windows return maximized | Existing activation path retained. |
| 10, SHOWDEFAULT | Startup selector resolves configured command, default normal | No new first-show/startup policy. |
| 11, FORCEMINIMIZE | Existing minimize alias | Unresponsive or foreign-thread forcing is not modeled or claimed. |

All six local target classes share the same matrix: registered ANSI/Unicode,
child, owned popup, builtin STATIC and zero-procedure windows. The matrix starts
from hidden, normal, minimized, maximized, maximized-then-minimized, hidden
minimized and hidden maximized states. It checks prior-visibility results,
repeat calls, IsIconic/IsZoomed/IsWindowVisible, GWL_STYLE, complete placement
prefixes, command-4 normal geometry, renderer iconic/maximized/visibility state,
activation isolation, activating ordinary show commands and unaffected siblings.
Children retain the renderer's existing parent-surface/minimize policy; no
child icon representation is invented.

NULL, unknown, desktop and known foreign targets preserve the current local
setter refusal. Distinct process memories are used with both a socket desktop
and a shared renderer. Owner publication is queried through public
GetWindowPlacement, without creating a caller-local alias. Getter admission
does not authorize setters. Invalid-target checks seed existing error state
before comparing effects; no historical LastError contract is asserted.

Actual DestroyWindow, retired handles, forced numeric HWND reuse with a new
live generation, nested ShowWindow and callback destruction check invocation
ownership. Each public export is loader-resolved and entered by real PUSH/CALL.
The fixture checks exact ShowWindow stdcall frames, EBX/EBP/ESI/EDI, one guest
continuation, complete caller frames, code bytes, allocated canaries and zero
sync-message depth. Both process memories are independent 512 MiB allocations;
fixture TIDs are checked against the real 1..16 range. No arbitrary TID is
written into a window record.

## Demonstrated defect and repair

The guest state helper omitted command 4, retaining IsIconic/IsZoomed when the
renderer partially restored the window. Renderer showWindow also treated 5/8
as restores: an iconic window's normal surface became visible although the
guest still reported it minimized. On a maximized window command 4 retained
the renderer's maximized rectangle too.

The repair adds 4 to the existing normal-state fold and renderer normal restore
branch. Renderer commands 5/8 retain an existing iconic surface using its
existing minimize path. No new retained state, callback, export, continuation,
allocation or endpoint is introduced. Existing hide/restore/minimize and saved
rectangle mechanisms remain the owners of those transitions.

The SetWindowPlacement `0add742a9` repair and its visible 1/2/3/9 transaction,
invocation-owned locals, destruction/lifetime checks, and SetWindowLong
`42495fe30` owner-PID/foreign-WNDPROC guard are unchanged. Actual show core
callers were inspected: the public handler, SWND completion in win32_dispatch,
SetWindowPlacement show phase, and private ShowWindowAsync DispatchMessage
completion. The native Win16 USER.42 implementation is separate; its existing
show/position/lifecycle controls are regression coverage, not a new bridge.

The expanded local original finishes with 5,790 passing and 156 failing
assertions; the candidate passes all 5,946. Removing only the guest change
produces 66 failures, restoring the original renderer produces 90, and disabling
each renderer command-4/5/8 component independently produces 30. All reach the
public assertions and complete cleanup. The earlier smaller baseline had
3,295 passing / 49 failing assertions and is retained separately.

The full matrix across socket-desktop and shared-renderer topologies passes
all 14,004 candidate assertions; the original has 13,692 passing / 312 failing.
Minimized/maximized publication controls independently produce 444/348 public
failures. The complete placement batch passes 16,140 and SetWindowLong passes
36,480. All 18 focused controls pass, including the actual native Win16
ShowWindow, position and timer-lifetime suites. The final Node 24 locked full
build passes. Baseline/candidate differ in one WASM function body and one of
157 compiler inputs; recompiling with the repair disabled and applying the
normal region-layout stamp reproduces the baseline module byte for byte.
The initial unstamped identity comparison failed only on that custom section
and is retained, not relabeled as a runtime failure. An early run-script import typo admitted no runtime. An
initial two-process attempt timed out acquiring weights and admitted no guest;
neither is compatibility RED. No game, reference VM, worker, benchmark box or
deployment belongs to this batch.
