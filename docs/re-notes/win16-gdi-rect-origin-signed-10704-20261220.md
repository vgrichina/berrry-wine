# Win16 rectangle bridge signed left/top

Task10704, 2026-12-20. Guest Windows GDI emulator rendering/clipping
compatibility only. Explicit ADOPT ALL56 released MULDIV10692 FINAL12:43:21
preceded editing09e. All55 inherited non-source files remain byte-identical.
SHADOWFIX10700's legacy test/note, apps53 and concurrent registry work remain
unadopted. Read CLAUDE, API/memory/build/workflow/message guidance, adopted
mapping/drawing notes, and actual nested LineDDA source plus its ownership
review. The eleven-field44-byte receiving-task-stack continuation is intact;
all44 callback-producer records in09e are identical. No new review is needed.

## Primary contracts and independent before-edit evidence

Microsoft's Windows3 SDK volume1 documents logical int left/top/right/bottom
for [ExcludeClipRect](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#excludecliprect),
[IntersectClipRect](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#intersectcliprect),
[Ellipse](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#ellipse), and
[Rectangle](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#rectangle).
The first two return region complexity; drawing uses selected pen/brush and
preserves current position. Width/height must not exceed32767. SDK volume2
[data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. GetClipBox, mapping queries, SaveDC/RestoreDC and
PtVisible provide public observations. No Wine or Windows VM oracle is used.

Before editing production, BOTH current full-source RAM modes separately
reproduced leftMIN and topMIN drawing failures after twelve successful
positive/negative/zero ordinary draws/clipping operations across all four
consumers. Real imported NE FAR Pascal calls create/select a16x16 actual DIB,
pen, brush and DC. No argument proxy, private geometry oracle, extra export
or binary patch is involved.

- Ellipse: actual center(5,5) stayed background0xa573512f instead of brush
  RGB0x224466 for EACH minimum axis.
- Rectangle: left-border(2,3) or top-border(3,2) was brush0x224466 instead of
  selected pen RGB0x553311 for the corresponding axis.
- ExcludeClipRect and IntersectClipRect: bounded independent minimum probes
  PASS both axes/modes. No public clipping baseline failure is claimed.

X-MIN uses MM_TEXT, window(-3,0), viewport(32767,0), logical rectangle
[-32768,2,-32760,10], mapping to device[2,2,10,10]. Logical queried clip is
[-32768,2,-32758,12]. For bounded Y-MIN, MM_ANISOTROPIC window extents(1,4096),
viewport extents(1,1), origins(0,0)/(0,10), map logical
[2,-32768,10,-8192] to device[2,2,10,8], with queried clip
[2,-32768,12,-4096]. Input, intermediate and output coordinate edges and
queried clip edges fit signed16; rectangle height24576 is valid. Products
use numerator1. Literal DIB expectations exclude ambiguous ellipse edges.

Two early fixture errors were corrected before valid proof: follow-up clip
painting initially reused MIN and therefore contaminated its oracle; a
clipped enclosing rectangle was initially expected to acquire a new border
at the clip edge. Neither is counted as a clipping defect. The initial
unscaled investigation was stopped143; its fresh unscaled successor exceeded
its100-second watchdog and exited124. Those process scopes are closed, with
no stale endpoints. A fresh scaled investigation completed both modes and
established the failures above before the production edit. No backend fix,
huge authored shape assumption or timeout success is claimed.

Baseline module SHA256 normal
`ec5f7fbcb23c9eefbe44bda4f2735e35d4e0e9e85d77520245cb4fde7e8b9263`;
compat `0598684a97398b2608455ed12a0497a710026a3454431c826556d78c15e3d5ce`.
Adopted09e SHA256
`72bd20b420cc57c12c59b786470b7d115cf55d1fd0b0ffe18dea43b070e92ed1`.

## Exact change and validation

Only TWO call targets, x1/y1 in win16_gdi_rect_bridge, change win16_coord to
win16_short. The former interprets word0x8000 as a creation-default LONG;
these GDI int coordinates require ordinary sign extension. Right/bottom MIN,
global helper, backend/raster, return/error/ABI and lifetime policy are
unchanged. Reversing precisely these targets reconstructs adopted09e bytes.
Final09e SHA256
`977d440ad29a1605b8ed95aecfaa8008c6993a97363d9712446108b41bc337c3`.

New discovered unit test test/test-win16-gdi-rect-origin-signed.js passes
BOTH modes:1243 public calls,738 counted state/region queries,42 drawing/clip
scenarios and10144 actual-DIB pixel checks per mode. It covers ordinary,
negative, zero, independent and simultaneous minima, valid MAX right/bottom,
public MAX region membership, selected pen/brush, explicit/narrow clipping,
nested DC saves/restoration, unchanged current position and queried restored
mode/origins/extents/clip. RECT output guards cover offset0, odd0x591 and the
last full RECT at65528. DIB input/output guards, full nonresult registers,
six selectors/nonzero FS/GS, exact FAR CS:IP, Pascal ESP/argument words and
stack guards pass. Full upper-register preservation/zeroing assertions are
existing emulator policy, not a native Win16 ABI guarantee.

Final module SHA256 normal
`aeeb6123f7d8487863965defc00e1694747f949fc1c5a9b8296bee76c485c65c`;
compat `ac36fb36f405f01ddfb69b841737f7d06dd08ef827d003e0f18aacccafa7f109`.
Final fixture SHA256
`36cd0f23f24bb22a261b2921250c4466ecffe30487764a67c4e4f86b5fb59142`.

Individual and combined RAM semantic reverts reproduce16 intended drawing
failures after ordinary controls, with8 opposite-axis controls passing. The
combined reversions reproduce BOTH exact baseline module hashes. An initial
final-probe driver also ran newly added narrow-X scenarios during a Y-only
probe; that ordinary harness failure received no opposite-axis credit. The
extra scenarios now respect probe isolation; the full1243-call suite and all
16 failures/8 controls pass on the final fixture in BOTH modes.

All27 inherited NE suites, plus mixed message-time execution, pass BOTH
candidate modules with actual awaited run functions. Nine neighbors pass
BOTH with exactly one SHA-checked RAM module each and actual main/IIFE
completion awaited: public PE null-brush Rectangle, null-pen Ellipse,
complex clip bounds/400pixels, mapped ExcludeClipRect/112pixels,
DC-origin/168pixels, GDI line20checks, callback PE/NE/process/thread-slot
retirement/reuse, original NE current position and viewport. No require-only
credit or general callback/shared/thread/fault qualification is claimed.

Manifest162/fragments/logicalAND/handlerESP/stubs/noPython/scratch-dependency,
callback census497/mutations/review-chain refusal/reconciliation14controls,
syntax/scoped whitespace and actual unit-tier discovery3878 pass. Historical
foreign apps/legacy size/census failures are not repaired or weakened here.
The concurrent repaired legacy shadow test/note remains unadopted.
Node24.22.1 ran the focused tests. No automatic review rejection occurred.

## Publication and recovery limit

Known below1.5GB floor: RAM focused/tiny text only. No capacity polling,
full build, game/media write, run allocation, cleanup, source view, persistent
module, reservation change, Python, Wine, worker, box, CPU lever, deployment
or DESKTOP_APPS. Required Node24 locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh
and publication remain UNRUN. No commit/pull/push; ALL58 remain uncommitted
WIP. Safe headroom and required full build/focused gates must precede an
explicit-own-path commit and immediate strict-SSH pull/push.

Conditional scratch/runs/win16-gdi-rect-origin-signed-10704-20261220/result.json
is not allocated or fabricated. Git base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`; session recovery contains exact
HEAD-relative09e binary diff, both new-file patches, all58 path hashes and
current163-file raw compiler-input manifest. Its JSON SHA256 is
`7baf0f7c1b332b9972b5ef18cdb702bdf9752afea195dab3e8f4182ca4701abc`.
Inherited recovery10692 and predecessor chains remain intact. Non09e raw
source-context diff is111357bytes, SHA256
`525ba738c542ea0362fcf75441fe59063d48b45d57f0782d4681c7d39e501361`,
matching its retained10680 recovery capsule; this does not adopt foreign WIP.
No module was
written; binary artifact diff:null. Originals, holds, donors, recovery maps
and UT proofs remain intact. InflateMIN/Subtract timeout/icon lifetime/
scale-return/MulDiv-error/VM issues remain parked without retry.
Box ID/state/expiry/stop receipt:null. Final Telegram receipt, semantic-revert
completion and ownership release are recorded on the board. Release all/stop.
