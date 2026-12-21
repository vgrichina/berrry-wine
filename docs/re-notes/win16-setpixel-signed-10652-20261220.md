# Win16 GDI31 SetPixel signed coordinates

Task10652, 2026-12-20. Guest Windows GDI emulator rendering compatibility
only. Explicit ADOPT ALL46 released MAPPOINT10644 FINAL11:46:47 preceded
the production edit. Read CLAUDE, relevant concepts/messages/memory/build/
workflow guidance, timeout memory, adopted DrawIcon/DC-point/DC-set-pair/
map-points notes, actual nested LineDDA continuation and its ownership review.
All45 inherited non-source files match their complete pre-edit SHA256 values.
The eleven-field44-byte DDA continuation and review are unchanged. Apps41,
COLDREC resource work and all foreign WIP are unadopted.

## Primary contract

Microsoft's [Windows3 SDK SetPixel](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setpixel)
defines logical int X/Y, painting within the DC clipping region, an actual
RGB-color DWORD result, and -1 for a point outside that region.
[SDK3 data types and COLORREF](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
define int as signed16 and explicit RGB as 0x00bbggrr.
[SetViewportOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setviewportorg)
defines the window/viewport translation. MM_TEXT maps one unit to one pixel.
These coordinates have no creation-default sentinel. No Wine, native VM,
game binary, overflow/wrap policy or palette approximation oracle is used.

## Public failures earned before production edit

New discovered unit test `test/test-win16-setpixel-signed.js` authors an NE
with genuine GDI31 ordinal relocation and FAR Pascal calls. Public
CreateCompatibleDC/CreateDIBSection/SelectObject supply a16x16 top-down32bpp
DIB. Its actual returned far bits pointer supplies the pixel observation.
GetMapMode/GetWindowOrg/GetViewportOrg/GetDCOrg/GetClipBox establish mapping
and clipping. There is no argument-capture proxy, extra export or fake host
drawing oracle.

Before either production target changed, separate fresh X-MIN and Y-MIN
probes failed in BOTH full-source compiler modes, after ordinary positive,
negative and zero SetPixel literal-pixel/COLORREF controls passed. Each probe
had reached56public calls and768successful pixel checks. Both actual target
pixels stayed background0x73512f instead of0x224466; both returns were
DX:AX ffff:ffff instead of0066:4422.

For X, logical[-32768,2], window[-1,0] and viewport[32767,0] produce
device[0,2]. The representable logical clip is[-32768,0,-32752,16]. Y uses
the transposed geometry. Inputs, logical-minus-window differences, resulting
device coordinates and clip bounds fit signed16. No huge surface or line
is authored. The creation helper instead widens0x8000 to LONG0x80000000.

Baseline module SHA256 normal
`96d6514c3f9bd1e864dc9366f879b3b91ea5dd19427c4010abff6fea559341de`;
compat `867306251ccdbd9af4457cee84149bd0baa353945f0d8deb2b9b1ed4c4f14556`.

## Two-target fix and actual validation

Only the two x/y call targets in `$win16_SetPixel` change win16_coord to
win16_short. Reversing both restores the exact adopted09e SHA256
`154747cc5eb209f48d83596bd0ca2690990799ec0589ba9e400dbd778244afbd`.
Final09e SHA256
`9039f198fe9ab7f48338c3f534e7e5df9ac1cfa9d20338c0d167ce3dd0b74cd9`.
Global helpers, backend, return policy, palettes and lifetimes are unchanged.
Callback census497 passes without an additional producer review.

Final new regression passes BOTH modes:313public calls,192mapping/clip
queries,21pixel cases and5376pixel checks each. Cases cover positive,
negative, zero, separate/both MIN, valid signed MAX clipped by the bounded
identity surface, other surface boundaries, translated MIN, explicit clip
inclusion/exclusion and nested SaveDC/RestoreDC. MAX painting is not claimed:
that would require an unrepresentable signed16 logical surface clip edge in
this translation fixture. All authored expectations and mapping arithmetic
are representable; no error behavior beyond the documented, observed clipped
points is generalized.

Literal COLORREFs include unequal RGB channels, black and white. Every
unaffected neighboring pixel preserves its complete32-bit original value;
the painted pixel checks its24color bits. Each restored DC is queried for
mode, both origins and clip, then paints under the restored state.
Full nonresult registers, zero upper EAX/packed DX, all six selectors with
nonzero FS/GS canaries, Pascal ESP, exact FAR return CS:IP, argument words
and stack guards pass. Public DIB input/output perimeters and RECT outputs
at odd offset, selector:0 and last complete offset65528 are guarded.

Final module SHA256 normal
`b14e87dec9da345243ed2b62919d5910e928e2b72885d45f77ca447a7d4ab673`;
compat `88c28704e08a2be9dc79c8c3f1bd38872660f8457dc85c331bf83f5e0fedfc9e`.
Final authored fixture SHA256
`015703b6451ddac104f0912ed85cb442fa2de4228d85802cdc1250593bd3d465`.
Individual X/Y RAM semantic reverts fail only their intended minimum axis
after controls in BOTH modes; combined reverts reproduce both exact baseline
module hashes and both intended failures. Final-version repeats retain all
assertions and run in fresh instances.

ALL22 inherited NE suites plus the mixed Win32/Win16 message-time check pass
BOTH final modules through explicitly awaited run functions. Focused older
NE position/viewport, PE shared position, PE DC-origin drawing168pixels,
SetPixel/SetPixelV complex-clip transition16pixel calls/four literal images,
GDI line20checks and callback lifecycle PE/NE/process/thread retirement/reuse
pass BOTH. Each older neighbor receives exactly one SHA256-checked current
RAM module through its read/compile seam and actual main is awaited.
No require-only or whole shared/thread/fault-matrix credit is claimed.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps,
callback census497, census mutation/review-chain refusal controls and
reconciliation14negative controls pass. Actual unit-tier discovery passes
(3868total files at the check). InflateMIN unsupported inversion, prior
Subtract timeout, icon lifetime, scale previous-SIZE return and pending VM
oracles stay parked without retry. No automatic review rejection occurred.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/installer/media write, run allocation, cleanup, source view,
persistent module, reservation change, Python, Wine, worker, box, CPU lever,
deployment or DESKTOP_APPS. Node24.18.1 ran the focused work. Required Node24
locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication remain UNRUN;
no commit/pull/push. ALL48 paths remain uncommitted WIP. Safe headroom and
that required full build plus focused checks must precede an explicit-path
commit and strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-setpixel-signed-10652-20261220/result.json is
not allocated or fabricated. Git base is
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Session recovery retains the
HEAD-relative09e binary diff, both new-file patches and all48file hashes;
inherited45recovery remains in10644 and its predecessor chain. No module
was written, so there is no binary artifact diff. Preserve originals, holds,
donors, recovery evidence and UT proofs. Box ID/state/expiry/stop receipt:null.
Telegram delivery and final ownership release are recorded on the board.
