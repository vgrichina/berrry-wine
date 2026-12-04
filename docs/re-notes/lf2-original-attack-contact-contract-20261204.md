# LF2 original attack/contact declarations, 2026-12-04

**DECLARATIONS_CHECKED; IDENTITY/COLLISION/CADENCE UNKNOWN.** This is original
Windows guest-game input/rendering compatibility inside Wine Assembly.
Inspecting installed original data learns what the emulator must implement;
it is not security research or real input capture. No emulator, WASM, game,
browser, download, build, benchmark or worker ran. No executable function was
inspected, and no live object address was inferred. Originals, production,
media and prior evidence stayed read only.

Evidence: `scratch/runs/20261204-lf2-original-attack-contact-contract/`.
`declarations.json` retains only 49 standing/walking/punch-family frames with
raw text, parsed fields, decoded line numbers and exact encrypted-file byte
spans. `check.cjs` regenerates it from installed originals with **168 finite
assertions and six negative controls PASS**. `identities.json` pins the scoped
inputs; `selection-gap.json` bounds the identity search. No retained images or
media were copied. Data declarations below are conditional on fighter identity.

## Original inputs and exact identity gap

The installed reduced `data/data.txt` declares only type-0 IDs **0 Template,
1 Deep, 2 John**, SHA-256
`50ac07f9d1615771d5fc3e4eaec2b4938ae2e30ac4ce852420ef36074ff43bbc`.
The original installer and installed EXE match the existing SHA-256 pins
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819` and
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Recovery is [the existing original-installer recipe](lf2-fixture-recipe-20261202.md);
no acquisition or installer execution occurred here. Individual .dat hashes
below are observed retained identities, not new independent authenticity pins.

All data paths are beneath
`test/binaries/candidates/little-fighter-2-installer/installed/`:

| File | SHA-256 |
| --- | --- |
| `data/template.dat` | `356648080e31f6247ef41fe0c2237e3fe917bd9227ae2b5e42544929a5a9f1de` |
| `data/deep.dat` | `e73cc8d72e8839a743eb380c4e5f533dfb944dcdc0413340bc399b8f56f9c718` |
| `data/john.dat` | `bb92063c8b7d6c15d6507aff67411f6e3819843e38701264bb7d0d5d4e28a0c5` |

Decode uses the [canonical LF2 recipe](little-fighter-2.md): skip **123 bytes**,
then `(encoded[i+123] - key[i % key.length]) & 255`, ASCII key
`odBearBecauseHeIsVeryGoodSiuHungIsAGo`. Byte-for-byte re-encoding, expected
names/rectangles/transitions and wrong-offset/wrong-key controls pass. Only
standing 0–3, walking 5–8, punch 60/65 chains and the adjacent super_punch 70
chain were inspected in detail. Jump/run/dash attacks, projectiles, weapons
and special moves are outside scope. The 70 chain is retained as a conditional
ordinary close-attack alternative; its input-selection rule is unproved.

**Controlled fighter UNKNOWN; same blue Com's exact fighter UNKNOWN.** The
bounded inventory covers the clean-record, current-contact-checkpoint,
short-lane-alignment and depth-aligned-contact runs. Their named PNGs are arena
frames; no named fighter-selection capture is retained there. Acquisition
`menu-input.txt` confirms join/fighter/team pulses, requesting CPU fighter/team
selection without recording selected object IDs. The maintained candidate
route's comments do not prove which fighter a particular pulse selected.

I viewed the depth run's full `opening-after.png`: standing tag 2 and the blue
sword-bearing Com are visually distinct; tag 3 is prone. This establishes scene
roles, not original object IDs. The earlier [route note](lf2-next-combat-route-20261204.md)
calls their appearances Template/Deep; that remains a hypothesis, not a proven
selection mapping. No snapshot memory, live pointer, sprite inference or new
runtime substitutes for the missing selection witness. Results below cover at
most the three indexed fighters and stop at this gap.

## Declared rectangles and frame chains

Notation: rectangles are `(x,y,w,h)` exactly as declared, **not screen-foot
distances**. `c` is `(centerx,centery)`. All selected body rectangles are kind 0.
Standing 0–3 share body `(21,18,43,62)` and centery 79. Their centerx values
are Template `39,38,39,39`, Deep `37,37,37,37`, John `39,39,39,39`.
Their waits are respectively `3,3,3,3`, `4,4,4,4`, `6,5,5,6`;
all declare next `1,2,3,999` and state 0.

Walking 5–8 all declare state 1, wait 3, next 999. Each has a kind-1 interaction
`(40,16,25,65)`, `catchingact:120 120`, `caughtact:130 130`, with no injury.
This must not be counted as a declared damaging kind-0 strike.

| Fighter | Walking c, frames 5 / 6 / 7 / 8 | Walking body, same order |
| --- | --- | --- |
| Template | `(39,79)` throughout | `(28,15,27,65)` throughout |
| Deep | `(28,78)` / `(31,79)` / `(28,79)` / `(26,78)` | `(9,11,32,69)` / `(16,11,29,69)` / `(14,11,26,69)` / `(10,10,29,68)` |
| John | `(39,78)` / `(41,79)` / `(41,79)` / `(42,78)` | `(28,15,27,65)` throughout |

All punch-family frames declare state 3, hit_a 0 and hit_d 0. `hit_a:0` alone
does not identify the engine's default attack entry. Chains below write
`frame[wait] → next`; **999 is the original sentinel value**, whose engine
interpretation was not established here.

| Fighter | Punch transitions | Additional super_punch transitions |
| --- | --- | --- |
| Template | `60[2]→61[3]→999`; `65[2]→66[3]→999` | `70[3]→71[2]→72[4]→999` |
| Deep | `60[3]→61[1]→62[1]→999`; `65[3]→66[1]→67[1]→999` | `70[4]→71[1]→72[2]→73[3]→999` |
| John | `60[2]→61[3]→999`; `65[2]→66[3]→999` | `70[4]→71[1]→72[1]→73[5]→999` |

Punch startup 60/65 has kind-2 itr, `vrest:1`, **no injury declaration**:
Template `(26,58,37,23)` for both; Deep `(21,57,37,24)` / `(33,60,38,19)`;
John `(21,57,37,24)` / `(16,59,35,21)`. Startup centers and all attack body
rectangles are retained per frame in `declarations.json`, including multiple
bdy blocks; none were merged into a synthetic hitbox.

These are every kind-0 itr in the selected attack families. A dash means
**absent**, not an inferred zero/default. Additional itr fields are literal.

| Fighter/frame | c | itr (x,y,w,h) | injury / effect | Additional itr fields |
| --- | --- | --- | --- | --- |
| Template 61 | `(39,79)` | `(49,33,30,16)` | 20 / — | dvx 2, bdefend 16 |
| Template 66 | `(39,79)` | `(45,34,33,14)` | 20 / — | dvx 2, bdefend 16 |
| Template 72 | `(46,79)` | `(40,-2,41,51)` | 50 / — | dvx 5, dvy -12, fall 70, arest 15, bdefend 60 |
| Deep 61 | `(23,79)` | `(8,47,43,17)` | 35 / 1 | dvx 2, fall 25, bdefend 30 |
| Deep 62 | `(24,79)` | `(31,32,47,26)` | 35 / 1 | dvx 2, fall 25, bdefend 30 |
| Deep 66 | `(25,79)` | `(24,32,48,23)` | 35 / 1 | fall 25, bdefend 30 |
| Deep 67 | `(24,79)` | `(17,38,59,24)` | 35 / 1 | dvx 2, fall 25, bdefend 30 |
| Deep 71 | `(15,79)` | `(41,4,36,50)` | 60 / 1 | dvx -3, dvy 12, bdefend 60 |
| Deep 72 | `(15,79)` | `(21,42,57,35)` | 10 / 1 | dvx 5, fall 70, vrest 15, bdefend 60 |
| John 61 | `(21,79)` | `(26,37,52,14)` | 20 / — | dvx 2, bdefend 16 |
| John 66 | `(28,79)` | `(29,37,47,21)` | 20 / — | dvx 2, bdefend 16 |
| John 72 | `(11,79)` | `(3,4,73,68)` | 50 / — | dvx 5, dvy -14, fall 70, arest 15, bdefend 60 |

No selected itr or bdy declares `zwidth` or `z`; frame-level `dvz` and header
`walking_speedz` are movement values, not collision depth bounds. Default
depth tolerance, effect meaning/default, injury application, rest/defaults,
team filtering, block/invulnerability and repeated-hit suppression remain
UNKNOWN. The repeated Deep injury declarations do not establish two hits or
70 damage. No executable inspection was necessary to report these declarations;
their missing interpretations are explicitly left open.

## Projection assumptions and what the old gate guaranteed

For illustration only, assume a grounded object anchor F and that right-facing
local coordinates subtract c. A rectangle then projects horizontally as
`F.x + [x-centerx, x+w-centerx]`; mirroring about F gives left-facing
`F.x + [centerx-x-w, centerx-x]`. Vertical projection would be
`F.y + [y-centery, y+h-centery]`. Exact inclusive edges, pixel rounding,
mirroring pivot, camera mapping, height/depth separation and whether an observed
foot equals F are **unproved engine rules**, not data declarations.

Under those assumptions, Template 61's strike spans x `+10..+40`, y
`-46..-30`; a left-facing standing Deep body spans x `-27..+16`, y `-61..+1`.
For center separation d to the right, strict projected x overlap requires
`-6 < d < 67`. This is conditional rectangle arithmetic, not measured reach
or a 67px route gate. It omits depth and all engine eligibility rules.

The old **48px horizontal/12px vertical** screen-foot gate was a conservative
visual prerequisite. It checked approximate proximity plus visible identity,
health and standing/recovered posture; it did **not** measure original hitboxes,
prove depth acceptance, select an active attack frame, guarantee a hit or bind
`wait` to emulator batches. Data wait values cannot distinguish wait from
wait+1 execution, nor map batches/200ms virtual clocks to game updates here.
The historical ~3.3 presents/batch observation is not a current attack cadence.

The [right pulse](lf2-short-lane-alignment-20261204.md) moved tag 2 but ended
around 60x40 separation; the [up pulse](lf2-depth-aligned-contact-20261204.md)
ended around 99x13, with Com posture uncertain. Each ran 12 batches and sent
**zero attacks**. These outcomes neither test S attack handling nor establish
an emulator collision/input defect. Attributable damage, contact, KO and
runtime attack outcome remain UNKNOWN.

## One bounded future candidate, not executed or authorized here

First require a retained named selection witness binding P2/tag 2 and that Com
to original fighter IDs; until then stop. In a separately authorized fresh
scope with independently matching checkpoint/media/settings and an already
visible, living, grounded, facing pair at near-same depth, consider **one**
ordinary P2 S pulse: down for at most 2 batches, up, then at most 8 released
batches in four inspected two-batch chunks; **10 batches maximum**, no approach,
chasing, resend or second attack. Capture the full HUD/tags before and after;
stop on ambiguity, separation, prone/airborne posture, death or ACK failure.
The inherited 48/12 check can remain a visual veto but grants no hit guarantee.
If the initial state fails prerequisites, send no attack and stop. These bounds
are an observation candidate, not a source-derived duration or proven cadence.
Identity acquisition and this runtime are future work; neither was attempted.

Only this note is committed. Canonical LF2 foreign WIP remains untouched;
scoped Git binary diffs and owned-file patches retain recovery. No source/test
churn or code build. No fixtures/watchers survive this task; no remote box:
ID/state/expiry/create/stop receipt **null**. The closed rejected deletion of
`/tmp/lf2-lane-board-read.txt` was untouched and was not retried. Scoped evidence
checks run before `result.json` is written last.
