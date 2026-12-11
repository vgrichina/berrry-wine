# SetWindowPlacement whole API audit

Run: `setwindowplacement-api-batch-fix-20261211T3644`.

This is Windows 98 guest compatibility engineering: authored x86 calls operate
only on emulator guest windows and allocated guest memory. No real input, host
windows, external targets, Wine oracle, game binaries or performance runs.

Microsoft's [SetWindowPlacement contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowplacement)
defines a BOOL operation on a supplied window and placement. Its
[WINDOWPLACEMENT contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement)
allows the [ShowWindow commands](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showwindow).
In particular, SW_HIDE hides, and SW_MINIMIZE, SW_SHOWMINNOACTIVE and
SW_FORCEMINIMIZE minimize. The Windows SDK header's three UINTs, two POINTs and
one RECT occupy 44 bytes; the documented additional rcDevice is under `_MAC`.
No numeric historical LastError or undocumented foreign setter permissions
are inferred from these sources.

The audit reads the entire handler before proposing a change:

| Bytes | Field | Existing implementation / audit boundary |
|---|---|---|
| 0..3 | length | Requires 44 before any placement-field reads or callbacks. |
| 4..7 | flags | Not consumed. SETMINPOSITION, RESTORETOMAXIMIZED and asynchronous posting are existing gaps. |
| 8..11 | showCmd | Invocation-owned local before the normal position transaction. Visible-window shortcut omits several documented commands. |
| 12..19 | ptMinPosition | Not consumed; getter uses its existing (0,0) policy. |
| 20..27 | ptMaxPosition | Not consumed; getter uses its existing (-1,-1) policy. |
| 28..43 | rcNormalPosition | All four DWORDs read through gl32 into locals before CHANGING; set_window_pos_core owns changing/commit/changed and client geometry. |

The normal-rectangle getter retains its preexisting current-rectangle policy,
including parent-client child coordinates. Workspace offsets, offscreen
adjustments, custom min/max positions and precise legacy flag behavior are not
implemented by this change. A real Windows VM is the appropriate reference
before extending their Win98 details; no Wine behavior is used. This is a
whole API audit and regression matrix, not a claim of complete placement parity.

Local custom A/W, builtin, zero-procedure, child and owned popup windows enter
the local position transaction. NULL, unknown, desktop and known foreign
targets retain the existing setter refusal. Getter desktop/foreign admission
does not authorize foreign setters. Retirement and numeric reuse are checked
through actual DestroyWindow and live generation publication. Distinct process
memories and both socket-desktop and shared-renderer topologies check owner
publication and absence of caller-local aliases. The SetWindowLong
`42495fe30` foreign WNDPROC/PID fixes remain intact; Telegram 4352's pending
foreign-extra reference is neither duplicated nor extended.

There is no actual native Win16 USER.370/371 placement adapter in win16_user;
generated names are not an implementation. Existing Win16 position/lifetime
controls are relevant regression coverage, not placement-bridge parity.

The demonstrated defect is in the show phase after the normal position
transaction. A visible window previously took a shortcut which handled only
1/2/3/9; hide (0) and minimize aliases (6/7/11) were ignored. The hidden-window
branch also overwrote the show core's failure result after callback destruction.
The repair routes hidden windows and commands outside that shortcut through
`show_window_core`, retaining its BOOL and redirected continuation ownership.
The normal rectangle transaction, invocation-owned locals, early length guard,
local admission and existing visible 1/2/3/9 transaction remain in place.

The new public PE regression calls the loader-resolved exports with real x86
PUSH/CALL, exact stdcall cleanup, nonvolatile registers, complete caller frames,
continuation counts and allocated canaries. Both processes have separate
512MiB memories, distinct process IDs and real fixture thread IDs in 1..16.
The complete 44-byte input is tested in ordinary and HEAP_SHARED allocations
and all 43 nonaffine structure crossings. Invalid lengths still supply a full
readable structure. No admission error is counted as a compatibility failure.
The matrix covers every command 0..11, six local target classes, hide from
normal/hidden/minimized/maximized states, prior state visible in callbacks,
normal position, full owner placement queries, existing foreign setter
refusal, retirement/reuse, a nested public placement after input mutation and
callback destruction. Point/flag inputs and their existing policies are
explicitly distinguished from new implementation support.

Final original and exact-disabled modules each produce 15,912 passing / 228
failing assertions; the locked candidate passes all 16,140. The local matrix
has 6,492 passing / 114 failing assertions on the original and 6,606 passing
on the first candidate (identical executable sections to the final candidate).
Disabling the complete repair recovers the original module byte for byte.
Four command controls produce 69/17/17/17 public failures for hide/6/7/11;
each of four normal-rectangle field controls produces 312 failures. Four
owner-publication controls for minimized/maximized/XY/WH selectors produce
48/12/24/24 failures. Every control reaches the public assertions and closes
normally. The candidate and each WAT control differ from the original in only
one function body; all other standard WASM sections are unchanged.

All 15 focused checks pass: placement client geometry, notification/reentry,
nonaffine mapping, WINDOWPOS changing and min/max transactions, shared output,
roundtrip, setter length, getter length, getter invalid targets, show-time
destruction, position sibling destruction, actual Win16 position and timer
lifetime, and the complete SetWindowLong batch (36,480 assertions). The final
Node24 locked full build and LoadPE caller gate pass. No game/reference run,
box, worker or deployment is part of this batch.

The evidence retains an initial two-slot admission timeout (no runtime), three
closed early fixture errors (caller code-cache invalidation, shared-pointer
access and baseline cleanup bookkeeping), and one intermediate baseline
before the final prior-state assertions. None is substituted for the completed
original/candidate/control results. The first shared build failed solely on
the concurrently owned Anachronox app review hash; its owner's review resolved
it and subsequent full builds passed. Foreign changes were preserved.
