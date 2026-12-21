# Win16 GDI34 BitBlt signed origins

Task10724, 2026-12-20. Guest Windows GDI emulator pixel-copy compatibility
only. Explicit ADOPT ALL60 released PTVIS10716 FINAL13:10:55 preceded the09e
edit. All59 inherited non-source files remain byte-identical. NELIB10720's
host/CLI/apps/shared-loader files and reviews, repaired shadow test/note and
all foreign WIP remain unadopted. No worker, game, VM or benchmark box.

Read CLAUDE, relevant API/concepts, messages, memory, build, workflow/capture
guidance, adopted mapping/SetPixel/rectangle/PtVisible notes, and the actual
nested LineDDA source and ownership review. The eleven-field44-byte record
on the receiving task's guest stack and its restoration are unchanged.
All44 complete09e callback-producer records compare identical; no new
producer review is required.

## Contract and independent evidence before editing

Microsoft's [Windows3 SDK BitBlt](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#bitblt)
defines four logical int origins, separate source/destination contexts,
logical extents transformed by both contexts, a DWORD raster operation and
a BOOL result. SRCCOPY copies source pixels. [Volume2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. Read the actual SDK SelectClipRgn/GetClipBox and
mapping contracts too: DC clipping restricts output, public clip bounds
observe logical geometry, and selected clipping regions are copied.
No creation-default sentinel is specified for these four origins.

Before changing production, genuine imported NE GDI34 FAR Pascal calls
independently failed EACH of destinationX, destinationY, sourceX and sourceY
MIN in BOTH current full-source RAM modes. Each first passed three ordinary,
negative and zero exact SRCCOPY controls; failure was at public call206.
Each returned TRUE but left the actual destination DIB pixel background
`0xa573512f`. Independent literal expected pixels were respectively
`0xa0b0c0`, `0xa0b0c0`, `0xe1b357`, and `0x112233`.

Two public CreateCompatibleDC/CreateDIBSection/SelectObject paths supply
distinct16x16 top-down32bpp DIBs. Observation reads their actual returned FAR
bits pointers. No import proxy, extra export, private pixel oracle, Wine,
game binary, historical Windows run or raster parity guess is involved.

Each minimum axis uses MM_TEXT, window origin-3 and viewport origin32767,
so logical-32768 maps to device2. The selected device clip[2,2,12,12] has
logical minimum-axis bounds[-32768,-32758]. Source/destination origins are
set and queried independently, with unit extents, zero DC origin/current
position and queried clip bounds. Requested rectangles are only3x2 pixels;
input edges, logical-minus-window intermediates, device edges and queried
logical clip edges all fit signed16. The creation helper instead widens
word0x8000 to LONG0x80000000.

Baseline module SHA256 normal
`cf532d82e1eb33a9b1cc3262ea4da28fef205bb1b0aeaf3f4b9f98576cd891b9`;
compat `b6a209167714e9e8bae56ccf6d56973567c143a7919ea20fa8ae382932b16eb2`.

## Exact change and validation

Only FOUR call targets in win16_BitBlt change win16_coord to win16_short:
x/y/sx/sy, argument indices8/7/3/2. Reversing those four reconstructs the
exact adopted09e bytes. Width, height, ROP, global helper, backend,
ABOUTTET/WEPUTIL owner-draw compatibility branch and lifetimes are unchanged.
Adopted09e SHA256
`b111f2293afba0eec890647828b5f491dd99584ee6873322e41aa47ab9c83340`;
final09e `b98657018bce917a753fdfe04a5d3f83588693c7a9055bf1e752609efcde6c83`.

Final new discovered unit test test/test-win16-bitblt-origins-signed.js
passes BOTH modes:1257 public calls,1040 state/clip queries,21 scenarios
and10752 actual DIB pixel checks per mode. It checks ordinary, negative,
zero, independent and simultaneous MIN, translated and untranslated clipping,
source MIN with a partially clipped destination, explicit clipping and
nested SaveDC/RestoreDC. Every source word remains unchanged; every
destination neighbor retains its full original32-bit value.

MAX is covered independently in all four valid origin positions with the
corresponding zero extent, preserving both representable requested edges.
A positive extent starting at32767 would require an unrepresentable signed16
far edge; this test deliberately makes no visible MAX-copy claim. Zero-size
and fully clipped return values are recorded only as BOOL, without inventing
a native error/return contract. All ordinary visible copies require TRUE.
No negative extent, overflow or huge authored blit is used.

Complete Pascal argument words/caller buffers and guards, exact FAR CS:IP,
ESP cleanup, full nonresult registers, six selectors including nonzero FS/GS,
DIB pointer perimeters and public RECT outputs at0, odd0x591 and65528 pass.
Upper-register preservation/zeroing assertions describe emulator ABI policy,
not a native Win16 guarantee.

Final module SHA256 normal
`38da595db4da722bdc1c5c3847b4fdfaabf9da32ebdc3cf646ed0322225d8420`;
compat `fc2c81067d511d9797d98ec06894f28267b2c6981c125378732c919c76af9384`.
Authored NE fixture SHA256
`b5121dcc37ccac347047dcfe4f0c6240c2ad090442c641600d23539c00c01138`.
Current full-source recompilation reproduces both hashes.

Individual and combined RAM semantic reverts on the final probe fixture
produce16intended minimum failures and24opposite-axis passes after ordinary
controls. Combined reversions reproduce both exact baseline module hashes.
All29 inherited NE suites plus the mixed message-time check pass BOTH modes
through genuinely awaited run functions (60 executions).

Eight unchanged neighbors pass BOTH with exactly one SHA-checked RAM module
supply and awaited main/IIFE completion: bounded public BitBlt2408cases,
complex clip35pixels, reflected-source BitBlt, DC-origin168pixels, mapped
ExcludeClipRect112pixels, original NE position/viewport, and callback
PE/NE/process/thread-slot retirement/reuse. The existing bounded BitBlt
neighbor includes its prior wide/negative-extent coverage; no such case was
added to the new signed-origin fixture.

A separate RAM-only public PE owner-draw neighbor passes BOTH: public
RegisterClassA/CreateWindowExA/SendMessageA create a parent and20x12 static,
and a real guest callback observes WM_DRAWITEM, ID101, ODT_STATIC, the exact
child handle and width20. An ordinary-label negative control sends no such
notification. Both runs use12public calls, await completion and destroy the
parent. This checks ordinary owner-draw routing, not ABOUTTET branding parity.
Its source and results are retained in the session recovery capsule.

Node24.18.1 manifest162/fragments/logicalAND/handlerESP/stubs/noPython/
scratch-dependency, callback census497/mutations/review-chain refusals/
reconciliation14, syntax and actual unit-tier discovery3881 pass. Concurrent
NELIB10720 added its own review before these census passes; its files and
reviews remain untouched/unadopted. No gate was weakened.

Ordinary harness corrections are retained honestly: initial simultaneous
minima used source window-4, yielding an unrepresentable queried clip edge;
the guard refused it, and window-3 fixed the setup. Removing a clip returned
NULLREGION in cleanup, so cleanup now requires documented nonzero success
rather than an unrelated fixed complexity. The auxiliary Win32 owner-draw
caller initially treated callee argument bytes and immediately-below-ESP
scratch as immutable across callbacks; its corrected ABI guard observes exact
ESP/return, the upper perimeter and a lower guard1024bytes below. The main
NE BitBlt Pascal guards remain unchanged. A neighbor loader initially fed a
shebang to Function; stripping only the shebang fixed its execution harness.
Each failed fixture instance closed before a fresh instance; no stale
endpoint or automatic review rejection occurred.

## Publication and recovery limit

Known below1.5GB floor: RAM checks/tiny text only. No capacity poll, full
build, game/media write, run allocation, cleanup, source view, persistent
module or reservation change. Required Node24 locked
WINE_SKIP_COMBINED_WAT=1 tools/build.sh, commit, strict pull/push and
publication remain **UNRUN**. ALL62 adopted/new paths remain uncommitted WIP.
Safe headroom and the required full build/focused gates must precede an
explicit-own-path commit and publication. InflateMIN/Subtract timeout/icon
lifetime/scale-return/MulDiv-error/VM issues remain parked.

Conditional scratch/runs/win16-bitblt-origins-signed-10724-20261220/result.json
is not allocated or fabricated. Git base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`; session recovery retains exact
HEAD-relative09e binary diff, both new-file patches, all62 hashes, raw compiler
input hashes, RAM-only owner-draw source and validation results. Inherited
recovery chains/originals/holds/donors/recovery maps/UT proofs are preserved.
PTVIS10716's four-part inherited capsule was actually decoded in RAM and
both compressed/raw hashes verified. Non09e source-context diff remains
111357bytes, SHA256
`525ba738c542ea0362fcf75441fe59063d48b45d57f0782d4681c7d39e501361`,
matching that inherited recovery chain without adopting foreign changes.
No persistent module was written; binary artifact diff:null. Box
ID/state/expiry/stop receipt:null. Telegram receipt and ownership release are
recorded on the board. No Python, Wine, workers, CPU lever, deployment or
DESKTOP_APPS. Release all and stop within25minutes.
