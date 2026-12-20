# Win16 CreatePolygonRgn signed POINT widening

Task10680, 2026-12-20: Windows GDI emulator compatibility for guest programs.
Explicitly adopted ALL52 paths released by POLYPOINT10668 FINAL12:15:04
before editing09e. Inherited51 other files remain byte-identical. Foreign
apps/registry and session-recovery WIP stays unadopted. Read CLAUDE, relevant
API/memory/build/workflow/capture docs, adopted Polygon/Polyline and region
notes, actual nested LineDDA enter/step/resume source and its ownership review.
Its eleven-field44-byte invocation-owned guest-stack continuation is preserved.

## Contract and public failure

Primary Microsoft Windows3 SDK [CreatePolygonRgn](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#createpolygonrgn)
takes a POINT array, count and ALTERNATE/WINDING mode, returning a region handle
or NULL. [POINT and int](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
define two signed16 integer coordinates. [GetRgnBox](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getrgnbox)
reports bounds and complexity; [PtInRegion](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#ptinregion)
reports membership. Simple axis-aligned rectangles have identical interiors in
both fill modes. These coordinate fields have no window-creation sentinel.
No Wine or Windows VM oracle is used.

Before production changed, both full-source RAM modes separately reproduced
X-MIN and Y-MIN failures in BOTH fill modes. Each fresh probe first passed
three independent CreateRectRgn controls and six ordinary positive/negative/zero
polygons:87public calls,15bounds queries,48membership checks. Actual imported
GDI63 FAR Pascal calls then returned NULL for these literal five-by-five shapes:

- X: bounds[-32768,2,-32763,7], interior[-32767,3].
- Y: bounds[2,-32768,7,-32763], interior[3,-32767].

GetRgnBox returned0 with its sentinel output untouched; PtInRegion returned
false for each expected interior. All input vertices, dimensions, queries and
expected results fit signed16. No huge or overflowing geometry is authored.
Baseline module SHA256:
normal eb0d2518c8e9f2e68216d6586ba1606bbf5ee54986ad70b17fe5aac7ca012184;
compat c6f9545ae565e9633581171f219a53effe4f536379bd7c359689cda939059075.

## Repair and regression

Only TWO coordinate widening targets in win16_CreatePolygonRgn change from
win16_coord to win16_short. nCount,512cap,scratch,global helper,backend,
fill-mode,handle and lifetime policies remain unchanged. Exact reversal restores
adopted09e SHA256
804fb795ab6e390e885cc27bde1a84e628032fc5a7ec965056f78bb203668660.
Candidate09e SHA256
1545280564279a2cbcc8319ecbb099b4d7677531fb485cb3b7fcbfa35488ff3a.
All44 source09e producer records remain identical, including nestedLineDDA;
no new callback producer review is required.

New discovered unit test test/test-win16-polygon-region-signed.js authors a
public NE image with actual ordinal relocations and FAR calls. It adds no
exports and uses no private geometry state, argument proxy or host geometry
oracle. Each current full-source RAM mode passes485public calls,93bounds
queries,254membership checks and40shapes. Coverage includes ordinary positive,
negative,zero,mixed-sign,separate/both MIN and MAX,concave L, both fill modes,
reversed/explicitly closed arrays, input immutability and valid perimeters.
POINT arrays at0,odd0x681,last complete4/5-point arrays ending65536 and fixed
GlobalAlloc64-byte arrays at0,1,48 pass. RECT outputs at0,odd0x503 and65528
pass. Full nonresult registers, six selectors with nonzero FS/GS, exact FAR
return CS:IP, Pascal ESP, argument words and immediate stack guards pass.
Public DeleteObject, stale bounds/membership, double delete and live-region
preservation controls pass. Numeric invalid-handle behavior remains the existing
emulator policy; no undocumented Windows invalid-pointer behavior is inferred.
Adjacent guest bytes before/after each complete array also remain unchanged,
including outside the descriptor at an exact zero/end boundary; only valid
descriptor bytes are written by the fixture.

Final modules:
normal ded9e40c8265d98effcb0152b8727b79b417263f2252531666fdfb763b5c491f;
compat 341503eae7c8a238fd25e125aef0b2952ca115ec4c9eb72f5d75f2dd10f93413.
Fixture bb826f70e3de9797e915641f08f5833a96bcecf26579548f455a9623e1c546a0.
Individual X/Y and combined semantic reverts reproduce16 intended failures
after ordinary controls across both modes/fill modes. Combined reversions
reconstruct BOTH exact baseline module hashes and the adopted raw source hash.
All25 adopted NE suites and mixed GetMessageTime consumer pass BOTH candidate
modules through actually awaited run functions,50suite executions.
Final current-source recompilation reproduces both candidate module hashes.
The163-file raw compiler-input manifest SHA256 is
487c11fef7e322da17cd7949a429469cc64f48fe6290993af489186d341b6848.
The compiler-decoded text manifest is separately
5615537b8b7198aff257b629ee168363e1024f0a6a3e7e248050cd9391d9e1e3;
these are distinct representations, not interchangeable source identities.
Final test SHA256
c951fb6eac92df83bacca81922a5a57622e5153cd3861b6ba6000efb4fd63eaf.

Focused neighbors pass BOTH exact modules,20 genuinely awaited executions:
region backend19; public PE GetClipBox/GetRgnBox116queries/919calls;
complex clipping400pixels; DC-origin168pixels; PolyPolygon96pixels;
Polyline54queries/3222calls; GDI line20checks; callback PE/NE/process/thread
retirement/reuse; original public NE current-position and viewport tests.
Each older main body is actually awaited through its original file/compile
input seam, with exactly ONE SHA-checked RAM module supply and unchanged source
hash. No require-only credit, allocation-fault or whole thread-matrix claim.
Verbose stdout truncation was resolved with a compact RAM completion audit;
all20 actual completions and module supplies are recorded in the session.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps,
callback census497/mutation/review-chain refusal/reconciliation14controls,
Node24.18.1 syntax/scoped whitespace and actual unit discovery pass (3874files
at final check). All51 inherited non09e hashes match adoption. The previous
10660 concurrent-apps-SHA census failure and inherited legacy census/size
failures remain historical unresolved reports; no foreign review or gate was
changed. Current census passes with concurrent apps WIP still unadopted.
One ordinary Telegram CLI path typo was corrected before sending; no automatic
review rejection occurred.

## Publication limit and recovery

Known below1.5GB floor: RAM focused checks and tiny text only. No capacity
poll,full build,game/media write,run allocation,cleanup,source view,persistent
module,reservation change,Python,Wine,worker,box,CPU lever,deploy or DESKTOP_APPS.
Required Node24 locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication
remain UNRUN. No commit/pull/push; ALL54 paths remain uncommitted WIP. Safe
headroom plus that build and focused checks must precede explicit owned-path
commit and immediate strict-SSH pull --no-rebase --no-edit origin main / push.
Base aec78a900e4a098c8d1aff74d17742e124d7c2e9. Conditional
scratch/runs/win16-polygon-region-signed-10680-20261220/result.json is not
allocated or fabricated. Session recovery retains HEAD-relative09e binary diff,
both new-file patches and all54hashes; inherited recovery chain is preserved.
The full source-closure Git diff is retained as read-only module recovery
context, including foreign source WIP; this does not adopt those files.
No module was written, so binary artifact diff is null. Originals,holds,donors,
recovery maps,UTproofs and parked InflateMIN/Subtract timeout/icon lifetime/
scale-return/VM issues are untouched. Box ID/state/expiry/stop receipt:null.
