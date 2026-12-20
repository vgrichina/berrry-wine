# Win16 ordinary signed window positions

Task10492, 2026-12-20. Compatibility for emulated Windows-owned windows;
self-contained authored NE callers and bounded logical geometry only. No
rendering tests, original-game claim, Wine reference or Windows VM measurement.
Read AGENTS/CLAUDE, messages, build, memory and positioning/coordinate reviews.
Explicitly adopted released10484 ALL15 before editing: 09e and the seven
Palette/Debug/Rgn/MsgTime/SetRect/PtOffset/DCPosition public NE tests and notes.
Those fourteen adopted tests/notes remain unchanged. Other WIP is unadopted.
Base main: aec78a900e4a098c8d1aff74d17742e124d7c2e9.

## Primary contract established before editing

Microsoft [Windows SDK3 Reference volume1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#movewindow)
defines MoveWindow X/Y as ordinary int positions: screen coordinates for
popups, parent-client coordinates for children. Zero bRepaint suppresses
repainting. SetWindowPos also takes int X/Y; NOMOVE ignores position, NOSIZE
ignores size, NOREDRAW suppresses drawing and NOZORDER ignores insertion.
Both historical setter signatures return **void**. The test deliberately
does not infer a historical BOOL/error return from the emulator's result.
[Volume2, data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. CW_USEDEFAULT is documented separately for creation;
neither setter documents that exception for its ordinary int positions.
This supports sign extension, including -32768, rather than sentinel widening.

Inspected the exact two Pascal wrappers, native move_window_core and
set_window_pos_core, lib/host-window.js move/RECT backend, and parent-client
screen helpers. The native host recognizes widened 0x80000000 as a default;
SetWindowPos additionally turns it into NOMOVE. Creation keeps that handling.

## Actual public RED before own production edit

Adopted09e SHA256:
af177a5109272a16fe04f941e52921b23d2dd6c81993e5696e96b195cbc8ac56.
Full-source RAM normal:
fbc01ea350bdf0a071e19cbdb1cc0f30a53cd2217c26dc3c2e2482f66e2f47e4;
compat:
c82b7f78a46e3c0ff5ab50faad479e4c8aaab774e452347d2b6fdb249c77e3d0.

Actual relocated USER56/232 FAR CALLs first move an owned popup ordinarily;
USER32 GetWindowRect independently confirms those controls. Four fresh probes
per mode then fail: MoveWindow(-32768,17) returns RECT [19,17,27,23] instead
of [-32768,17,-32760,23]; its y-first probe retains -9 instead of -32768.
SetWindowPos with either minimum coordinate retains [19,-9,27,-3]. Each
expected minimum is literal signed16 geometry. This is not an old canonical
missing API, a private wrapper invocation, or a mocked geometry consumer.

The own production change is precisely FOUR win16_coord -> win16_short
call targets: x/y in those two wrappers. Current09e SHA256:
acebfc2d56a54fb0b46ffd1e5ab3da8ab4f5b00799f8ccd4b175f43139aebb94.
Reversing exactly four reconstructs the adopted SHA above. Width, height,
flags, Z-order policy, creation, global helper and other APIs are byte-identical.

## GREEN and meaningful controls

New discovered unit test test/test-win16-window-position-signed.js passes
both current full-source RAM modes: 146 public calls, 96 RECT queries.
Normal:
b0dce4d91b6a6c3e5acffbf9606382c0e69323f011ff4042765177f20b390799;
compat:
6a4807cafa604551eead517ff276873aa0f97f6dc7dab62eeba899dad711ad2e.
Fixture SHA256:
ffdf3655d6554e5e757435c54baabba6e7f03acc858e5d200eb845fd1ff7ac5f.

Each axis covers minimum/maximum, ordinary negative/positive and offscreen
positions. The moved popup/child stays 8x6; the parent stays 80x70. Ignored
small size inputs distinguish NOSIZE, and distinct positions distinguish
NOMOVE. Public queries cover an owned popup's screen coordinates, child
parent-client coordinates, parent movement propagating only to children,
and preserved previously returned RECT bytes. Public ClientToScreen checks
the borderless parent's literal origin. HWNDs traverse real wide-handle maps;
zero/nonsense/unmapped/deleted targets cannot commit or alter live windows.
This preserves existing invalid-target policy without inventing a Win16
void-return error contract.

Every public call checks Pascal cleanup, caller CS:IP, full non-result
registers, selectors including nonzero FS/GS, lower stack perimeter and the
entire caller suffix. Query argument words and immediate stack guards remain
exact. RECT outputs have byte guards, odd offsets, nonzero selector at offset0 and
last complete offset65528 in a full65536-byte data descriptor, with code
selector decoys. Creation/destruction's existing cleared DX and consumed
callback frame are treated separately from native geometry/query calls.
Public CW_USEDEFAULT creation still yields literal [20,20,500,341].

Seven RAM semantic mutants fail the intended public RECT checks: revert each
conversion separately, remove the global sentinel, ignore NOMOVE, ignore
NOSIZE. Four more fresh mutants zero-extend each coordinate and are caught
by a transparent delegated native move import trace. That supplemental check
matters: a RECT16 alone aliases signed and unsigned positions modulo65536.
It is not represented as a public 32-bit query or independent Windows run.
All position probes require NOREDRAW at that boundary. No setup failure is
counted as a caught mutation.

All SEVEN adopted public NE suites pass unchanged on BOTH exact modules:
DCPosition121 calls/52queries including nested SaveDC/RestoreDC and brush
state; PtOffset138; SetRect68; Rgn43; Palette37; Debug17/seven logs; MsgTime42
plus mixed public Win32/Win16 retrieval. Existing current-position-ex,
SetViewportOrgEx (including SaveDC/RestoreDC), public PE current-position
shared/linear, and public PE window/client RECT shared/linear neighbors pass
both exact modules. Native Win16 positioning/Z-order/deferred bridge checks
pass both compiler modes. Backend region19 logical checks pass normal.
Pixel-based saved-state and broad paint/default-procedure suites were not run.

Manifest/fragments/logicalAND/handlerESP/silent-stub/noPython/scratch-dependency,
syntax, scoped whitespace and unit discovery checks pass (3841 discovered
tests; this test is in the unit tier). The discovery
returns test/ prefixed paths; an initial unprefixed includes check was false,
then the exact discovered unit entry was confirmed. Fixture-only overbroad
DX preservation and a DS/SS decoy alias were corrected; neither is a
production regression or a mutation success. No automatic review rejection.

## Publication limit and recovery

Known disk floor remains breached. RAM-focused/tiny text only; no capacity
poll, cleanup, full build/game, run allocation, source snapshot or persistent
module copy. No changes to reservations6531 or pending owner proposal6848.
Required normal Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh remains
UNRUN. Therefore all17 owned paths remain uncommitted WIP; no pull/push.
Publication still needs safe headroom, that build and focused canonical
checks, an explicit all17-path commit, then strict-SSH pull --no-rebase
--no-edit origin main and push. RAM results do not imply canonical build
success. Exact owned Git diff/new-file patches and hashes are retained in
the session; no binary diff exists because no module was written.
The module hashes include preserved foreign WIP; the own-patch archive alone
does not reconstruct those entire modules.

Conditional scratch/runs/win16-window-position-signed-10492-20261220/result.json
is not allocated below the known floor; its absence is checked at closeout.
Foreign originals/holds/donors/recovery/UT proofs, nativeHelp10+ owned by
CROSSDOCTXN10496, offline5/Rome5/CAPS11/nativecleanup2 and test repairs remain
untouched/unadopted. Pending WinVM/CHIPEDIT requests are not repeated.
Box ID/state/expiry/stop receipt: null. No workers or public deployment.
Telegram completion API accepted message6884; read status unknown. Inbox
consumer pending list was empty. Owned board watcher is stopped at release;
all focused subprocesses exited and emulator locks were released.
