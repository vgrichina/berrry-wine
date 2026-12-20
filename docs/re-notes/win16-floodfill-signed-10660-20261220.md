# Win16 GDI25 FloodFill signed seed coordinates

Task10660, 2026-12-20. Guest Windows GDI emulator rendering compatibility
only. Explicit ADOPT ALL48 released SETPIXEL10652 FINAL11:55:49 preceded
the production edit. Read CLAUDE, relevant concepts/messages/memory/build/
workflow guidance, timeout memory, adopted SetPixel/DC-point/DC-set-pair/
map-points notes, original bow-arrow-original-10232 implementation note,
and the actual nested LineDDA source and callback ownership review.
All47 inherited non-source files retain their complete pre-edit SHA256.
The eleven-field44-byte DDA continuation and its review are unchanged.
COLDREC10656 fixed15 capacity work, apps41 and all foreign WIP are unadopted.

## Primary contract

Microsoft's [Windows3 SDK FloodFill](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#floodfill)
specifies logical int X/Y, the current brush, a boundary COLORREF, and a
nonzero success BOOL. It specifies zero when filling cannot complete, the
seed has the boundary color, or the seed lies outside the clipping region.
[SDK3 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. [SetViewportOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setviewportorg)
and [SetWindowOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setwindoworg)
establish logical-window to device-viewport translation. These seeds have
no window-creation default sentinel. No Wine or Windows VM oracle is used.

## Public failures before production edit

New discovered unit test `test/test-win16-floodfill-signed.js` authors an NE
with genuine GDI25 relocations and imported FAR Pascal calls. Public
CreateCompatibleDC/CreateDIBSection/SelectObject supply a16x16 top-down32bpp
DIB. Public CreateSolidBrush and SelectObject establish the actual brush.
Its returned far bits pointer provides actual pixel observations.
GetMapMode/GetWindowOrg/GetViewportOrg/GetDCOrg/GetClipBox query the mapping
and clip. No argument-capture proxy, extra export or fake host oracle is used.

Before either production target changed, separate fresh X-MIN and Y-MIN
probes failed in BOTH full-source compiler modes after66public calls and
768ordinary positive/negative/zero pixel checks each. Actual BOOL was0
instead of1; actual interior pixel0x46c28a remained instead of0x224466.
The full DIB was also read before asserting the failed BOOL.

X uses logical[-32768,3], window[-3,0], viewport[32767,0], producing
device[2,3]. Its explicit device clip[2,2,12,12] has representable logical
bounds[-32768,2,-32758,12]. Y transposes that mapping. The complete physical
border surrounds device interior[2,2,6,6]; the clip starts at the interior
edge so no queried logical clip bound falls below MIN. All mapping inputs,
differences and outputs fit signed16. No huge or unbounded fill is authored.

Baseline modules normal
`b14e87dec9da345243ed2b62919d5910e928e2b72885d45f77ca447a7d4ab673`;
compat `88c28704e08a2be9dc79c8c3f1bd38872660f8457dc85c331bf83f5e0fedfc9e`.

## Two-target change and actual validation

ONLY TWO call targets in `$win16_FloodFill` change win16_coord to
win16_short. Reversing them restores adopted09e SHA256
`9039f198fe9ab7f48338c3f534e7e5df9ac1cfa9d20338c0d167ce3dd0b74cd9`.
Candidate09e SHA256
`7ae7ed0db242ef2a5dffe6e3bf872b76368956b9fd0d4a187219bd1119a307aa`.
Global helpers, fill algorithm, backend, return policy, palettes and
lifetimes are unchanged. All44 source09e callback-producer records compare
identically before and after; no producer review is required for this edit.

Both candidate modes pass380public calls,230queries,25fill cases and6400
pixel checks each. Positive, negative, zero, separate/both MIN, signed MAX
clipped outside this bounded surface, ordinary surface/clip boundaries,
boundary-color seeds, translated MIN inclusion/exclusion, explicit narrow
clip filling and nested SaveDC/RestoreDC pass. MAX painting is not claimed.
Every unaffected border/exterior/neighbor preserves its full32-bit value;
painted RGB is the literal0x224466 from selected brush COLORREF0x00664422.
Multicolor enclosed input proves this is border fill rather than equal-color
surface fill. Successful calls return the existing observed canonical1;
the SDK only requires nonzero. No additional error/invalid-DC/last-error
parity is inferred. Existing original FloodFill invalid-DC tests also pass.

Full nonresult registers, zero upper EAX, full preserved EDX on BOOL,
six selectors with nonzero FS/GS canaries, Pascal ESP, exact FAR CS:IP,
argument words and stack guards pass. DIB input/output far perimeters and
queried RECTs at odd offset, selector:0 and last complete offset65528 pass.
After every fill, queried restored mode/origins/clip verify SaveDC state.

Candidate modules normal
`67b7ad2689c5786d0aec03692b747c3293f60499c4c5fa93fe865cbe37da74f9`;
compat `6e4023e73130421d6bd21f783e756e72252f3232d1400bccf024e33b6d7e63ad`.
Authored fixture SHA256
`35be466650cdf8319aefd8a7b7beb9b75347f04e9e53facabddd72622ed434cf`.
Individual X/Y RAM semantic reverts and combined reverts produce8intended
minimum-axis failures after ordinary controls across BOTH modes. Combined
reverts reconstruct both exact baseline module hashes and raw09e hash.

ALL23 inherited NE suites plus mixed Win32/Win16 message-time checks pass
BOTH candidate modules through explicitly awaited run functions. Original
public Win16 FloodFill, public PE border/surface FloodFill, selected-brush
lifetime, SetPixel complex-clip transitions, DC-origin168pixels, GDI line20
checks and callback lifecycle PE/NE/process/thread retirement/reuse pass
BOTH. Older main functions are actually awaited with exactly one hash-checked
RAM module supply through their read/compile seam. No require-only credit,
game replay or whole mapping/thread/fault-matrix claim.
Existing public NE current-position and viewport-origin tests also pass BOTH
with their actual async bodies awaited and one hash-checked module supply.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps
pass. Callback review-chain refusal and reconciliation14controls pass.
Current census has497entries but its mutation suite FAILS on the foreign
active `lib/apps.js:host-file` SHA change only. All09e producer records are
unchanged; that foreign file/review is unadopted and untouched. Unit-tier
discovery and complete membership pass (3870files at the check).
InflateMIN unsupported inversion, prior Subtract timeout, icon lifetime,
scale previous-SIZE return and pending VM oracles remain parked without retry.
No automatic review rejection occurred.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/installer/media write, run allocation, cleanup, source view,
persistent module, reservation change, Python, Wine, worker, box, CPU lever,
deployment or DESKTOP_APPS. Node24.18.1 ran the focused work. Required Node24
locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication remain UNRUN;
no commit/pull/push. ALL50 paths remain uncommitted WIP. Safe headroom and
the required full build plus focused checks must precede an explicit-path
commit and strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-floodfill-signed-10660-20261220/result.json
is not allocated or fabricated. Git base is
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Session recovery retains the
HEAD-relative09e binary diff, both new-file patches and all50file hashes;
inherited47recovery remains in10652 and its predecessor chains. No module
was written, so there is no binary artifact diff. Preserve originals, holds,
donors, recovery evidence and UT proofs. Box ID/state/expiry/stop receipt:null.
Final Telegram completion and ownership release are recorded on the board.
