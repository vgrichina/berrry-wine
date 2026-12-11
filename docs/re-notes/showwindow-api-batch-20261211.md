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

The following table records the initial state/renderer audit at `e9cf39deb`.
The activation gaps in its last column are addressed by the follow-up below.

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

## Documented activation and lifetime follow-up (3664)

The remaining documented gaps are one activation batch: hiding an active
top-level (0) selects another eligible window, minimizing it (6) selects the
next eligible top-level in existing Z order, and ordinary secondary
SHOWMINIMIZED (2) activates its target. Commands 4/7/8 remain nonactivating;
all twelve command values retain the state/visibility/placement matrix above,
including the published command-4 and renderer-5/8 repair.

The [ShowWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showwindow)
provides these three activation expectations. [SetActiveWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setactivewindow)
distinguishes the calling input queue's active window from foreground process
ownership. [WM_ACTIVATE](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-activate)
describes same-queue deactivation before activation, partner HWNDs, minimized
high words, and default focus only for a nonminimized target. The tests assert
those bounded facts and focus loss before gain when both notifications exist;
they do not impose an undocumented complete cross-message order.
[SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow)
restrictions remain a separate authority boundary. No Windows VM observation
or Wine oracle is claimed or needed for these documented failures.

Successor lookup walks and wraps the existing USER top-level Z order, stays on
the actual creator input queue, and excludes hidden, disabled, child, retired
and iconic candidates. Iconic exclusion and wrap are the emulator's conservative
eligibility policy, not a claim about every Windows 98 selection edge case.
An inactive hide/minimize does not displace a different active window; no
eligible successor releases activation and focus. Owned popups retain their
existing top-level treatment. New queue activation publishes only after
callbacks and only while foreground is absent or belongs to this process;
foreground ownership is re-read after callbacks. It does not create foreign
input authority or change the existing foreign setter admission policy.

The shared activation transaction now captures a live generation across old
window deactivation callbacks. A destroyed/reused destination cannot become
active merely because its numeric HWND still exists. Host publication also
checks the original lifetime. ShowWindow admission rejects retired rows, and
its SWND continuation carries its invocation's generation alongside entry
visibility. A WM_SHOWWINDOW callback that destroys and recreates the numeric
target cannot apply the older invocation's state to the new window. Existing
nested activation serials still make callback-selected activation win. The
SWND argument order and public stdcall continuation remain unchanged; the
private callback frame adds eight bytes for generation. The callback ownership
review records the exact producer/consumer hashes.

The same tracked public-PE fixture now covers active/inactive ANSI, Unicode,
builtin, zero-procedure, owned and child windows across all commands and hidden,
normal, iconic and maximized starting states. It adds public Z-order eligibility,
no-successor/wrap, disabled, destroyed, host-retired and reused lifetimes, actual
WM_ACTIVATE/WM_SHOWWINDOW destruction, nested SetActiveWindow, and public
CreateWindowExA replacement from a guest callback. Allocator steering changes
only the next numeric handle; generation, creator IDs and callback dispatch are
real. A second initialized thread shares actual process memory and uses a real
TID in 1..16. Independent process memories exercise both socket and shared
renderer topologies, known foreign setter refusal, foreground and keyboard
input-owner preservation. Every public call retains the existing ABI,
nonvolatile-register, allocated-canary, code-integrity and continuation checks.

Evidence and recovery scripts are in
`scratch/runs/showwindow-activation-api-batch-fix-20261211T3664/`.

Final local original: 12,627 passing / 415 failing public assertions; candidate:
13,062 passing. Final two-process original: 27,384 passing / 822 failing;
candidate: 28,246 passing. Disabling hide succession, minimize succession,
ordinary secondary-2 activation, shared activation generation validation,
SWND generation validation and retired admission separately produces
135/144/114/3/5/19 local public failures. Disabling foreground authority produces
9 failures in the two-process matrix. All complete assertion reporting and
native closure without leaks; admission-only exits are not compatibility RED.

The complete placement and SetWindowLong batches pass 16,140 and 36,480
assertions. All 23 focused regressions pass, including native Win16 show,
position, focus and lifetime coverage. The async fixture first exposed its old
private frame-size assertion, then an unmapped placeholder WNDPROC reached by
the newly correct hide deactivation. It now loads real executable PE callback
bytes and checks the extended private frame while retaining the same public
DispatchMessage stack/result assertions. Those earlier fixture failures are
retained separately. No production workaround suppresses activation callbacks.

The Node 24 locked full build passes. Exactly three of 157 compiler inputs
change. The tested canonical candidate matches the final full-build module;
compiling with all three source changes disabled and applying the canonical
region-layout stamp reproduces the original module byte for byte. Initial
callback-census and compile failures, superseded fixture assertions and
admission-only waits remain named failed scopes, not successful runs or RED
contract proof. No game, performance run, worker or external box was created.
