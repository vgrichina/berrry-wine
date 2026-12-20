# Win16 GDI35 StretchBlt signed origins

Task10732, 2026-12-20. Guest Windows GDI emulator scaled pixel-copy
compatibility only. Explicit ADOPT ALL62 SOURCE-GROUP released BLTORIG10724
FINAL13:26:52 preceded the09e edit. Actual decoded five-part predecessor
capsule matches all62 pre-edit hashes. The inherited61 other source-group
files remain byte-identical. NELIB10720's separate host/apps/loader/reviews
group remains unadopted; COLD10728 sessions and all foreign WIP are untouched.

Read CLAUDE, relevant API/concepts, messages, memory, build and workflow
guidance, adopted BitBlt/mapping notes, actual nested LineDDA source and its
ownership review. The eleven-field44-byte receiving-task stack continuation
and restoration remain unchanged. A fresh finite Node24 full scanSources
comparison proves all44 complete09e and497 global records unchanged; all
review files are byte-identical. No producer review is needed.

## Contract and independent failures

Read the actual primary Microsoft Windows3 SDK
[StretchBlt](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#stretchblt),
[SetStretchBltMode](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setstretchbltmode),
BitBlt ROP, mapping and clipping contracts, plus
[volume2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/).
The four origins are logical int coordinates, with signed16 int and separate
source/destination DC transforms. SRCCOPY copies source pixels. The destination
stretch mode controls resizing; COLORONCOLOR discards eliminated lines.
SelectClipRgn copies a device-unit region, and GetClipBox observes the clip.
There is no creation-default sentinel for these origins.

BEFORE own production edit, BOTH current full-source RAM modes independently
failed EACH destinationX, destinationY, sourceX and sourceY minimum through
genuine imported NE FAR Pascal GDI35 calls. Each fresh probe first passed
five controls: ordinary, negative, zero, exact up2 and down2 copies. At public
call356 every failing call returned1 but left the actual destination pixel
background2775798063. Literal expected values were3227993,3227993,11259375
and4214880 respectively. These observations preceded the production edit.

Baseline module SHA256 normal
`38da595db4da722bdc1c5c3847b4fdfaabf9da32ebdc3cf646ed0322225d8420`;
compat `fc2c81067d511d9797d98ec06894f28267b2c6981c125378732c919c76af9384`.

Two distinct public CreateCompatibleDC/CreateDIBSection/SelectObject paths
supply16x16 top-down32bpp DIBs. Observation reads the actual returned FAR bits
pointers. Public DC/mapping/clip queries verify state; no import proxy,
extraexport, private pixel oracle, Wine, Windows VM or game is used.

Each minimum axis has MM_TEXT window origin-3 and viewport origin32767,
mapping logical-32768 to device2. Device clip[2,2,12,12] has logical
minimum-axis bounds[-32768,-32758]. Input, far edges, logical-minus-window
intermediates, device edges and queried clip edges fit signed16. Requested
rectangles are at most4x4. Identity and up2 use explicit sample-index lists;
down2 uses aligned constant-colour2x2 source blocks so eliminated-line choice
cannot affect the oracle. Distinct blocks contain literal colours.

## Four-target change and checks

Only x/y/sx/sy call targets in win16_StretchBlt change win16_coord to
win16_short, argument indices10/9/5/4. The former converts word0x8000 to
LONG0x80000000; ordinary sign extension yields-32768. Reversing exactly four
targets reconstructs the complete adopted09e bytes and both baseline modules.
Widths/heights, ROP, stretch-mode behavior, global helper, backend, BitBlt
owner-draw branch and lifetimes remain unchanged.

Adopted09e SHA256
`b98657018bce917a753fdfe04a5d3f83588693c7a9055bf1e752609efcde6c83`;
final09e `6e515778c88c62d60764917ee5c8a3e40cee01e530f5afc67d232fef5925266d`.

New discovered unit test test/test-win16-stretchblt-origins-signed.js passes
BOTH modes:2021 public calls,1710 state/clip checks,31 scenarios and15872
actual DIB pixel checks per mode. It covers ordinary/negative/zero,
independent and simultaneous minima, identity/up2/down2, independent DC
translations, partial/full destination clipping, source minima under output
clipping, explicit clips and SaveDC/RestoreDC restoration. Every source word
is immutable; all destination neighbors preserve their full original32 bits.

Each MAX origin is valid with the corresponding zero extent, keeping both
requested signed16 edges representable. Positive extent at32767 would exceed
that domain; no visible MAX-copy claim is made. Zero-size/clipped results are
observed as BOOL only. The inherited hardcoded TRUE wrapper return policy
is unchanged and is not qualified for errors.

Full Pascal arguments, FAR CS:IP, exact ESP cleanup, preserved nonresult
registers, all six selectors including nonzero FS/GS, caller/pointer/stack
guards, DIB pointer perimeters and public RECT outputs at0, odd0x591 and65528
pass. Upper-register policy assertions describe emulator ABI, not a native
Win16 guarantee.

Final module SHA256 normal
`a1e0f99185f214d258e9784304cee0ad6269554fbdf3ca67363dd03f0fa26745`;
compat `a41a9b66b359fa9b055fcde86a5a6558031429ca3e924b81fb99482ecc20d1a7`.
Fixture SHA256
`1aa299cb49afe906aa9faf19766b9757e8371aaa08bd201a168dccaa1b71d991`.

Individual RAM semantic reverts in both modes give8 intended axis failures
and24 unaffected-axis passes after ordinary controls. Combined reversions
reconstruct both exact baseline module hashes and give8 further intended
failures. All30 inherited suites actually awaited run(bytes) in BOTH modes
(60 executions). Nine existing stretch/blit/mapping/callback neighbors pass
BOTH with exactly one SHA-checked RAM module supplied and actual main/IIFE
completion awaited. These include real PE/NE/process/thread-slot retirement
and reuse, original NE position/viewport, complex clip, reflected source,
DC origin and mapped ExcludeClipRect.

Scope deviation: the existing test-stretchblt-bounds neighbor includes734
huge/negative/boundary extent cases, and the inherited bounded BitBlt neighbor
also includes wide/negative extents. Both were run in both modes; this exceeded
the requested runtime scope. No such case was added to the new fixture and
no backend or extent code changed. These runs are recorded, not repeated.

Node24.18.1 manifest162/fragments/logicalAND/handlerESP/stubs/noPython/
scratch-dependency, production497census/mutations/review-chain refusals/
revision14/reconciliation14/shadow, syntax/whitespace and actual unit-tier
membership3882 pass. No assertions, gates or foreign reviews were weakened.

Ordinary fixture errors: unsupported Win16 GDI88 getter trapped before any
copy; a palette expression initially indexed beyond16 entries. Fresh instances
after corrections use the supported SetStretchBltMode previous-mode result
and bounded palette indexing. Those failed instances were closed. A repeated
full inventory scan in the long-lived compiler process reached the parser's
256-source identity cap; a fresh finite Node24 process passed the complete
before/after record comparison. No stale endpoint or automatic-review
rejection occurred.

## Publication and recovery limit

Known below1.5GB floor: RAM checks/tiny text only. No capacity poll, full
build, game/media write, run allocation, cleanup, source view, persistent module
or reservation change. Required Node24 locked WINE_SKIP_COMBINED_WAT=1
tools/build.sh, commit, strict pull/push and publication remain **UNRUN**.
ALL64 adopted/new paths remain uncommitted WIP. Safe headroom and the required
full build/focused gates must precede an explicit-own-path commit/publication.
InflateMIN/Subtract timeout/icon lifetime/scale-return/MulDiv-error/VM issues
remain parked.

Conditional scratch/runs/win16-stretchblt-origins-signed-10732-20261220/result.json
is not allocated or fabricated. Git base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Current session recovery retains
exact HEAD-relative09e binary diff, both new-file patches, all64 hashes,
raw163compiler-input hashes and actual results. Inherited recovery is the
decoded BLTORIG10724 capsule: raw105194bytes SHA256
`2bccdf98ec41c2307d8c430fd30230f6f9efc354855ecd00ee2d56473d57bdc5`;
Brotli25319bytes SHA256
`740e43a93d0b80c51e33271a10afb9633e54b28dc51bc59e72fb633b6d7fb8e1`,
session01a29394-ce38-7933-a593-f4acc206014b. Its five persisted output chunks
were actually decoded and both hashes verified. Originals/holds/donors/recovery
maps/UT proofs remain intact. No persistent module: binary artifact diff:null.
Box ID/state/expiry/stop receipt:null. No workers, Python, Wine, boxes, CPU
levers, deployment or DESKTOP_APPS. Telegram completion and ownership release
are recorded on the board; release all and stop within25minutes.

## P0 / ALL Tier A: waiting group publication, 2026-12-20

The P0 worker adopted this existing 64-file group from the final Stretch10732
handoff without resuming that worker or adding another Win16 case. All 31
associated tests passed against both canonical build modules under Node24.18.1
(62 executions); their assertions are unchanged. Unit-tier discovery and local
helper dependencies were checked. The LineDDA producer matches its existing
review hash, and the anchored review-chain refusal tests pass.

The coordinator's initial build exposed five stale per-site line references
in tools/union-gate.js after the additions above the metafile adapter. Those
references now name the same five existing accesses: shared style after the
type1/type2 rejection, then pen width/color or brush color/hatch in the
corresponding branch. The gate policy and adapter are unchanged. The union
gate regression passes all 38 checks, and the full Node24 locked build passes.

No focused test failed in this P0 run. Earlier failures and unresolved behavior
in these historical notes remain recorded; these checks establish emulator
regression coverage, not fresh Tier A gameplay or Windows-reference parity.
The earlier build/publication UNRUN statements describe the original worker's
handoff. Publication details, exact 65 paths, module hashes and logs are in
scratch/runs/p0-win16-waiting-20261220/; result.json is written after publication.
No box was created (ID/state/expiry/stop receipt all null).
