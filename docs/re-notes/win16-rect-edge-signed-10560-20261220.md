# Win16 signed RECT minimum edges

Task10560, 2026-12-20. Guest emulator API correctness only. Explicit ADOPT
ALL30 from OFFSET10552 FINAL09:55:21 preceded production edits. LegacyScroll
10544's two files, Help12, apps/WinSoko10556 and all other WIP are unadopted.
All29 inherited nonproduction files, including predecessor offset assertions,
nested LineDDA's 44-byte frame/review and distinct MDI/DDE slot, are unchanged.

## Primary contract and before/after proof

Microsoft [Windows3 SDK vol2, data types, POINT and RECT](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16 and each RECT/POINT field as int. Its RECT width limit
is32768; this test deliberately uses dimensions<=32767. The
[vol1 PtInRect contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#ptinrect)
includes left/top and excludes right/bottom. Creation defaults do not apply
to rectangle fields or these POINTs. No Wine/reference Windows run is used.

BEFORE own production edit, BOTH full current-source RAM modes passed the
ordinary public NE USER77 control. OffsetRect([-32768,-7,-32761,13],0,0)
then returned 0000f9ff07800d00 instead of literal original0080f9ff07800d00.
This is an ordered, representable7x20 RECT; no overflow or wrap inference.
Y minimum input[-7,-32768,13,-32748] similarly returned f9ff00000d001480
instead of f9ff00800d001480. Both far Pascal calls returned correctly.
Baseline modules: normal07df7eb562a36b498f44eeee1d7653da7c0f7cdff8632e89fd3902d2ccdddff3;
compatcec7c9b2af19bd433703be8e8f6df604133bbb84e9bf218f5517e233e66878b1.

The original minimum-point PtInRect BOOL controls passed BOTH modes: both
the edge and point mapped to the same creation sentinel. The getter-only
change then exposed an intermediate point regression: minimum left-edge
inclusion returned0 rather than1 in BOTH modes. Intermediate modules:
e13d32d7f25a7a2c259078e89e7a7675e5dffae206c059f30bf2d080f8b63333 and
826e7e69245554b2d9a1ac75ca2212e3638044abd58c705766ec4ef32d823af3.
The y analogue was separately proved with both point conversions reverted
in fresh RAM modules. This is a dependency introduced by the helper fix;
there is NO claim that a standalone point defect existed before it.

Production changes exactly THREE call targets: win16_rect_get and the two
win16_PtInRect point conversions use win16_short. Reversing only those three
recovers exact adopted09e SHA256
d38fafa9ceffacd8a2abdcf3e48581642514afcbb78525ada803d37bbeaa7d70.
Final09e SHA256 faa0ef7030e1333172248f18b7ed87ca47cf08b993d57f373972a1ed5d94636c.
Every rect_get caller was inspected: CopyRect, PtInRect, InflateRect,
OffsetRect, IsRectEmpty, EqualRect, UnionRect and IntersectRect. All consume
rectangle edges; none creates windows or interprets a default sentinel.
Global win16_coord/CreateWindow/default handling remains unchanged.
The predecessor10552 supplementary RAM helper pin described the old policy
at that stage; it is not the signed contract. No maintained predecessor
helper assertion exists to remove or weaken. Its primary offset test is
byte-identical and passes on the corrected shared getter.

## Regression and validation

New discovered unit test test/test-win16-rect-edge-signed.js uses actual
relocated NE public USER imports, independent literal eight-byte oracles,
ordinary control first, Offset0/composition, both minimum axes (including
transposed20x7), Inflate0, IsRectEmpty, EqualRect, PtInRect boundary inclusion
and right/bottom exclusion, and finite IntersectRect/UnionRect outputs.
Right/bottom MIN is covered by valid empty ordered rectangles: a nonempty
rectangle cannot have a right/bottom minimum with representable ordered edges.
Far RECTs cover offset0, odd1, last full span65528 and a separately allocated
selector. Byte canaries, independent RECT/selector decoys, full nonresult
registers, six selectors, Pascal arguments/ESP and caller return are checked.
Full upper-register checks retain emulator ABI policy, not historical Windows
upper-register parity. The void OffsetRect return gets no invented contract.
Public CW_USEDEFAULT creation/query remains[20,20,500,341].

Final RAM modules: normal9e35f763e4acfec67adef6bc18fe57371ee467e42e1e3de71fc9773c86d91701;
compatccf435cd7082560cfa6297f70c232d0e4d936afb7baba67a53d57a5aabb7e611.
ALL14 adopted NE suites and mixed Win32/Win16 message-time checks pass BOTH.
Some inherited JSON flags report orchestration argv rather than supplied
module mode; the explicit mode header and module hash identify the mode.
Each getter/x-point/y-point reversion and global sentinel-removal mutation
fails its intended public RECT/BOOL/default assertion in EACH mode (8).
Two additional both-point reversions prove intermediate y regression.
Ordinary controls pass first; setup failures receive no semantic credit.

Six ordinary shared RECT neighbors pass BOTH: Offset504, Inflate504,
SetRect/Empty128, PtInRect203, Intersect168, Union1152 queries. Read-only
legacy scroll fixture48/48 and current-position-ex pass BOTH. Actual supplied
current-module PE/NE/process/thread retirement/reuse passes BOTH; a first
lifecycle run read the existing build and receives NO candidate credit.
Explicit exported GDI70 run passes four cases at each actual TID1/16 BOTH;
no GDI330 claim. Pure JS loader18/18 and thread-exit22/22 pass with
NO_NATIVE_RESULT. Prior10552 SubtractRect timeout remains UNKNOWN/no retry.
No mandatory broad paint/full-game test is claimed.

Source manifest162/fragments/logicalAND/handlerESP/silent-stub checks,
noPython/scratchdeps/syntax, callback census497 with mutation/review-chain
and14 anchored producer controls, and tier manifest3852/new unit discovery
pass. Resource limits prevent a full canonical build/publication here.

## Evidence and publication limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity poll,
full build, game/media, run allocation, cleanup or reservation6531-6848 edits.
Required Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh is UNRUN.
Focused runtime checks use installed Node20.20.2 experimental return_call.
ALL32 owned/adopted files stay UNCOMMITTED WIP. Commit/pull/push UNRUN;
safe headroom, required build and focused checks must precede explicit-path
commit and strictSSH pull --no-rebase --no-edit origin main then push.
Conditional scratch/runs/win16-rect-edge-signed-10560-20261220/result.json is
not allocated or fabricated. Exact owned Git binary diff/new-file patches,
hashes and predecessor recovery chain are retained in the session.
No persistent module write or binary diff exists. Originals/holds/donors/
recovery/UT proofs and pending Windows/CHIPEDIT requests are preserved.
No Python/Wine/workers/boxes/CPU levers/deployment/DESKTOP_APPS. Box ID/state/
expiry/stop receipt:null. No automatic review rejection occurred.

Final strengthened regression passes BOTH:48 public calls/15 offsets per mode.
Both actual far/nested/busy Win16 deferred-position and Win32 atomic HDWP
fixtures pass in BOTH current-source instrumented modes, assertions unchanged.
All focused processes exited and locks/emulator leases released. No own
watcher/endpoints/temporary files remain; no box was created. Initial Telegram
inbox was empty. Conditional run/result were verified absent, not fabricated.
Telegram completion sendMessage API accepted message6904; owner read status
UNKNOWN. Release ALL32/STOP is recorded on the append-only board within25min.
Recovery detail: the compact final session delta retains current09e Git
binary diff, BOTH10560 new-file patches and all32 hashes; unchanged29
inherited files use the10552/10532/10520/10516/10504 session chain. An earlier
redundant all32 patch print was truncated and receives no recovery credit.
