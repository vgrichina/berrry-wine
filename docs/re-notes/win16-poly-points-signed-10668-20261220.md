# Win16 Polygon / Polyline signed input POINT widening

Task10668, 2026-12-20. Guest Windows GDI emulator rendering compatibility
only. Explicit ADOPT ALL50 released FLOODFILL10660 FINAL12:03:50 preceded
editing09e. Read CLAUDE, relevant concepts/messages/memory/build/workflow
and capture guidance, timeout memory, adopted mapping/DC-point/DC-set-pair/
map-points/FloodFill notes, and actual nested LineDDA callback source and
ownership review. Its eleven-field44-byte continuation is preserved.
Inherited49 other files are preserved; foreign apps/registry WIP is unadopted.

## Primary contracts

Microsoft Windows3 SDK [Polygon](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#polygon)
closes the shape and fills according to the DC polygon fill mode.
[Polyline](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#polyline)
connects successive vertices as MoveTo/LineTo would. Both leave current
position unchanged and document nonzero success, zero failure.
[POINT and data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
define two signed16 int fields. SDK3 sections2.9/2.10 specify logical units,
selected pen outlines, selected brush interiors and excluded line endpoints.
[SetPolyFillMode](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setpolyfillmode)
defines ALTERNATE/WINDING and returns the previous mode. A simple rectangle
has the same interior in both modes. These POINT fields have no creation
sentinel. No Wine or Windows VM oracle is used.

## Public baseline evidence, before production edit

New discovered unit test test/test-win16-poly-points-signed.js authors an
NE with real GDI36/37 ordinal relocations and FAR Pascal calls. Public
CreateCompatibleDC/CreateDIBSection/SelectObject supply a16x16 top-down32bpp
DIB and its actual far bits pointer. CreatePen/CreateSolidBrush/SelectObject
establish literal pen RGB553311 and brush RGB224466. Public mapping, DC origin,
clip and current-position queries establish state. No private argument-capture
proxy, extra export or fake host pixel oracle is involved.

BOTH full-source compiler modes separately fail each API and each MIN axis,
after six ordinary positive/negative/zero draws and1536literal pixel checks
pass in each fresh probe. Polygon X/Y and Polyline X return BOOL0 instead of
success; Polyline Y returns1 but its expected pixels remain background.
Actual first pixel at device2,2 is a573512f instead of pen553311 in all four
probes. Polygon fill/interior pixels also remain unchanged. Baseline modules:
normal67b7ad2689c5786d0aec03692b747c3293f60499c4c5fa93fe865cbe37da74f9;
compat6e4023e73130421d6bd21f783e756e72252f3232d1400bccf024e33b6d7e63ad.

The line is only five units long; the enclosed rectangle is five units per
side. Window origin-3 and viewport32767 map logical MIN to device2 on the
chosen axis. Explicit device clip[2,2,12,12] yields queried logical bounds
[-32768,2,-32758,12], or the axis transpose. Input vertices, differences,
outputs and clip bounds fit signed16. The creation helper instead introduces
LONG_MIN and breaks these otherwise small geometries. No huge new line or
array is authored. The first fixture attempt had a pen COLORREF byte-order
expectation error at its ordinary control; it received no defect evidence.
The literal RGB was corrected and all eight valid fresh baseline probes ran
before production changed.

## Two-target repair and checks

Only the X and Y input-word widening call targets in shared win16_poly change
win16_coord to win16_short. Reversing them restores exact adopted09e SHA256
7ae7ed0db242ef2a5dffe6e3bf872b76368956b9fd0d4a187219bd1119a307aa.
Candidate09e SHA256
804fb795ab6e390e885cc27bde1a84e628032fc5a7ec965056f78bb203668660.
nCount/512cap/scratch/global helper/backend/fill algorithm/return/clipping/
lifetime policies are unchanged. All44 source09e producer records compare
identically against adoption, including actual nested LineDDA; no new producer
review is needed.

Both final modes pass973public calls,489counted mapping/clip queries,
44draws and11264pixel checks each. Final modules:
normaleb0d2518c8e9f2e68216d6586ba1606bbf5ee54986ad70b17fe5aac7ca012184;
compatc6f9545ae565e9633581171f219a53effe4f536379bd7c359689cda939059075.
Fixture SHA256
ca9558b1c1682a49bc153d3588f2fb43b019d3747074b5fb45617060d85adb84.

Actual checks cover positive/negative/zero, separate and both MIN, fully clipped
MIN/MAX and translated valid MAX. For valid MAX a nested device clip[2,2,7,7]
keeps queried logical clip[32762,32762,32767,32767] representable. POINT arrays
at offset0, odd0x681 and ending exactly65536 include the last full POINT at
65532; safely sized3-point line and5-point explicitly closed polygon arrays
also pass at those boundaries. Every input byte and available eight-byte
perimeter remains unchanged. Every16x16pixel is checked: brush interior,
pen border, endpoint exclusion, neighbors and full32-bit untouched backgrounds.
Public queries prove MM_TEXT, unit extents, window/viewport/DC origins and clip.
MoveTo establishes[13,-9]; queried current position remains unchanged after
each draw. Nested explicit clipping and SaveDC/RestoreDC preserve origins,
clip and prior fill mode across both ALTERNATE and WINDING draws.

Full preserved nonresult registers, zero upper EAX, full preserved EDX on BOOL,
six selectors including nonzero FS/GS canaries, Pascal ESP, exact FAR CS:IP,
unchanged argument words and lower/upper stack guards pass. BOOL1 is the
existing observed canonical success; SDK requires only nonzero. No new invalid
count/DC/error/last-error or native overflow policy is claimed.

ALL24 inherited NE suites pass BOTH candidate modules through explicitly
awaited run functions. Existing public PE Polyline shared/linear arrays and
paths (54queries), PolyPolygon fill-rule (96pixels), PolyPolyline current
position (48pixels), selected-brush lifetime (40pixels), DC-origin (168pixels),
GDI line (20checks) and callback PE/NE/process/thread retirement/reuse pass
BOTH. Older main bodies are actually awaited with exactly one hash-checked
RAM module through the original read/compile seam. Existing public NE
current-position/viewport/FloodFill tests also pass BOTH with actual async
bodies awaited and the same exact-module supply proof. No require-only credit
or new whole shared/thread/fault qualification is claimed.

Individual X/Y semantic reverts and combined reverts reproduce16intended
API/axis failures after ordinary controls across BOTH modes. Combined reverts
reconstruct both exact baseline module hashes and raw09e SHA256.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps,
callback census497/mutation/review-chain refusal/reconciliation14controls,
syntax/scoped whitespace and actual unit-tier discovery pass (3872files at
check). Census now passes with the concurrently supplied apps review; the
10660 concurrent-apps-SHA failure and inherited legacy census/size failures
remain historical reported failures, unmodified and not weakened or retried.
An ordinary nonexistent gate filename was corrected to check-wat-logical-and.
No automatic review rejection occurred. InflateMIN unsupported inversion,
Subtract timeout, icon lifetime, scale previous-SIZE return and pending VM
oracles remain parked without retry.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/installer/media write, run allocation, cleanup, source view,
persistent module, reservation change, Python, Wine, worker, box, CPU lever,
deployment or DESKTOP_APPS. Node24.18.1 ran the focused work. Required Node24
locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication remain UNRUN;
no commit/pull/push. ALL52paths remain uncommitted WIP. Safe headroom and the
required full build plus focused checks must precede explicit-path commit
and strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-poly-points-signed-10668-20261220/result.json
is not allocated or fabricated. Git base is
aec78a900e4a098c8d1aff74d17742e124d7c2e9. Session recovery retains exact
HEAD-relative09e binary diff, both new-file patches and all52hashes;
inherited49 recovery remains in10660 and its predecessor chains. No module
was written; binary artifact diff is null. Originals, holds, donors, recovery
and UTproofs are preserved. Box ID/state/expiry/stop receipt:null.
Final Telegram completion and ownership release are recorded on the board.
