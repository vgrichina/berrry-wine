# Win16 PtVisible signed logical coordinates

Task10716, 2026-12-20. Guest Windows GDI emulator visibility compatibility.
Explicit ADOPT ALL58 preceded editing09e. RECT10704's actual board release
is **12:59:02+00:00**, correcting the task's12:59:05. All57 inherited files
other than09e remain byte-identical. Apps53, Dare preparation2, repaired
shadow2 and concurrent NELIB10720 work remain unadopted. No workers or boxes.

Read CLAUDE, API/memory/build/workflow/message guidance, adopted mapping and
rectangle-origin notes, actual nested LineDDA source and its ownership review.
The eleven-field44-byte receiving-task-stack continuation remains intact;
all44 full09e producer records (39 direct WAT records) are unchanged.
No additional producer review is required for these two nonproducer targets.

## Contract and before-edit public failure

Microsoft's Windows3 SDK [PtVisible](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#ptvisible)
accepts logical int X/Y and reports whether the point is in the DC clip.
[Volume2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. Read the actual SDK SetMapMode/viewport logical-to-device,
CreateRectRgn, SelectClipRgn and GetClipBox contracts too: selected regions
use device units; public clip bounds and mapping getters observe the state.
No creation-default sentinel is specified for these point arguments.

BEFORE the production edit, BOTH current full-source RAM modes separately
passed24ordinary positive/negative/zero membership checks, then independently
returned FALSE instead of literal TRUE for X=-32768 and Y=-32768.
Each failure is call147, after146successful public calls. Genuine imported
NE GDI103 FAR Pascal calls use a public realDC, selected16x16DIB and explicit
device clip[2,2,12,12]. No private geometry oracle, replacement API import,
extra Wasm export, guest code patch, Wine or Windows reference run is involved.

X-MIN: queried MM_TEXT window(-3,0), viewport(32767,0), unit extents,
logical clip[-32768,2,-32758,12]; point(-32768,5) maps to device(2,5).
Y-MIN transposes the axes: point(5,-32768) maps to(5,2).
Valid input, logical-minus-window intermediate and device output all fit
signed16. This is a decoding defect; no new clipping algorithm defect is claimed.

Baseline module SHA256 normal
`aeeb6123f7d8487863965defc00e1694747f949fc1c5a9b8296bee76c485c65c`;
compat `ac36fb36f405f01ddfb69b841737f7d06dd08ef827d003e0f18aacccafa7f109`.
Adopted09e SHA256
`977d440ad29a1605b8ed95aecfaa8008c6993a97363d9712446108b41bc337c3`.

## Change and actual validation

Only TWO call targets, x/y in win16_PtVisible, change win16_coord to
win16_short. The former treats0x8000 as the window-creation LONG sentinel;
ordinary sign extension supplies-32768 here. Reversing exactly those targets
reconstructs the adopted09e bytes. Final09e SHA256
`b111f2293afba0eec890647828b5f491dd99584ee6873322e41aa47ab9c83340`.
RectVisible, helpers, backend, clip/return/error/lifetime policies are unchanged.

New discovered unit test test/test-win16-ptvisible-signed.js passes BOTH modes:
512public calls,351state/clip queries,86literal memberships,12scenarios each.
Positive/negative/zero/MIN/MAX include inside/outside/boundary checks. Reversed
unit axes admit MAX at the device left/top boundary with representable queried
logical bounds. Public CombineRgn difference supplies an explicit complex
hole; inclusion/exclusion, minimum axes, nested SaveDC restoration and
unchanged current position/mapping/clip pass. All256 actual DIB words remain
unchanged. RECT output guards cover selector:0, odd0x591 and last full65528.
Full nonresult registers, six selectors/nonzero FS/GS, exact FAR CS:IP,
Pascal ESP/argument words/stack guards and PtVisible caller inputs pass.
Upper-register preservation/zeroing assertions describe emulator ABI policy.

Final modules normal
`cf532d82e1eb33a9b1cc3262ea4da28fef205bb1b0aeaf3f4b9f98576cd891b9`;
compat `b6a209167714e9e8bae56ccf6d56973567c143a7919ea20fa8ae382932b16eb2`.
Final NE fixture SHA256
`f2df9554646d34a8e143998e1de5aa65c5381bf9cdea404f9206e4771ba7662b`.
Individual/combined RAM reverts on the final fixture reproduce8intended
minimum failures and4opposite-axis passes after ordinary controls. Combined
reverts reproduce BOTH exact baseline module hashes.

ALL28 inherited NE suites plus the mixed message-time check pass BOTH modes
through awaited run functions. Nine unchanged neighbors pass BOTH with
exactly one SHA-checked RAM module each and awaited main/IIFE completion:
null-brush Rectangle, null-pen Ellipse, complex clip400pixels, mapped exclude
clip112pixels, DC-origin168pixels, PolyPolyline48pixels/current position,
callback PE/NE/process/thread-slot retirement/reuse, NE current position and
viewport. No require-only credit or general callback qualification is claimed.

Node24.18.1 manifest162/fragments/logicalAND/handlerESP/stubs/noPython/
scratch-dependency, review-chain refusal/reconcile14controls, syntax/whitespace
and actual unit discovery3879 pass. Current full callback census and its
mutation suite FAIL on concurrent unreviewed host-file hashes in host.js,
lib/browser-shell.js and lib/dll-loader.js. Those foreign files/reviews are
untouched; this does not become a passing gate by excluding them.

Ordinary fixture errors are retained honestly: initially no DIB was selected,
so mapped GetClipBox bounds failed before minimum probes; selecting the real
small DIB fixed the setup. A later blanket caller-buffer immutability assertion
overlapped the fixture's own DIB return slot; it was scoped to PtVisible's
three independent input words. Final semantic assertions are unchanged.
An initial noninteractive RAM controller had closed stdin and was terminated;
its successor awaited all checks. No failed game runtime/stale endpoint or
automatic review rejection occurred.

## Publication and recovery limit

Known below1.5GB floor: RAM checks/tiny text only; no capacity polls/full
build/game/media writes/run allocation/source view/persistent module/cleanup/
reservation changes. Required Node24 locked WINE_SKIP_COMBINED_WAT=1
tools/build.sh, commit, pull/push and publication remain **UNRUN**. ALL60
adopted/new paths remain uncommitted WIP. Safe headroom and required build
plus focused gates must precede an explicit-own-path commit/publication.
InflateMIN/Subtract timeout/icon lifetime/scale-return/MulDiv-error/VM stay parked.

Conditional scratch/runs/win16-ptvisible-signed-10716-20261220/result.json is
not allocated or fabricated. Git base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`; session recovery retains exact
HEAD-relative09e binary diff, both new-file patches, all60 hashes and163raw
compiler-input hashes. Inherited recovery chains, originals, holds, donors,
maps and UT proofs are preserved. No persistent module/binary artifact diff.
Box ID/state/expiry/stop receipt:null. Telegram receipt and release/stop are
recorded on the board; no deployment, CPU lever, Wine, Python or DESKTOP_APPS.
