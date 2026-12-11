# SetWindowPlacement structure length

Run: `setwindowplacement-length-fix-20261211T3268`.

This is Win98 guest USER compatibility for original programs inside the
emulator. No game binaries, real input, Wine reference runs or security
research were involved.

Microsoft's [SetWindowPlacement contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowplacement)
requires `length = sizeof(WINDOWPLACEMENT)` and FALSE on an incorrect length.
The official [WinUser.h](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/WinUser.h)
declares three UINTs, two POINTs and one RECT for Windows: 44 bytes. The
additional `rcDevice` displayed by the documentation is conditional on `_MAC`
in the header; it does not change this Windows ABI. Microsoft Press's
[Programmer's Guide to Microsoft Windows 95](https://www.bitsavers.org/pdf/microsoft/windows_95/Programmers_Guide_to_Microsoft_Windows_95_1995.pdf#page=89),
printed page 70, documents validation for version 4.0 applications and an
exception for version 3.x applications. The authored PE explicitly selects
subsystem version 4.0. No application-version dispatch policy is added here,
and no numeric Win98 LastError is inferred.

Earlier context: `test-window-placement-shared-output.js` contains an optional
getter length diagnostic; the December 4 shared-output and roundtrip notes
excluded length validation. The existing mapping and notification tests protect
the later position transaction and invocation-owned field snapshot. That
transaction must remain intact.

The only runtime change is seven lines at the start of
`handle_SetWindowPlacement`: read length with `gl32`, reject anything except
44 with EAX=0, advance ESP by 12, and return. Rejection precedes placement
field reads, movement, min/max changes, activation and guest callbacks.
LastError is left unchanged. Every subsequent line of the setter is unchanged,
including the pre-callback Wasm locals and destruction checks. The separately
owned `handle_GetWindowPlacement` change in the same file is excluded from
this commit's setter patch.

`test/test-setwindowplacement-length.js` loads an authored PE into the complete
production module, resolves public USER32 exports and executes guest x86
PUSH/CALL/RET. Its readable buffers hold all 44 bytes even when length is
0, 28, 43 or 45. Transports are ordinary linear memory, actual public
HEAP_SHARED allocation, and six nonaffine crossings, including all three
crossings inside the length DWORD. Split backing uses the module's existing
mapping setup export; the tested setter calls are public guest calls.

The test checks 480 invalid requests across visible, hidden, minimized,
maximized and child windows, with normal/minimized/maximized show commands.
It compares window/client/paint state, foreground publication, the guest
callback counter and input queue, entire input/backing guards and an unrelated
allocation. Import tracing permits exactly one four-byte shared-authority
length read for shared input, and no other host calls. Stack guards,
nonvolatile registers, bounded return and released callback/span state are
checked throughout. Eight valid44 controls use literal expected geometry.
An actual CHANGING callback overwrites consumed fields, frees the shared input,
then nests invalid and valid placements; the outer call still uses its
original geometry/show state. Cleanup retires windows, class, shared heap,
virtual mappings, guest allocations and audio.

The original module fails 1,441 of the final test's 2,437 checks: all 480
wrong lengths succeed with window effects, and the nested invalid call
succeeds. The candidate passes all 2,437. A separately compiled negative
control removes only this guard, restores the exact HEAD setter transaction,
and again fails 1,441 checks. Binary comparison proves the candidate and
disabled module differ in only the setter's function body, with all other
standard sections identical. The initial baseline also predates the other
worker's explicit desktop admission in the getter; its binary differs from
the disabled module only in that getter body. Source hashes account for that
foreign delta; no unrelated transaction was reverted.

Eight focused checks pass: placement client geometry, complete placement
notifications/lifetime/reentry/state cases, all 43 nonaffine placement splits
(955 calls), WINDOWPOS changing transaction, min/max transaction, sparse
client/screen point conversion, public normal placement roundtrip and public
shared placement output. The mandatory Node24 locked build passes.

One supplementary `test-movewindow-child-size.js` assertion fails at line 138:
its expected host z-order list omits the child entry. The identical failure
reproduces with the placement guard disabled; this fixture does not call
SetWindowPlacement. It is retained as a failure, with no fixture waiver or
unrelated runtime change. Fontview's legacy fixture was inspected but its
EXE/font/CRT/MFC files are absent, so no Fontview run or capture was launched.
There is no USER.371 bridge or call to the Win32 setter in the Win16 dispatcher;
generated ordinal names alone do not provide Win16 placement coverage.

Initial evidence-helper path/exit-shape mistakes and a fixture assumption that
public reserve/commit would produce nonaffine backing were corrected before
the successful contract run. The first candidate test incorrectly expected no
shared-authority read; the assertion now permits only the exact length read.
An initial disabled-source hash assertion exposed the separately owned getter
desktop change; the corrected proof explicitly accounts for it. All failures
and closed scope receipts remain in the run directory.

Limits: invalid pointers/targets, legacy-version exceptions, off-screen or
workspace coordinate policy, minimized point placement, new restore flags,
Win16 placement implementation and gameplay are outside this change.
Existing valid normal/min/max/restore-to-max state and flags tests remain
unchanged. No boxes, browser sessions, workers, deployments or performance
measurements were created.
