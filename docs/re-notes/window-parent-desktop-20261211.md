# GWL_HWNDPARENT on the shared desktop

This is Win98 emulator guest USER API compatibility, using normal public API
calls with valid allocated guest metadata. It collects no real input and targets
no external system. No Wine or real Windows VM reference run is claimed.

[GetWindowLongA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlonga)
and [GetWindowLongW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlongw)
identify GWL_HWNDPARENT as the parent handle. The paired
[SetWindowLong contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga)
distinguishes top-level ownership from child parenting. The existing emulator
getter implements child parent / top-level owner. In contrast,
[GetParent](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getparent)
requires WS_POPUP to return a top-level owner, and
[GetWindow GW_OWNER](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
queries ownership separately. Therefore selector 15 cannot be reused for this
getter: an owned plain overlapped window must retain its GWL owner result while
GetParent retains NULL. This preserves existing supported emulator policy;
it does not establish historical Win98 LastError parity.

The original named GetWindowLongA branch reads only local parent/owner tables.
Live foreign windows returned zero despite authoritative published metadata.
The first complete public reproduction reported 863 PASS / 158 FAIL, all
foreign. Adding owned overlapped destruction/reuse and host-only negative cases
gives the final original matrix: 901 PASS / 170 FAIL. Candidate and retained
Node 24 locked-build modules pass all 1,071 checks. Restoring only the original
getter or disabling only selector 19 reproduces the same 170 foreign failures.

Only the named GWL_HWNDPARENT branch and exact read-only get_window_info selector
19 change. Non-NULL HWNDs absent from the local table may query foreign live
USER authority. The existing early local-retired guard, local parent-then-owner
calculation, NULL handling and every other GWL branch remain unchanged.
Shared-renderer lookup requires a live USER row in a live context on the same
renderer; the socket path uses the existing live publication. WS_CHILD selects
parent; other styles select owner. Host-only renderer records do not authorize
this selector. Unknown, retired and desktop handles retain zero. No metadata,
publication, import/export, class conversion, hierarchy helper, SetParent or
lifecycle code is added or rewritten. Selectors 6–11, child geometry 12–14,
GetParent 15 and GetAncestor 16–18 remain unchanged. Selector 19 was claimed
only after the public failure and GetAncestor3436's explicit board ACK.

The new test/test-window-parent-desktop.js executes public x86 A/W imports in
two independent Worker/socket desktop clients, then independent modules sharing
a renderer. Literal CreateWindowEx arguments are checked against owner-side
GetWindowLongA/W, GetParent, GetWindow(GW_OWNER), retained USER hierarchy/style
and published parent/owner/style before observer queries. Cases cover explicit
child parents, nested children, popup owner chains, owned plain overlapped
windows, child/popup precedence, unowned tops, both query directions, hidden
and visible builtin/custom A/W windows, Unicode classes, zero procedures,
native children without renderer surfaces, local queries, NULL/unknown/desktop
and host-only policy. Real guest WM_DESTROY and WM_NCDESTROY queries remain live;
retirement before surface removal, process retirement, recursive child removal
and numeric HWND reuse with a new parent are checked separately. Queries
preserve caller/owner metadata, callbacks, stack guards and nonvolatile registers.

The original and candidate full modules have identical ordinary non-code
sections and differ in exactly one code body (zero-based ordinal 4628).
The disabled module is byte-identical to the original. The retained locked
build has identical ordinary sections and code bodies to the candidate, adding
only compiler custom metadata. Evidence and recovery recipes are retained in
scratch/runs/window-parent-desktop-fix-20261211T3440/; result.json is written last.
No bench box was created. Frozen artifacts and actions remain untouched.

Focused validation passes the full WindowLong lifetime suite (3,084 PE checks
and eleven actual Win16 USER.135 NE cases, including mapped child parent and
popup owner), window extra bytes, parent/owner policy, parent validity (202 PE
and fourteen actual USER.46 NE cases), ancestor helpers and validity, SetParent
popup behavior, desktop child order, owned-form activation, class-info mapping,
UnregisterClass A/W ownership/lifetime, Unicode validity, timer retirement and
the separate NE WindowLong callback fixture. No existing test oracle changed.
The build passes under Node v24.18.1 with flock /tmp/wine-build.lock. Two-guest
suites take two emulator locks and the actual OS-process desktop suite takes
all three. A first desktop scope stopped at compilation before guest startup
because concurrent IsChild edits exposed a handler before its new import;
that closed scope is retained separately from the fresh stable-source run.
One early candidate wrapper merely required a main-only test and executed no
assertions; only the subsequent direct full-test scopes count as public proof.
The first staged-pin check compared compiler-normalized source strings with
raw Git bytes; the corrected check uses the compiler's own byte boundary and
records both raw Git hashes and input identities.

The fresh three-lock actual OS-process desktop run passes. All fifteen focused
suites therefore pass. Staged selector-19 JavaScript plus the retained candidate
passes all 1,071 public checks. All 157 original inputs recover exactly from
Git dacc4e446; that commit plus only the owned getter patch reconstructs the
candidate byte for byte. Staged source inputs and all five owned file blobs
were verified separately, excluding concurrent IsChild import/query work.
