# Dungeon Keeper glyph data and destination — 2026-12-03

**New static discriminator:** both installed fonts contain bounded, nonempty RLE
glyphs for all 36 non-space characters in the staged objective. The initial `M`
has **three / six blank leading rows**, so an unchanged pixel at the glyph origin
does not distinguish failed drawing. The ordinary rasterizer clips against local
width/height, then adds clip origins and framebuffer pitch. These are disk/code
findings; live glyph data, destination and publication remain **UNKNOWN**.

This is Windows 98 WebAssembly emulator compatibility engineering. Original
binary inspection determines the font decoding and drawing behavior the emulator
must support; it is not security work. No original runtime, browser, emulator,
build, snapshot, replay, timing, guest writes, forced calls or patches occurred.
Only this note is published. Evidence is in
`scratch/runs/20261203-dungeon-keeper-glyph-destination-static/`.

The [callback observation](dungeon-keeper-panel-callback-observation-20261203.md)
still establishes two main-instance entries by cleanup290, both with nonzero
font, **after** the failed empty-panel capture288. The
[post-callback attempt](dungeon-keeper-post-callback-panel-capture-20261203.md)
failed before guest execution on omitted `fonts/System.fon`; there is no new290
image, glyph observation or successful publication. No failed scope was retried.
The [prior static map](dungeon-keeper-objective-panel-text-static-20261202.md)
is inherited, without repeating evaluator/menu/callback mapping or mount review.

## Exact original inputs and bounded checks

Only installed media under
`test/binaries/win98-games-a-d/Dungeon Keeper Demo-SWonly/installed/` was read.
The actual executable is **KEEPER95.EXE**, 1,389,056 bytes, SHA-256
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
Both DAT/TAB pairs and MAP00001.TXT match all six identities in the prior note;
exact paths, sizes and hashes are retained in `input-pins.json`. No alternate
executable, media copy, download, recovery or serialized PE buffer was used.

`inspect.cjs` checks 15 relevant predecessor instruction anchors and 23 added
anchors against raw-backed original bytes. Bounded disassembly covers the
specific line/raster/clip/lock/publication sequences below. Addresses are original
PE guest VAs, image base `0x400000`, **never WASM region offsets**. CSEG raw
mapping is obtained from the PE section table, including rasterizer `0x783c10`.
Linear listing tails after returns are not additional reachable-code claims.

The authored decoder follows the original row walker: signed negative byte
skips `-n` transparent pixels; positive byte consumes `n` literal palette-index
bytes; zero ends a row (`0x783c84..0x783c9c`, `0x783da8..0x783dc3`). It checks
exactly the recorded height, literal bounds, row extent ≤ width and a conservative
end bound at the next distinct TAB offset (or DAT EOF). It neither requires a
row to reach the declared width nor treats a zero pixel value as transparency.
One positive and three malformed authored decoder controls pass. This checker
is retained only in the ignored run folder, not added as a tracked test.

## Record/index and actual objective extents

TAB length1338 gives 223 packed six-byte records: little-endian u32 DAT offset,
u8 width, u8 height. `0x4cf6aa..0x4cf6c7` zero-extends the character and computes
`font + 6*(character-31)` for bytes **greater than32**. This is not a direct ASCII
index into TAB. Spaces bypass sprite calls and use the width at `font+0x0a`
(record1); the objective contains no control bytes or extended characters.

The original244-byte string has 46 spaces and 198 other bytes, using 36 distinct
non-space characters. Those are potential glyph visits for a complete traversal,
not an observed call count. In FONT2-0 every selected glyph has height11,
width3..6; in FONT2-1 height22, width6..12. All 72 selected records decode within
their next-offset bound and have opaque pixels (minimum2 /8). Unused bytes before
the bound are at most one; no meaning for that padding is inferred.

| Initial `M`, character77, record46, TAB offset276 | FONT2-0 | FONT2-1 |
|---|---:|---:|
| Exact TAB bytes | `cc060000060b` | `9f1100000c16` |
| DAT start | 1740 | 4511 |
| Width × height | 6×11 | 12×22 |
| Decoded bytes through final row terminator | 61 | 207 |
| Next distinct offset | 1802 | 4719 |
| Opaque pixels | 38 | 129 |
| First opaque row, zero-based | 3 | 6 |
| First opaque span, x0 | 5 pixels, starts `0x47` | 10 pixels, starts `0x46` |

`font-checks.json` retains each selected record, row extents/counts and at most24
DAT prefix bytes per glyph. The disk u32 is an **offset**, whereas `0x783c36`
loads `[glyphRecord]` directly into source ESI. A live record therefore needs a
valid fixed-up guest pointer; nonzero selected font `0xc223a4` from the earlier
callback does not establish those fixups, dimensions, data or font continuity.
Static validity cannot prove live draw state or an emulator defect.

## Clip origin, pitch and actual destination

`0x4cec90..0x4ceca6` subtracts clamped endpoints before writing the text clip
width/height. Layout installs that clip into raster globals. This sharpens the
prior map's generic “clipping” description:

| Original global | Meaning for the inspected ordinary raster path |
|---|---|
| `[0x76132c]` | locked framebuffer base `F` |
| `[0x761348]` | byte pitch `P` |
| `[0x761350]`, `[0x761354]` | clip origin `L`, `T` |
| `[0x761358]`, `[0x76135c]` | clip width `CW`, height `CH` |
| `[0x761338]` | derived clip pointer; this path's address calculation uses `F` |

Raster entry arguments are `[esp+4]=x`, `[esp+8]=y`, `[esp+0xc]=glyphRecord`
before `pushad`. Width/height are bytes at record+4/+5. With flip bits0/1 clear,
the signed rejection tests amount to empty intersection of `[x,x+w)×[y,y+h)`
with `[0,CW)×[0,CH)`. Top clipping walks complete RLE rows; side clipping skips
source runs. An intersecting bounding box may still expose only transparent
rows/pixels, so compute the clipped **opaque spans**, not just rectangle overlap.

For an unclipped, unflipped span the destination is
`F + (T+y+sourceRow)*P + L+x+sourceColumn` (32-bit arithmetic in the guest).
Verified bytes at `0x783d5c/62/68/6e/73` add L/T, multiply by P and add F;
`0x785c7c` advances a row by the saved pitch. The side-clipped branch at
`0x785d2c..0x785d44` uses the same base with clamped x. Vertical flip uses
negative row stride (`0x783ca8..0x783caf`); horizontal flip takes `0x78605c`.
Draw masks `0x4/0x8` select other pixel arms; text tint mask `0x40` selects
the separate `0x4d38b0` routine. The simple formula is not a claim about all arms.

For verified live plain, unclipped FONT2-0 `M`, the first expected ink address is
`F+(T+y+3)*P+L+x`, not the glyph origin; FONT2-1 uses `+6`. A null F, stale pitch,
bad origin or another valid backing allocation must be measured, not inferred.
Guest addresses must be translated with that run's passive translator across
all read pages; no historical WASM address or contiguous-backing assumption.

## Smallest useful next observation and later discriminator set

The concrete next observation is one **read-only ordinary glyph-entry tuple**,
not another callback probe or an authorized run in this task:

```text
0x783c10@ebx|b[ebx]|[esp]|[esp+4]|[esp+8]|[esp+0xc]|[[esp+0xc]]|b[[esp+0xc]+4]|b[[esp+0xc]+5]|[0x76132c]|[0x761348]|[0x761350]|[0x761354]|[0x761358]|[0x76135c]|w[0x761388]
```

Fields: line cursor/character, return address, x/y, record/data pointer,
width/height, F/P/L/T/CW/CH, flags. For the inspected line caller, expected return
is `0x4cf6eb`. EBX is the **formatted line cursor**, not the staging pointer
`0x6e51dd`; verify the live formatted text (at most245 bytes) before attributing
an `M` event to this objective. Check loaded bytes/relocation and instance first.
If the record is the initial `M`, a bounded six-byte record read and up to208
source bytes distinguish the two disk records/streams above; they do not prove
the source was consumed or written. Unknown translations remain `?`.

To distinguish the four requested outcomes, retain only the following ordered
event groups for **one identified callback invocation**, expanding only the
actually observed branch:

1. Invocation entry/exit envelope and line glyph-call edges `0x4cf6e6` (ordinary)
   and `0x4cf6d9` (tinted), with cursor/character, record and x/y. No call in a
   complete, unsuppressed, covered envelope supports **no glyph call there**.
   An ordinary-entry zero alone misses the tinted branch and other instances.
2. The glyph-entry tuple and bounded live source check above. Zero width/height,
   or no clipped opaque span for the measured flags/geometry, distinguishes
   **empty/clipped glyph**. Nonempty disk data alone cannot do this.
3. For one surviving opaque span, actual effective destination and source at
   the selected store arm, followed by its readback after execution/before
   unlock. Include a small before/after span and mapping identity. `0x783d79`
   provides row-start EDX on the inspected branch; it is **before** stores.
   `0x783dd2` is only one byte-store arm, so absence there proves nothing about
   other spans. A pre-store event alone also does not prove execution of the
   store. Equal before/after bytes are inconclusive when ink already matched.
4. Bind the destination to the same successful DirectDraw Lock's surface,
   returned `lpSurface` and pitch (`0x4d6098`, EAX HRESULT, EBX screen object,
   `[esp+0x30]` pointer, `[esp+0x1c]` pitch). Compare actual store/readback backing
   with that descriptor and the publication source surface, allowing legitimate
   backbuffer/copy/Flip relations. This distinguishes **wrong backing buffer**
   only with an identity mismatch; a different pointer alone is insufficient.
5. After that write/readback, retain the same surface's Unlock HRESULT
   (`0x4d6175`), selected publication COM arguments and returned HRESULT (for
   example Flip return `0x4d66f7`), then host present/composition/readback of that
   panel rectangle and palette. Correct guest backing plus a failed publication
   boundary supports **later publication failure**; successful HRESULT alone
   does not establish visible ink. If overwritten before publication, that is
   another unresolved stage, not proof of publication failure.

Required order is successful lock → identified invocation → glyph entry →
selected span store and readback → unlock → actual publish and visible readback.
Pair by instance/thread, callback/call depth, surface identity and sequence;
interleaved unrelated menu text or frames cannot be merged. There is no single
fixed store-address probe that proves all branches absent. With the existing
16 count-slot ceiling, use the observed branch rather than an exhaustive arm
list; no missing branch may silently count as covered. Any overflow, dropped
record, unknown translation or missing return leaves the affected inference
UNKNOWN. A finite observation must stop at its original bound, not extend to
manufacture a complete envelope.

Parser availability is checked against committed
`lib/value-probe.js` at `fc0960688985cdc64a6da2fb41517c36e676e6df`:
all seven retained example specs parse, including the16-field tuple. This only
tests syntax in Node, without arming instrumentation. The inspected facility
has main-instance unordered histograms and 16 slots shared with counts; it
does not provide immutable call pairing or cross-thread order. The ordered
primitive is another worker's active task: it was neither duplicated nor
altered, and no completion/coverage guarantee for it is assumed here. A future
observer must set a finite event/byte cap, report all suppression, and verify
the ordered implementation and cooperative/worker coverage before absence or
publication conclusions. Runtime ordering remains unavailable in this evidence.

## Evidence closure

`input-pins.json`, predecessor/new anchor checks, `font-checks.json`, decoder
controls, parser checks and bounded listings support this delta. Early exploratory
reads preceded the inspector's pins; exact media identities and used anchors
were then checked and inputs reread. Source recovery uses the recorded Git head
and relevant binary diff; own new-note patch and publication receipts are retained.
No shared code changed, so no build/game tests were run. All evidence stays below
10MB with free `/home` above6GB; artifact size/hash/containment verification
precedes `result.json`, written last. No registered candidate association or
gameplay-success claim is made. Box ID/state/expiry/create/delete/stop receipt
are all null. H3 remains the next gameplay priority. Ownership and the sole board
watcher are released before this single-task worker stops.
