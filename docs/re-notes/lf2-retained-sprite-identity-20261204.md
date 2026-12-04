# LF2 retained sprite identity, 2026-12-04

**DISPLAYED_FAMILIES_MATCHED; LIVE_OBJECT_IDS/COLLISION UNKNOWN.** In the
retained depth-route `opening-after.png`, the fighter directly above **tag 2
matches Deep standing frame 1 / picture 1**, and the blue fighter above **Com
matches John walking frame 6 / picture 5**. These are exact installed sprite
matches, not merely colour/weapon recognition. The older
[route appearance labels](lf2-next-combat-route-20261204.md) (Template/Deep)
are contradicted by these pixels. Template's inspected sheet is outline art;
Deep has the yellow shirt/sword, John the blue clothes/staff.

This is original guest-game rendering/input compatibility inside Wine Assembly,
not real input capture or security research. Originals, prior evidence and
production stayed read only. No game/emulator/WASM/browser, snapshot parsing,
disassembly, acquisition/download, build, timed route, benchmark, box or worker
ran. Only this note is committed; the canonical LF2 note is foreign WIP.

Evidence: `scratch/runs/20261204-lf2-retained-sprite-identity/`.
`compare.cjs` is a finite independently rerunnable check from the checkout root:
`node scratch/runs/20261204-lf2-retained-sprite-identity/compare.cjs`.
It uses installed ImageMagick 6.9.12-98 and existing pngjs, with no dependencies
added. `inputs.json` pins all nine compared inputs. Existing fixture recovery
is [the original-installer recipe](lf2-fixture-recipe-20261202.md); nothing was
recovered here. Sheet hashes are observed identities, not new authenticity pins.

## Viewed inputs and bounded comparison

I personally viewed **one full 800×600 retained arena capture**, including all
HUD/tags: `scratch/runs/20261204-lf2-depth-aligned-contact/opening-after.png`,
batch 1139. Its SHA-256 is
`0d22650ba97f862e4aea40e35258c29c5b2691eb8c269d2e359160134474b801`.
Tag 2 is below the standing yellow fighter; Com is below the blue fighter;
tag 3 is prone to the left. The role assignment uses those visible labels,
not the order of the pixel-search results or a menu comment.

I personally viewed decoded previews of exactly these **three** installed
sheets, all directly referenced by indexed standing/walking pictures:

| Family | Installed path (below installed/) | SHA-256 |
| --- | --- | --- |
| Template | `sprite/template1/0.bmp` | `d05f109178d5124ae16fb0014dd6d8b88524b36e623187b5c6d0ffedad68ed4b` |
| Deep | `sprite/sys/deep_0.bmp` | `ca315759f044fc01e0b32bd344ac17ebe116257a37784984eaaa4ca8fa72666f` |
| John | `sprite/sys/john_0.bmp` | `737c5a190f11b84b197a027f8278fb059645d512e2268d1f222bfaa24f2d3df0` |

The image viewer did not accept BMP directly; the already-installed normal
ImageMagick decoder produced temporary PNG previews. Those previews were retired
after inspection; no media copy/dump is retained or committed. Reproduction
decodes directly to memory. Only the encrypted header window [123,380) of each
.dat was decoded to verify its `file(0-69)` sheet declaration (79×79 cells,
10 columns, 7 rows). No frame decoding was repeated: all frame IDs, pictures,
centers and rectangles come from the prior **49-frame**
[declaration evidence](lf2-original-attack-contact-contract-20261204.md),
`declarations.json` SHA-256
`1278c02940e17e565fb29630754c31724faf2af47cbe4f4cf047ebf0e127b9a4`.
The three .dat hashes match that evidence; the index still has only
Template/Deep/John and matches its documented reduced-index hash.

Comparison preserves the source 8-bit BMP palette RGB values. It assumes a
79×79 cell on an 80px grid, native **1:1 scale**, black as transparent and
green grid excluded. Both horizontal orientations (`x` and `78-x`) were tested;
there was no tinting, palette fitting, resampling, rotation or colour tolerance
in the final exact counts. Screenshot RGB is compared directly, without alpha
or a 16-bit quantization model. Transparency/background pixels are not scored;
the result does not establish the engine's complete colorkey rule.

The check searches only standing 0–3 / walking 5–8 of the three families,
both orientations. Cell-origin search windows are inclusive:
tag-2 neighbourhood x260..340/y380..430; Com x320..390/y365..420.
Sixteen distributed opaque samples with max-channel error ≤8 discover candidates;
every candidate is then compared over **all** nonblack sprite pixels. Any full
exact match must pass that discovery filter. Windows overlap, so the tag-2
neighbourhood also finds the actual John beside it; this does not relabel him.

## Exact witnesses and alternatives

| Visible role | Family / declared frame / picture | Screen cell origin | Orientation | Exact source pixels |
| --- | --- | --- | --- | --- |
| tag 2 | Deep / standing 1 / 1 | (284,400) | unmirrored | **2169 / 2169** |
| blue Com | John / walking 6 / 5 | (331,383) | unmirrored | **1993 / 1993** |

The witnesses span hair/face, clothing and lower body rather than a weapon alone.
Examples are exact `(screen x,y) = RGB` (decimal channels), with local cell
coordinates retained in `comparison.json`:

| Region row | Deep/tag 2 | John/Com |
| --- | --- | --- |
| local y18 | (315,418) = (64,28,1) | (373,401) = (80,33,8) |
| local y30 | (317,430) = (72,40,24) | (372,413) = (80,33,8) |
| local y40 | (318,440) = (216,168,23) | (371,423) = (80,128,86) |
| local y52 | (320,452) = (139,78,11) | (374,435) = (56,72,120) |
| local y68 | (324,468) = (136,120,72) | (370,451) = (136,162,184) |

An independent fixed-placement comparison scores all 24 standing/walk frames
in both orientations, including candidates rejected by the discovery filter.
At tag 2's origin the best Template alternative is 0/575; the best John
alternative is mirrored standing 3, 8/2047. The closest same-family alternative
is Deep standing 2, **1773/2172**, so frame 1 is distinguishable.
At Com's origin the best Template alternative is 0/575; the best Deep
alternative is mirrored standing 1, 7/2169. The closest John alternative is
walking 7/picture 6, **824/1892**. All fixed-placement scores are retained.
Only the reported frame/picture per placement reaches 100% in this bounded set.

## Conditional geometry and remaining gap

Using the prior declarations and **assuming** cell origin plus declared center
is the grounded screen anchor, Deep standing 1 gives F=(321,479); John walking
6 gives F=(372,462). Conditional body rectangles, with half-open arithmetic,
are Deep `[305,348)×[418,480)` and John `[359,386)×[398,463)`.
The 51px horizontal / 17px vertical anchor difference is conditional arithmetic,
not a measured depth tolerance, engine collision test or exact screen-foot rule.
John is a walking-picture match, not a standing-picture match; groundedness,
height/depth separation and attack readiness do not follow from these pixels.

For a future **Deep** ordinary attack, do not reuse Template 61 geometry.
Under the same unproved transform, Deep 61's declared damaging itr is
F.x+[-15,28], F.y+[-32,-15]; Deep 62's is F.x+[7,54], F.y+[-47,-21].
Holding these illustrative anchors constant would place their horizontal spans
at [306,349] and [328,375], versus the current John walking body [359,386].
This illustrates why the two attack pictures differ; it does not predict a hit,
prove input-to-frame selection, authorize a route or freeze a moving opponent.
Mirrored projections, inclusive edges, engine pivot/rounding, injury eligibility,
depth defaults, team filtering, cadence and actual future poses remain unknown.
The arbitrary **48/12 foot gate is not a hitbox** and gains no collision meaning.

The display-family/frame gap is narrowed for this **one retained image**.
It does not prove a live object address, selected process/object ID, which
object supplied a surface, or the absence of shared/aliased art outside the
three indexed families and inspected pictures. The screenshot's tag 2 plus
the retained route labels support calling this displayed fighter P2; no process
binding or selection-screen witness was manufactured. Other retained captures
were not inspected or automatically attributed in this task.

A future original capture should retain the full named character-selection
screen binding P2 and Com slots, then the uninterrupted full HUD/tag arena
view showing those same fighters. Immediately before an ordinary attack it
must resolve both living fighters, posture/orientation and lane geometry;
afterward it must retain attack/reaction/health evidence. A selected object ID
or live-frame claim needs its own independent witness. No new capture, speculative
source fix or larger search was attempted here. Damage, KO, input delivery,
collision rules and runtime defect remain **UNKNOWN**.

The scoped check passed; nine input hashes were rechecked unchanged. Git
revision/relevant foreign documentation diff and the owned note/script patches
are retained without source archives. No source/tracked tests changed; no build
was needed. Preview fixtures and the board watcher were retired. No remote box:
ID/state/expiry/create/stop receipt are **null**. The previously rejected
deletion was untouched and not retried. `result.json` is written last.
