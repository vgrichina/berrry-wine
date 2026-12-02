# Dungeon Keeper original objective panel text consumer — 2026-12-02

The original display buffer is the text field of a packed panel item whose draw
callback is **PE guest VA `0x4b85d0`**. Staging the string does not execute this
callback. The earliest panel-specific draw gate found is the parent menu's state
byte equalling 2; item allocation/draw flags and callback bit 3 follow. A further
concrete silent suppression is **`[0x51b514] == 0`**, the selected font pointer:
`0x4cee40` then returns 1 without laying out or rasterizing text. None of these
draw-time states was measured in the retained route. Root cause remains unknown;
this is no renderer-defect or gameplay-success claim.

This is emulator compatibility engineering: original executable inspection is
used only to determine the guest APIs, drawing and publication behavior the
emulator must support. No guest execution, writes, forced calls, input variants,
build, replay, snapshot, profiling, timing, downloads or boxes occurred here.

## Boundary and original identity

Accepted unchanged-route evidence from
`20261202-dungeon-keeper-objective-live-probes`: turn 45, matching turn-40
condition true, command 44/index 1, exact original 244-byte objective plus NUL in
slot `0x524268`, handoff `0x6e49dd` and display `0x6e51dd` at capture 288.
That worker personally viewed the empty bottom panel; unchanged
`bottomOrange262 > 3000` failed. This worker reviewed its retained observations
and logs, without making another visual/runtime observation. Evaluator/script
mapping is inherited from the evaluator-static and tutorial-trigger-static notes,
not repeated or upgraded to drawing evidence.

Original media is the installed output of the demo's `KDDATA.EXE` installer,
registered under `test/binaries/win98-games-a-d/Dungeon Keeper Demo-SWonly/installed/`,
not the alternate unpacked copy. Recovery is documented in
[dungeon-keeper-demo.md](dungeon-keeper-demo.md); no media was copied here.

| Original input | Bytes | SHA-256 |
|---|---:|---|
| `KEEPER95.EXE` | 1389056 | `4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84` |
| `LEVELS/MAP00001.TXT` | 10058 | `f0659295f78d8c3a79194f0b464058abd8ca87f1fc68be12e58a01aed8287556` |
| `DATA/FONT2-0.DAT` | 8642 | `d197053a50d393c6afd32fec633e8fda089ee55dc1d2a9d89f822a2255648e4e` |
| `DATA/FONT2-0.TAB` | 1338 | `517dfe0c7aa8ac25323ff303b49c2ccf0791f978fdbb422af5b048ecdcf57549` |
| `DATA/FONT2-1.DAT` | 23364 | `9a7893cf9cd3d388f224dc8c1e4600067844a1a5e9c205fc3a69d62f41c34694` |
| `DATA/FONT2-1.TAB` | 1338 | `5f7e50efc850904e6ed3c8b0f45930c62fc2f25bf31432f5865a5a1aae3dec3f` |

Every hexadecimal code/data address below is an **original PE guest VA**, never
a WASM offset. Preferred image base is `0x400000`, matching the retained live
route. File mapping is `.text: VA-0x400c00`, `.data: VA-0x401c00` for raw-backed
ranges. The rasterizer at `0x783c10` is original raw-backed **CSEG** code:
CSEG starts at guest `0x772000`, file offset `1186304`, raw size `97792`.
The PE object/buffer was never serialized; retained outputs contain bounded
excerpts, selected xref hits, identities and authored controls only.

## Panel descriptor, state and callback

The display-buffer xref list contains three packed data references, not direct
calls: `0x50d97d`, `0x50da22`, `0x50da59`. The first belongs to the 55-byte item
at `0x50d950`: field `+0x21` is `0x4b85d0`, field `+0x2d` is `0x6e51dd`.
Its geometry is x/y 4/4 (with positioning sentinel fields 999), width 400,
height 78. The two later references belong to scroll-button items with callback
`0x4b81e0`; they are not the glyph consumer. Unaligned bytes at `0x50d96d`
encode width/height, not a pointer to `0x4e0190`.

Menu descriptor `0x50ac10` has id `0x10`, item-list pointer `0x50d950`, size
480×86, draw callback `0x4be250`, initializer `0x4b5b70`.
`[0x50a9b0]` points at it. Menu creation `0x4b7150` uses eight runtime menu
records at `0x6fc9e0`, stride 32. Item creation `0x4b77c0` uses 86 runtime items
at `0x6fb630`, stride 57; it copies packed callback `+0x21` to runtime `+0x13`
and text `+0x2d` to runtime `+0x33`. It sets bits 0, 3 and 2, and associates
runtime item `+3` with the parent menu slot (`menu+0x14`). Creation is not
established merely by a nonempty display buffer.

`0x4b7a50` selects `[0x5521f4]` into font global `[0x51b514]`, then visits
active menus. Runtime menu `+1` and `+0x1d` must be nonzero. After the menu's
own callback, **`0x4b7bf2: 3c02` / `0x4b7bf4: 7509`** requires state 2 before
`0x4b7bf7: e834020000` calls item drawing `0x4b7e30`. Panel callback
`0x4be250` handles opening/closing state and background placement; it compares
`[0x6dfba5]` to original double 12 at `0x4f42c8` and can set state 2.
Animation/state progression is a live unknown, not a proven failure.

Both item-draw passes require nonnull callback, flag bits 2 and 0, and matching
parent slot. The passes partition ordinary inactive versus active item state
(`+1`, `+2`), with type-4/special-callback exceptions. Their indirect calls are
`0x4b7e87: ffd2` and `0x4b7ee3: ffd0`.

At `0x4b85d0` the item argument is `[esp+4]`; after three pushes EDI holds it.
The following exact instructions establish the immediate guards:

| PE guest VA | Bytes | Effect |
|---|---|---|
| `0x4b85d7` | `8b4733` | Load runtime item text pointer |
| `0x4b85dc` | `f6c108` | Test item flag bit 3 |
| `0x4b85df` | `0f844f020000` | Clear bit skips to return `0x4b8834` |
| `0x4b85e5` | `85c0` | Test text pointer |
| `0x4b85e7` | `0f8430020000` | Null pointer takes diagnostic/return path |
| `0x4b8652` | `e829650100` | Set panel text clipping via `0x4ceb80` |
| `0x4b8680` | `e83ba10000` | Compute uncached string height via `0x4c27c0` |
| `0x4b8763` | `e8d8660100` | Call text layout `0x4cee40` |

The callback formats the string into `0x593c28`, clears draw flag `0x40`, sets
horizontal centering bit `0x100`, and derives clipping from runtime coordinates
`+0x1d/+0x1f`, dimensions `+0x25/+0x27` and scale u16 `[0x592c18]`.
Text-relative `+0x405` caches height, `+0x400` holds vertical offset, `+0x404`
is scroll mode, `+0x409` stores panel height. Short text is vertically centered;
long text follows scrolling/clamping logic. The callback restores full clipping
and prior draw flags afterward. Live scale, geometry, cache and clipping were
not captured by the staging probes.

## Font, glyphs and raster destination

The clearest missing-resource predicate is exact and silent:

```text
PE guest 0x4cee43  833d14b5510000  cmp dword [0x51b514],0
PE guest 0x4cee4e  0f841f080000    jz 0x4cf673
PE guest 0x4cf673  b801000000      mov eax,1   ; epilogue/return follows
```

This is a concrete way to have staged nonempty text and no glyph drawing,
while receiving success. It does **not** establish that the font was null.
Resource descriptors at `0x4fc7b0` (`data\font2-0.tab`) and `0x4fc8e4`
(`data\font2-1.tab`) both name destination pointer `0x5521f4` at descriptor
offset `+0x1c`. Which font selection/fixups survive to drawing is unobserved.

The retained live stdout already records successful **full reads** at batch 69:
font2-0 DAT `0x21c2` bytes to guest `0xb2ed54`, TAB `0x53a` bytes to guest
`0xc1a834` (lines 340, 353). Files being absent is therefore unsupported.
Reading them does not prove the selected global or each sprite pointer is valid.

Layout temporarily replaces raster clipping `0x761350/354/358/35c` and pixel
pointer `0x761338` from text clipping `0x7614b8/bc/c0/c4/c8`; logical wrap width
is `0x7614d8`. NUL/empty text also suppresses glyphs. The line routine
`0x4cf690` uses six-byte font entries: `font + 6*character - 186`, data pointer
at +0, width/height bytes +4/+5. For initial objective character `M` (77),
the on-disk TAB entry at offset 276 is `cc060000060b` (font2-0, 6×11) or
`9f1100000c16` (font2-1, 12×22). These are unfixed data offsets, not live
guest pointers; the disk entry is nonempty in both fonts.

`0x4cf6bd: f6058813760040` selects tinted versus ordinary sprite drawing.
Calls are `0x4cf6d9: e8d2410000` → `0x4d38b0` and
`0x4cf6e6: e825452b00` → `0x783c10`. The panel clears bit `0x40`, so the
ordinary branch is the nominal path for this plain ASCII objective.

Ordinary rasterizer `0x783c10` rejects zero glyph width/height at
`0x783c25: 0f84e24b0000` and `0x783c30: 0f84d74b0000`, and rejects rows or
columns outside clipping. It decodes signed RLE runs (negative transparent,
positive pixel spans). Unflipped destination adds framebuffer base at
`0x783d73: 03152c137600`; pitch is `[0x761348]`. One one-pixel write arm is
`0x783dd0: 8a06` / `0x783dd2: 8802` (load source byte, store destination byte).
There are other span/flip arms: absence of this particular instruction alone
would not prove no rasterization. No pixel write or live glyph pointer is proven.

## Publication boundary and current emulator source

Screen object `[0x51b5ec]` uses original vtable `0x4f4420`:
`+0x1c → 0x4d6020` lock, `+0x20 → 0x4d6110` unlock,
`+0x2c → 0x4d6630` publish. A statically visible frame path locks via
`0x4ce670`, checks success, calls `0x4b7a50`, then
`0x44331c: e88fb30800` unlocks via `0x4ce6b0` and
`0x443321: e83ab40800` publishes via `0x4ce760`.
Another caller of menu drawing is `0x45edb5`; this note does not assert which
caller/frame path executed during capture 288.

Lock selects surface fields according to screen-object flags and calls
DirectDraw Lock at `0x4d6095: ff5064`, installing descriptor pixel pointer and
pitch into `[0x76132c]` / `[0x761348]` on success. Unlock calls COM slot `+0x80`
at `0x4d616f: ff9080000000` and clears framebuffer/clip pointers afterward.
Publication wrapper requires a screen object and a successful `0x4d0300`
guard. `0x4d6630` additionally requires object flag bit 1 (`0x2`), chooses
blit/flip paths by other flags, and checks HRESULTs. Concrete calls include
Flip `0x4d66f4: ff502c` and BltFast `0x4d67c7: ff501c`.
Reaching the text callback or a raster store does not prove successful publication
of that same surface, palette or panel rectangle.

Current `src/09a8-handlers-directx.wat` confirms the relevant distinction:
Unlock tracks CPU writes and presents primary surfaces; backbuffer unlock alone
does not establish presentation. Flip reaches `$dx_present` through its surface
validation/copy path. `$dx_present` uses the canonical DIB and host
surface attach/upload (or window-surface path), with additional guards including
the scroll-hold condition. `lib/renderer.js` subsequently composes presented
surfaces and overlays. These are source-level paths, not evidence that any
particular guard fired here. Relevant current-source pins and dirty diff are
retained; no shared source was changed.

## ONE smallest next read-only live observation (not executed)

Use the existing value-probe facility at **callback entry `0x4b85d0`**, in the
same unchanged ordinary route, recording only this four-field tuple:

```text
0x4b85d0@[[esp+4]+0x33]|b[[esp+4]]|[0x5521f4]|[0x51b514]
```

Fields are text pointer, item flags, font resource pointer and selected font
pointer. Select rows whose text pointer is `0x6e51dd`. This is one proposed
observation, not a new route, callback invocation or permission to run it here.
Validate original entry bytes `5356578b7c2410` and the actual instrumented guest
instance/thread coverage first; capture the existing value-probe report after
the staged objective is present. `lib/value-probe.js` supports these nested
reads and records hit counts/histograms; authored-memory syntax/evaluation
controls pass. Histograms are unordered and do not prove first-event order.

With valid coverage, no matching entry establishes that staging did not reach
this panel callback in the observed interval (menu/item gates remain candidates).
A matching row with bit 3 clear identifies the immediate callback skip.
A matching row with bit 3 set and selected font zero identifies the downstream
silent font guard, subject to no intervening font change before text layout.
A nonzero selected font leaves glyph data, dimensions, clipping, raster writes
and publication unresolved. It must not be called a renderer failure. This
single minimal discriminator intentionally cannot separate all later raster and
publication failures; doing that requires another authorized observation after
this boundary is established. Staged bytes alone support none of those claims.

## Evidence and validation

Run: `scratch/runs/20261202-dungeon-keeper-objective-panel-text-static/`.
`input-pins.json` pins read docs, relevant current source, retained predecessor
evidence and original media. `byte-anchors.json` verifies 39 exact instruction
anchors plus menu/item/vtable fields. `controls.json` contains seven tiny
authored positive/negative controls (flags, parent state, pointers, glyph extent,
clip intersection), plus positive/negative evaluation of the proposed probe.
They test extracted predicates, not the emulator or live guest state.
`font-entry.json`, resource descriptors, selected xref/disassembly files and
`retained-font-log.txt` support the map above.

Exploratory linear disassembly files contain some mid-instruction starts and
tails into jump tables/data; they are not all executable instruction claims.
Only the verified anchors and boundary-consistent sequences described above are
relied on. Xref hits are byte-pattern leads, not proof of execution. A local
output-cap exception during broad font-store extraction was refined to a bounded
hit list; no automatic-review rejection occurred.

Only this note is committed. Evidence stays ignored, under 10 MB, with free disk
over 6 GB. No code change means no build/runtime tests were appropriate or
authorized. Publication receipts and own-note patch are retained; `result.json`
is written last. There is no matching registered candidate, so `candidateId` is
null and this standalone investigation is not attached to an unrelated card.
Box id/state/expiry/create/delete/stop receipt are all null. Ownership is released
on the board after evidence sealing; this worker then stops.
