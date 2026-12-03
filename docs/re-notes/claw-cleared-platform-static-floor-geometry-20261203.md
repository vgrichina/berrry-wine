# Captain Claw: retained platform static correspondence, 2026-12-03

**The shaft floor cannot yet be assigned to `clear2198.png` with verified
map-camera correspondence.** A strong La Roca landmark candidate exists,
but the missing datum is the **Action-plane world-to-screen camera origin
(x,y) for that retained frame**, including viewport/render offset. An
equivalent substitute is one identified stationary tile's world row/column
and exact screen tile origin in that frame. This concerns the historical
frame, not current player coordinates. No new game run occurred.

This read-only original-asset analysis supports Windows 98 emulator gameplay
compatibility and ordinary input planning. It establishes no new progression,
runtime collision, enemy death, safe landing or completion. Both traversal
preparations, including later `8d69a387`, failed admission; neither added play.
Run: `scratch/runs/20261203-claw-cleared-platform-static-floor-geometry/`.

## Observed landmarks and bounded candidates

I personally viewed the retained encounter-consequence `clear2198.png`.
Claw stands near screen x330, feet y300. The platform begins near x154;
its surface is around y282–310. A small crate is beside Claw, two crates
are stacked near x450–502, and two staggered coin columns around x98/118
descend to the bottom of the view. There is an overhead platform and a
candelabrum near x418. HP75/lives2/ammo10/score24900 are historical observations.
The landing below the shaft is outside the frame.

The most suggestive original records are:

| Landmark candidate | Original position | Decoded WWD byte interval (half-open) |
| --- | --- | --- |
| BackStackedCrates ID3512 | (3025,4437) | [297488,297801) |
| FrontStackedCrates ID3532 | (3147,4456) | [323333,323647) |
| Little puddle ID3317 | (2901,4463) | [189284,189595) |
| Torchstand ID3294 | (3095,4390) | [227133,227447) |
| Coin ID3578 | (2774,4455) | [267890,268211) |
| Coin ID3592 | (2794,4489) | [272384,272705) |

The crate separation is (122,19), compatible with the visible horizontal
spacing and different stack heights; the authored coin columns are 20 pixels
apart, matching the staggered shaft appearance. Nearby authored coins in
these columns extend down to y5031/5001. These are candidate asset locations,
not an observation that Claw or the camera occupies any corresponding world
coordinate. Sprite origins, stack expansion and animation frame offsets were
not decoded; object positions cannot be equated to visible centers or feet.

A bounded comparison of the 28 authored `*StackedCrates` records in this map
finds four pairs with horizontal separation 115–130 pixels and vertical
separation at most 25 pixels: IDs3512/3532, 3521/3522, 3514/3517 and
3513/3516. The latter three remain crate-spacing alternatives only, not
claimed complete scene matches. Their positions are respectively
(4115,4373)/(4244,4372), (2692,4118)/(2815,4118), and
(2651,4119)/(2773,4118). The threshold is an explicit visual heuristic,
not an exhaustive image matcher. The combined crate/puddle/coin/torchstand
candidate is stronger, but this inspection does not prove uniqueness.

Accordingly no collision rows/columns are assigned beneath the observed
shaft. The first-Officer corridor geometry is not repeated. The smallest
useful future inspection is passive: obtain the retained frame's camera
origin or one stationary tile correspondence. No input segment is justified
by this static result. If a separately authorized ordinary continuation is
used later, the prior prepared Left4/release/settle2/capture segment still
requires a fresh matching 2198 view and inspection; it is not a descent plan.
Authored terrain alone would also leave dynamic crates, enemies, collision
initializers, movement state and hazards unresolved.

## Source identity and byte checks

The installed REZ was read in place only: 16,414,408 bytes, SHA-256
`7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c`.
Installed EXE and Miles DLL match the maintained gameplay-test hashes
`16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`
and `cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85`.
All three and the retained image were hash-read back unchanged.

The documented `/LEVEL1/WORLDS/DEMO.WWD` slice is REZ
**[7076709,7089691)**, 12,982 bytes, SHA-256
`6def736462f45ad2519734177248c33c544fe6e05f93d5c4bc89f3b37f7b91de`.
No other map was opened. Header fields at 0/732/736/740 assert
1524/3/1524/340843. Bounded zlib inflation (400,000-byte cap) yields
358,771 bytes; prepending the unchanged 1524-byte header yields a
360,295-byte decoded address space. Every interval above is in that decoded
space, **not an independently seekable compressed REZ offset**.

Action header assertions identify the name at 1700, dimensions384×96 at
1780/1784, object count561 at1812 and object start163302 at1824.
All 561 fixed284-byte plus four-length string records stay bounded and end
exactly at340843. The documented ID3429 anchor at[183318,183622),
position(1556,4732), also matches. `inspection.json` retains selected record
header hex, lengths/intervals and source pins; no binary assets are retained.

The historical `20261127-claw-object-route-root/probe.cjs` and `validate.cjs`
are **missing locally**. The surviving `20261202-captain-claw/inspect.cjs`
checks map hash/header identity but is not that decoder. The owned scratch
`inspect.cjs` reconstructs only the documented bounded object layout and
known anchors. Its checks passed; this does not reproduce the historical
13-check malformed-input qualification or validate image anchoring. No
external source, download, controller, watcher or guest code was invoked.

Only this note is published. Exact Git identity, owned note patch, static
check report and hash readbacks remain in the ignored run, below1MB;
`result.json` is written last. No source/test edits, build, emulator, browser,
WASM, replay, timing, guest write, patch, forced call, cleanup mutation or
worker was used. Sampled disk stayed above6GB; intervals between samples are
unproved. No processes, locks or slots are retained. Boat box ID/state/expiry/
creation/deletion/stop receipt are all null.
