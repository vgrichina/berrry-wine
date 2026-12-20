# Win16 MoveTo / LineTo / GetPixel signed coordinates

Task10624, 2026-12-20. Emulator guest rendering compatibility only. Explicit
ADOPT ALL40 released DRAWICON10616 FINAL11:08:47 preceded production edits.
Read CLAUDE, concepts/messages/memory/build/workflow guidance, adopted DC
position/POINT mapping/DrawIcon notes and actual nested LineDDA callback
ownership review. The eleven-field44-byte DDA continuation and its review are
preserved. All39 inherited nonproduction files are byte-identical. Rival10620
apps and every other foreign WIP remain unadopted.

Microsoft's [Windows3 SDK MoveTo](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#moveto)
defines logical int X/Y and the previous point packed low-X/high-Y.
[LineTo](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#lineto)
uses logical int endpoints, excludes the endpoint, updates the current
position on success and returns BOOL.
[GetPixel](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getpixel)
uses logical int coordinates, returns RGB or -1 outside the clip.
[SDK3 volume2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
explicitly defines int and short as signed16. SDK SetWindowOrg/SetViewportOrg
and MM_TEXT establish translation at one pixel per logical unit. These
contracts contain no CW_USEDEFAULT sentinel for these three GDI coordinates.
No native Windows run, Wine oracle or overflow/wrapping policy is claimed.

## Actual before-edit public failures

New discovered unit test `test/test-win16-dc-point-signed.js` authors an NE
with genuine GDI ordinal relocations and FAR Pascal calls. Public
CreateCompatibleDC/CreateDIBSection/SelectObject supply a16x16 top-down32bpp
DIB. All pixels are read from its actual public returned bits pointer.
GetPixel's distinctive pixel is seeded in that actual DIB, not provided by a
replacement host drawing import. No argument-capture proxy, extra Wasm
exports, game binary or guest code patch is used.

BEFORE the two production edits, independent fresh X-first and Y-first runs
in BOTH compiler modes passed ordinary positive/negative/zero MoveTo state,
short LineTo actual pixels and ordinary/mapped-negative GetPixel controls.
Each public API then failed separately at the intended minimum coordinate:

| API | X minimum | Y minimum |
| --- | --- | --- |
| MoveTo, queried by GetCurrentPositionEx | [0,17], wanted[-32768,17] | [19,0], wanted[19,-32768] |
| LineTo, short reverse line | BOOL0, wanted1 | BOOL0, wanted1 |
| GetPixel, mapped in-bounds DIB pixel | DX:AX ffff:ffff, wanted0066:4422 | same |

For minimum X, queried window origin(-1,0) and viewport(32767,0) map
logical[-32768,2] to device[0,2]. For Y, the axes are exchanged. GetMapMode,
GetWindowOrg, GetViewportOrg, GetDCOrg and GetClipBox establish the actual
mapping/clip. Logical clip bounds[-32768,0,-32752,16] (or transposed) are
representable. LineTo starts four logical units from the minimum endpoint;
its intended four pixels are devices4,3,2,1, excluding0. Inputs, intermediate
logical-minus-window values and resulting device geometry fit signed16.
There is no huge authored line/surface or undefined native overflow. The
buggy conversion instead supplies zero; the existing renderer rejects the
resulting unsupported line. That RED is a public BOOL failure, not a claimed
minimum-line pixel RED. The corrected line is checked pixel by pixel.

Baseline module SHA256 normal
`9e148fd19134da6e4726589a4c768c4e423569b37eb57d8c6a0be0bdf2a47fa0`;
compat `0064a303d96332432973373a6f9438b20289515d20f494eb82508fb038c5557b`.
An initial driver expected the LineTo failure to occur at a state query;
the actual earlier BOOL0 was recorded and the driver's diagnostic matcher
corrected. No underlying assertion was weakened or production edit made
before all six API/axis failures in both modes were established.

## Narrow change and validation

ONLY TWO call targets in `$win16_dc_point` change from win16_coord to
win16_short. Reversing precisely those reconstructs adopted09e SHA256
`0e1b70a9a3aa57fb7fcfa844f0406426264e0cdab0cf6a949eba478cc05614cf`.
Final09e SHA256
`08c0b54b9abde8f906c7f00cbc4ce65fa620882f4532acd836999bb090bb5b5a`.
The global creation helper, backend, clipping, lifetime and return policies
are unchanged. Census497 requires no additional producer review.

Both full current-source RAM modules pass the final new regression:
289 public calls,37 position queries,11 short lines,2816 pixel checks per mode,
including
positive/negative/zero/MIN/MAX state, previous packed DX:AX containing a
minimum coordinate, short mapped minimum and maximum endpoint lines,
endpoint exclusion, explicit clipping and minimum clipped lines, real
GetPixel colors and clipped errors, SaveDC/RestoreDC and mapping restoration.
Maximum pixel coordinates are checked as valid out-of-surface queries; no
unrepresentable logical clip-box result or wrapped MAX drawing is asserted.
All nonresult full registers, zero upper EAX and packed-result DX, six selectors, nonzero FS/GS,
Pascal ESP, far return, unchanged argument words and stack guards are checked.
Public POINT outputs have exact four-byte guards at odd offset, selector:0
and last complete offset65532 in the real65536-byte data descriptor.

Final modules normal
`bf549642e03f100c39263da9c659d038f9f8f6cf6ccc650387da9c0e43ebacf8`;
compat `530743610fa8395352887a42411f3f980d454450c4d29ed50789c767b0e3dc41`.
Fixture SHA256
`f66a6638b9d8e5536bdb05bc8ece9173274aa47900b02d438ebf694bc49f69a1`.
Individual RAM-only X/Y reverts in both modes independently fail all three
public consumers after ordinary controls (twelve semantic failures).

All19 inherited NE suites plus mixed Win32/Win16 message-time checks pass
BOTH exact final modules through explicitly awaited run functions. Existing
Win16 current-position/viewport, public PE shared position and DC-origin
pixels, GDI line20checks and DrawIcon-result8cases/3514calls/18432pixels/
600lifetimes pass BOTH. DrawIcon legacy extra-export branch is absent
(legacyCases0), not claimed exercised. Whole current-position mapping main
passes BOTH:193cases/10048checks, actual TIDs1..16 in two receiving processes,
two rejoins and seven cross-process outputs, closed resources. Its subprocess
fault suite was not run. Callback lifecycle main is explicitly awaited and
passes production PE/NE/process/thread retirement/reuse BOTH. Each older
neighbor receives exactly one hash-checked RAM module through its file-read
or compile seam; original semantic assertions remain unchanged. No
require-only invocation is counted as runtime evidence.

Fragment162, manifest, logical AND, handler ESP, silent stubs, callback census
mutations/review-chain refusal controls, noPython, scratch-dependency, syntax,
scoped whitespace and actual unit-tier discovery pass. Full tier membership
is3862 files at this check, including the disjoint active registry addition.
InflateMIN unsupported inversion, prior Subtract timeout, icon lifetime and
all pending Windows VM oracles remain parked without retry.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/media/installer, run allocation, cleanup, source view, persistent
module, reservation change, Python, Wine, worker, box, CPU lever, deployment
or DESKTOP_APPS. Required Node24 locked WINE_SKIP_COMBINED_WAT=1
tools/build.sh and publication remain UNRUN. No commit/pull/push; ALL42 paths
remain uncommitted WIP. No result.json is fabricated: conditional
scratch/runs/win16-dc-point-signed-10624-20261220/result.json is not allocated.
Base main is `aec78a900e4a098c8d1aff74d17742e124d7c2e9`; session recovery
retains HEAD-relative09e binary diff, own new-file patches and all42 hashes,
with inherited recovery in10616 and its predecessor chains. No module was
written, so there is no binary artifact diff. All originals, holds, donors,
recovery and UT proofs are preserved. Box ID/state/expiry/stop receipt:null.
No automatic review rejection occurred.

Final Telegram completion API accepted message6920; read status UNKNOWN and
pending inbox empty. All focused processes exited and their emulator lock is
released. The owned finite board watcher was interrupted; no worker, endpoint,
temporary file, persistent module or box remains. Final test syntax and owned
whitespace checks pass; conditional run and result paths are verified absent.
Final regression includes queried logical clip boxes for the short minimum
lines and both explicit clipped minimum lines. Final-version twelve individual
semantic reverts again pass their intended failure checks after controls.
ALL42 ownership is released on the board; this worker stops within25minutes.
