# Original Civ II Win16 TUTORIAL.SAV: starting unit roster

**The original save contains exactly one unit for the saved player: unit index
1, a Settler at internal map coordinates (35, 47), owner slot 5 (Abe Lincoln).
There are four saved unit records in total; the other three belong to slots
1, 6 and 7. There is no additional player military unit in this starting save.**
This establishes saved data, not the unobserved unit queue after founding
Washington. It does not establish that founding consumed the last eligible unit,
that no new unit appeared later, or that the observed Viewing Pieces state was
an emulator defect.

Run: `20261203-civ2-win16-original-tutorial-unit-roster-static`, 2026-12-03 UTC.
Read-only disassembly/data-format compatibility engineering for Wine Assembly's
emulation of this original Windows guest. No game/browser/WASM/build/test route,
replay, timings, Wine reference, Boat, download, media/module/snapshot copy,
guest write, patch, forced call, controller/watcher or worker was executed.
Only small static JS checks ran. The earlier
[entry](civ2-win16-tutorial-entry-static-20261202.md),
[readiness](civ2-win16-viewing-pieces-readiness-static-20261203.md) and
[unexecuted Move Pieces continuation](civ2-win16-visible-move-pieces-consequence-20261203.md)
remain separate evidence; command tables, Return delivery and prompt predicates
were not reanalyzed here.

## Originals and address convention

All media references are files in place under
`test/binaries/candidates/civilization-2-win16/cd/CIV2/`:

| Original | Size / SHA-256 |
| --- | --- |
| CIV2.EXE | 1,741,824 bytes; `c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f` |
| TUTORIAL.SAV | 69,749 bytes; `21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49` |
| TUTORIAL.TXT | `4e126db8587d08895222569f265955ee979a578d3f4a126bef5fdcd900838aea` |
| RULES.TXT | `1d05b27e8f8fbd93d7227eef0cfacd75302c0685cdcbeedb0dc6170b32307dfa` |

Primary data sources are [TUTORIAL.SAV](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/TUTORIAL.SAV),
[CIV2.EXE](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE),
[RULES.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/RULES.TXT:345)
and [TUTORIAL.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/TUTORIAL.TXT:19).
The derived [roster](../../scratch/runs/20261203-civ2-win16-original-tutorial-unit-roster-static/roster.json)
and [decisive listing](../../scratch/runs/20261203-civ2-win16-original-tutorial-unit-roster-static/decisive-spans.asm.txt)
retain the bounded evidence. These are local identity pins, not external authenticity claims. Addresses below
are original **NE segment number:hex offset**, not runtime selectors or emulator
memory bases. File offsets are hexadecimal. `check.cjs` uses the existing
`tools/ne-dump.js` parser and `tools/disasm.js` bounded 16-bit decoder, expanding
NE fixup chains before annotating calls and segment operands. For example,
the FAR call operand at `4:0c7c` relocates to `1:38fa`, and the pushed selector
operand at `4:0c76` relocates to segment 77. Raw `0000:ffff` placeholders are
never interpreted as actual call targets. Segment file positions, exact span
hashes, instruction bytes and relocation assertions are in `static-checks.json`;
reviewed listings are in `decisive-spans.asm.txt` in the owned run directory.

## Loader-derived section boundary

The saved-game selection routine calls `4:09ce` at `4:1ba2` (span
`4:1b9b–1bb9`, end exclusive). That routine opens in `rb` mode (`4:0a28–0a40`,
DGROUP/segment 157 string `0244`), checks the signature, reads the version and
then restores the blocks below. The common block reader `1:38fa–3999` computes
element-size × count, reads bytes through `1:37e0–38fa`, and returns completed
elements; these calls use one element whose size is the indicated byte length.
No decompression or record rearrangement intervenes before the unit read.

`55:1d4a–1db3` reads through NUL and discards one further byte. Here the exact
prefix is `43 49 56 49 4c 49 5a 45 00 1a 27 00`: `CIVILIZE`, NUL, `1a`, then
version word `0027` at file `000a`. Version 39 takes the current-format branch
at `4:0aa7–0ad0`; the version-38 conversion branch is not selected.

| File start | Bytes | Restored block / original instructions |
| --- | --- | --- |
| `000c` | `013c` | Header → `78:8b66`; `4:0ad5–0af5` |
| `0148` | `0790` | Player-name storage → `78:5400`; `4:0af5–0b15` |
| `08d8` | `2ba0` | Player data → `78:5fc6`; `4:0b15–0b35` |
| `3478` | `000e` | Map header → `80:0000`; `9:08c3–08ec,095a–0978` |
| `3486` | `6d60` | Seven map planes, each 4000 bytes; `9:097c–09bb` |
| `a1e6` | `5dc0` | 4000 × six-byte map cells; `9:09bb–09f2` |
| `ffa6` | `01f4` | First coarse map, 25 × 20 bytes; `4:0bbf–0bf9` |
| `1019a` | `01f4` | Second coarse map; `4:0bf9–0c33` |
| `1038e` | `0400` | Fixed block → `77:07be`; `4:0c33–0c53` |
| **`1078e`** | **`0068`** | **Four × `001a` unit records → `77:10b0`; `4:0c53–0c8a`** |
| `107f6` | `0150` | Following four × `0054` city records; `4:0c8a–0cc1` |

This is arithmetic from the reader, not a byte-pattern search. In particular,
`4:0ba8–0bb5` calls `9:08b1` with third argument **zero**. Thus `9:08ec`
bypasses the two optional `002a` blocks and `9:097c–09bb` reads seven planes
(indices 1…7). The map header is
`6400 5000 a00f 0000 2700 1900 1400`: width 100, height 80, 4000 cells.
`9:0014–005c` recomputes coarse dimensions `(dimension+3)>>2` = 25 × 20 and
cell count `(width/2)*height` = 4000. The saved coarse dimensions agree.

Header word `78:8b94` maps to file `003a` (`000c + 002e`) and is **4**.
At `4:0c6d–0c7b` the loader multiplies it by `001a` and reads exactly `0068`
bytes into `77:10b0`. Header word `8b96`, file `003c`, is 4 and determines the
following city block. No claim about city identities or the remainder of the
save is needed for this boundary proof.

## Owner/type authentication and complete saved unit table

Header bytes `78:8b82` and `78:8b83` map to file `0028` and `0029`; both are
**5**. `4:1341–1354` restores the former to word `92:0000`. Both alternatives
in the eligibility owner comparison therefore select slot 5 for these saved
values (`37:2470–24a9`). The saved selected-index word `78:8b7c`, file `0022`,
is **1**; this is corroboration, not a runtime observation.

The loader's counter reconstruction `4:1257–12a5` compares record `+7` with
each player index, then counts by record `+6`, independently supporting the
owner/type interpretation. `39:01b0–01ea` uses owner-indexed `0574`-byte
player data and, for the custom-name branch, returns
`78:5402 + owner*00f2`. That is file **`0604`** for owner 5, containing
`Abe Lincoln\0`; the original RULES.TXT leader row at line 529 pairs Abe
Lincoln with Americans/American. The player assignment is tied to these loaded
fields, not inferred from a familiar color or map location.

Type byte `+6` indexes `0010`-byte unit-rule entries at `77:0d50`
(`37:00bd–00de`). The original rule reader `5:0770–080b,092e–093b` selects
DGROUP `02b4`, `UNITS`, starts index zero and increments it across the rows.
RULES.TXT line **345**, the first `@UNITS` row, is **Settlers** with domain 0
and base movement 1. This is the type-name source for all four records.

| Index | File offset | Owner | Type | Internal (x,y) | Order byte | Movement spent | Flags word |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | `1078e` | 1 | 0 / Settlers | (15,11) | `1b` | 6 | `0240` |
| **1** | **`107a8`** | **5 / saved player** | **0 / Settlers** | **(35,47)** | **`ff` (-1)** | **0** | **`0200`** |
| 2 | `107c2` | 6 | 0 / Settlers | (52,8) | `ff` (-1) | 0 | `0000` |
| 3 | `107dc` | 7 | 0 / Settlers | (45,57) | `ff` (-1) | 0 | `0000` |

The player's complete raw record is:

```text
23002f0000020005000000ff580000ffff00ffffffffffffffff
```

`roster.json` retains all four 26-byte records and decoded fields, not copies
of media. There are no out-of-range/deleted-coordinate records among these four.
The exhaustive owner filter yields only index 1. Other owners' civilization
names and the symbolic meaning of order `1b` are unnecessary and not guessed.

## Starting eligibility facts and the post-city limit

The field uses are exact: signed coordinate words at `+0/+2`
(`37:2414–2470`); owner byte `+7` (`2470–24a9`); signed order byte `+0f`
(`24a9–24d3`); movement-spent byte `+8` (`37:02d1–02e4`). The first candidate
pass additionally tests byte `+5 & 40` (`37:2621–2635`). The flag word `0200`
therefore does **not** set that exclusion bit. No broader flag/order names are
assigned here.

For saved index 1, bounds pass (`1 < 4`, `0≤35<100`, `0≤47<80`), owner matches
both saved owner-selection alternatives, and order `ff` is neither excluded
value 2 nor 3. Damage byte `+0a` is zero. `37:00ab–02ba` starts with the unit
rule's movement byte, takes the naval bonuses only for domain 2, and applies
damage scaling only for nonzero `+0a`; both modifiers are bypassed here.
`5:0091–00c8` loads the first `@COSMIC` value into `78:8f0a`; RULES.TXT line
21 supplies road multiplier **3**. `5:07e7–080b` multiplies base movement by
that value when constructing rule byte `+6`. Consequently, with these original
rules applied to these saved fields, `37:02ba–0316` gives remaining movement
`max(0, 1*3 - 0) = 3` internal points and `37:23f0` accepts the record.
This is a static predicate evaluation, not a live Moves display or successful
selection/turn observation.

The save therefore supplies one founding Settler and no second player unit to
explain a later queue. TUTORIAL.TXT `@BUILDCITY` (lines 19–26) describes the
ordinary founding action; `@FIRSTPRODUCT` (28–39) says cities can build
additional units, and `@FIRSTUNIT1` (51–59) describes a later first military
unit. Those resources do not prove which events have occurred in a live run.
The missing link after Washington is **live post-founding state**: whether
index 1 was removed/changed, the resulting unit count/ownership/eligibility and
selection, any subsequently created unit, and pending readiness state. The
starting record cannot establish any of those changes. The existing bounded
View → Move Pieces observation remains the actionable next UI investigation;
this note neither repeats it nor prescribes forced calls or guest writes.

## Validation and publication

Reproduce the static checks with
`node scratch/runs/20261203-civ2-win16-original-tutorial-unit-roster-static/check.cjs`.
It checks the pinned EXE/save, 33 exact byte spans, eight expanded NE fixups,
section arithmetic, all four records, the owner filter and original rules.
An initial local assertion used `2625` instead of instruction start `262b`;
the retained listing corrected the assertion before the final passing check.
Exploratory excerpts include some deliberately bounded starts within preceding
instructions; conclusions use the aligned decisive listing and byte assertions.
No execution of the original program or emulator is part of validation.

`read-pins.json` identifies originals, guidance, prior notes and decoder sources;
original/source hash readbacks are checked at closure. Git HEAD plus
`relevant.diff` records relevant tracked differences; `own-note.patch` and the
publication receipt recover this note. Only this note is committed and published
with immediate strict-SSH pull/push; no production/test or foreign WIP edit.
Documentation-only work requires no build. The run's artifact containment and
hashes are checked separately from pre-existing repository-wide evidence errors.
Own evidence is below 1 MB; discrete actual `/home` free-space samples remain
above 6,000,000,000 bytes (not a continuous global storage guarantee).
`result.json` is written last. No owned background process, lock, emulator slot
or temporary directory was created. Box ID/state/expiry/create/delete/stop
receipt are all null. No automatic-review rejection occurred. Ownership is
released after final readbacks and this single task stops.
