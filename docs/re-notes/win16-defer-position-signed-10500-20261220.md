# Win16 deferred window position signed coordinates

Task10500, 2026-12-20. Emulated Windows-owned window batching compatibility;
authored self-contained NE programs, logical geometry only, no game claim,
Wine reference, security work or Windows VM measurement. Read AGENTS/CLAUDE,
build, concepts, messages, memory map and released10492 window-position note.
Explicit ADOPT/OWN released10492 ALL17 precedes edits; source plus all eight
public NE tests and notes adopted together. Those sixteen tests/notes are
unchanged. Main base aec78a900e4a098c8d1aff74d17742e124d7c2e9.

## Primary contract and exact cause

Microsoft [SDK3 reference volume1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#deferwindowpos)
defines x/y as int, with child coordinates relative to the parent client area.
Its [data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
define int as signed16. Defer returns an updated handle, which may change;
the next Defer or End must receive that returned handle. Begin reserves a
batch; End applies stored positions. Historical SDK3 End returns void: tests
of its 0/1 result below preserve emulator policy, not a historical BOOL claim.
Creation CW_USEDEFAULT is separate from this ordinary signed int contract.

Inspected exact USER259/260/261 wrappers, mapped handles, shared native HDWP
repository/validation/release, Win16 continuation and SetWindowPos bridge.
Defer used win16_coord for x/y, widening word8000 to 80000000. End then pushes
the stored coordinates as WORDs for SetWindowPos: that widened sentinel loses
its low16 bits, becoming zero. This differs from immediate SetWindowPos's
previous sentinel behavior. Count/cx/cy/flags/Z-order and backend are unchanged.

## RED before production edit

Adopted09e SHA256 acebfc2d56a54fb0b46ffd1e5ab3da8ab4f5b00799f8ccd4b175f43139aebb94.
Before-edit full-source RAM modules:
normal37e4411ed47b9c0dcac5eceb388603327d96678bed70db7769c17f7149b2aa6e;
compatfbb15c81cf8abc5abe5ecde1aedae0877c50b92ad73b4af92ae264040a2b9203.

Both modes first pass ordinary negative/positive controls and public pre-End
unchanged-geometry checks. Actual public relocated NE USER259 -> USER260
(returned HDWP) -> USER261 -> USER32 then fails each minimum independently:
x actual[0,17,8,23], literal expected[-32768,17,-32760,23];
y actual[19,0,27,6], literal expected[19,-32768,27,-32762].
This is actual current source, not a stale canonical module missing APIs.
The first fixture run caught an overbroad End DX-preservation assumption;
that fixture issue was corrected before the semantic RED and source edit.

Exactly TWO production call targets change from win16_coord to win16_short,
x/y in win16_DeferWindowPos. Current09e SHA256
bbdb6a3fd78659f537e9501a1cfe45698cbf86bbc0850ab99f0c38743f2bff65.
Reversing those two calls reconstructs the adopted SHA exactly, proving no
own change to count/cx/cy/flags/Z-order/backend/global helper/creation/lifetime.

## GREEN and regression coverage

New discovered unit test test/test-win16-defer-position-signed.js executes
215 public calls and 69 public RECT observations per mode. It includes an
uninterrupted real NE caller that directly pushes Begin's returned AX into
Defer, then uses the latest returned handle for End, with public geometry
queries inside the guest immediately before and after End. Minimum x and y
are literal -32768. Loader module/ordinal/selector relocations are checked.
Fixture SHA256 9b6e24e8f0b996edcce19322afa5c6038fd7a82039a558c5b32975ca0e273735.

Fixed8x6 popup/child windows, parent80x70; NOSIZE|NOREDRAW and ignored2x3
inputs; per-axis minimum/maximum, ordinary negatives/positives, meaningful
NOMOVE, independent batches, small queue growth and repeated queued target
ordering. Parent movement changes child screen coordinates but not owned
popup screen coordinates. Old RECT outputs remain unchanged. Output guards
cover odd offsets, selector offset0 and last full offset65528; CS-selector
decoys prove far outputs use DS. Pascal cleanup, full non-result registers,
selectors including FS/GS, consumed-frame lower perimeter and caller suffix
are checked. Successful End's existing DX clearing and SetWindowLong's
DX:AX result are treated explicitly.

Invalid/wrong-type/consumed HDWP calls cannot retire live HWND mappings;
invalid/deleted HWNDs abort batches. A deleted second queued child prevents
the first live sibling's commit. Narrow HWND and HDWP slot reuse is tested
as existing numeric alias behavior, not a new generation policy. Public
SetWindowLong installs a real far Pascal WNDPROC; no callbacks occur while
collecting, and CHANGING/CHANGED complete in entry order before End returns.
Callback probes use ordinary small positions; minimum positions through
custom far callbacks are not newly qualified by this two-conversion repair.
Public creation-default positive control remains [20,20,500,341].

Normal full-source RAM SHA256
dffeb4f46c00fed2d671f4f691bf6e4b315f2787c19685c14bc5f549f0d1b523;
compat95c715b0eb47b9d22d8dd4e3bb022c3b1b513b2ca358bced65f3246a833c8952.
No module was written. These include preserved foreign WIP, not a canonical
build claim. Optional --source --observe-queue adds one read-only test export
for retained native x/y/cx/cy/flags, supplementing public geometry. It makes
signedness observable before the continuation's WORD truncation; ordinary
RECT16 alone cannot distinguish unsigned delegation modulo65536. Observed
normal4c96210249b87b8fecce49e02592f3bc7d900d26aa4701e75f070b9d7953bf79;
compat9761d8d6f70f249431674fcaeace807b2c7855d62ea52c9563d600a7aeeac13a.

Seven fresh RAM faults are caught at their intended semantic assertions:
revert either conversion (public minimum RECT), unsigned delegation of either
axis (queued65529 vs -7 / 65527 vs -9), global helper change (public creation
default), ignored NOMOVE (public position), ignored NOSIZE (public extent).
Setup/ABI failures are not counted as mutation successes. The fault run used
the earlier fixture47e51b35; final additions preserve all those assertions.

All EIGHT adopted NE suites and mixed public Win32/Win16 message time pass
both exact full-source modes: Palette37, Debug17/sevenlogs, Rgn43, MsgTime42,
SetRect68, PtOffset138, DCPosition121/52queries, WindowPosition146/96queries.
Existing Win16 defer (real far/nested/busy callbacks), Z-order bridge,
current-position-ex, viewport-origin-ex with SaveDC/RestoreDC, public PE
current-position shared/linear, public PE window/client RECT shared/linear,
and all19 backend region/DC checks pass both modes. Neighbors run unchanged
assertions with only in-memory entrypoint Promise capture/prebuilt bytes or
compiler mode selection; no persistent module or source view is produced.

Manifest/fragments/logicalAND/handlerESP/silent-stub/noPython/scratch-dependency,
syntax and unit discovery pass; 3842 discovered tests. No automatic review
rejection. No raster/game/full-paint suite was run.

## Publication limit and recovery

Known disk floor is breached (~1.401GB reported in assignment). No capacity
poll, cleanup, full build/game, run allocation, reservations6531 or pending
owner proposal6848 execution. Required normal Node24 WINE_SKIP_COMBINED_WAT=1
locked tools/build.sh remains UNRUN. Focused runs used installed Node20.20.2
with its return_call flag. All19 paths therefore remain UNCOMMITTED WIP;
no pull/push or claim of publication. Publication requires safe headroom,
the required build and canonical focused checks, explicit all19-path commit,
strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-defer-position-signed-10500-20261220/result.json
is not allocated below the known floor; absence checked at closeout. Exact
owned Git binary diff plus new-file patches/hashes are retained in the session.
No binary diff exists because no compiled module was written. Recover source
from Git plus those patches; regenerate modules through the canonical compiler
with the same complete foreign-WIP input state if matching these hashes.
CROSSDOCTXN10496/nativeHelp10+, offline5/Rome5/CAPS11/nativecleanup2 and test
repairs remain unadopted. Originals/holds/donors/recovery/UT proofs preserved.
Pending WinVM/CHIPEDIT requests are not repeated. No workers/boxes/Python/Wine,
media copies/deployment/DESKTOP_APPS. Box ID/state/expiry/stop receipt: null.

Completion Telegram API accepted message6886; read status unknown. Inbox pending
list was empty. All focused subprocesses exited; no owned watcher, temporary
file, emulator lease or box remains at release.
