# Dungeon Keeper: connected Lair placement plan, 2026-12-06

No Lair, creature arrival, tutorial transition or new checkpoint was established.
The single bounded resource admission is recorded in
`scratch/runs/dungeon-keeper-portal-lair-construction-20261206T051747/admission.json`.
No fixture or original was started while disk admission was unavailable.
The admission process ended with exit143 before its final receipt; the sender
is UNKNOWN. No second admission or runtime retry followed. Observed free disk
fell below1.5GB; this is not evidence of an emulator defect.
This is original-game Windows98 emulator input/rendering compatibility work;
selected saved guest fields only explain the behavior the emulator must support.

The fresh offline check verifies the preferred S3795 snapshot SHA
`2718b709f5bde4e42fe0ed8abfeb304ebaff742397b33e48334e83f91a6a5787`,
all 23 chunks, 512 MiB memory, three saved instances with 4411 globals each,
and 19 host parts. This is saved-data verification, not a live strict restore.
Use the predecessor's exact `portal-checkpoint-resume-args.json` in
`scratch/runs/dungeon-keeper-consumed-input-east-portal-20261206T045445/`
with absolute Node24.18.1 from the repository root. Its max4000 leaves205
advances. The proposed max6000 extension remains unqualified: no awaited
harmless strict restore or canonical host-state equality was established here.

## Concrete placement fallback

The bounded saved-map query finds76 owned type11 claimed-floor cells and
exactly three existing3×3 type11/owner0 footprints:

| Top-left | Nine cells | Numeric connection to owned Portal |
|---|---|---|
|36,63|x36..38,y63..65|Yes, via existing Treasure Room and claimed corridor|
|39,69|x39..41,y69..71|Yes|
|45,69|x45..47,y69..71|Yes|

`map-plan.json` retains each nine-cell record and a four-neighbor owner0 path
from66,60 using only kinds11,14,16. Prefer36..38,63..65: it directly adjoins
the previously built Treasure Room at39..41,63..65 and needs no excavation.
Numeric connectivity does not establish live placement eligibility or imp access.
The one-tile-wide eastern corridor itself cannot hold a3×3 footprint; converting
the Portal's nine kind14 cells would not establish a separate Lair.

The personally inspected predecessor `ordinary/portal-settled.png` visibly
identifies Portal, gold4500 and the instruction to build a3×3 Lair. The room
palette shows the existing Treasure Room selection and other icons. Hover the
ordinary palette to identify the Lair by its actual tooltip before selecting;
the apparent second top-row icon near55,300 is only a hover candidate, not an
identified Lair control. Preserve the observed Treasure Room click/relative-motion
mechanism, with mouse down/up at the renderer's current point.

After any camera pan, re-read projection coefficients and ordinary/alternate
selection mode, then project the center subtile `(3*x+1,3*y+1)` of each slab.
Require the chosen slab coordinates, owner0, claimed-floor identity and live
green/eligible highlight before each balanced click. A useful placement order
is38,63;37,63;36,63;36,64;37,64;38,64;38,65;37,65;36,65. Every prefix is
connected. Each command must contain at most five TOTAL advances, with55s ACK;
do not equate queue ACK with consumption. Save normal DONE progress early with
an exact recipe. Separately verify nine Lair identities/area, visible tutorial
change, and actual new creature evidence. Portal instructional text alone is
not creature arrival. Within205 advances, stop and save rather than silently
using the unqualified extension.

## Qualification and limits

Fresh229 source pins cover the inherited runtime/compiler/MIDI closure,
all seven build files, watx-facts and build-compile-wat. All170 input pins and
153-input build provenance pass; module SHA remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The selected cursor/claim/map/key queries compile and execute against harmless
local bindings. No runtime control/query/save path is qualified by that check.
An admitted future fixture must await queued keydown, advance, held/consumed
observation, release, advance and released observation, and qualify every exact
mouse/query/capture/save/Quit path before the original gate opens.

All actual Node invocations here enforce absolute24.18.1, executable SHA and
native zstd. No transport, restore, gameplay choice, advance, guest write,
dump, WARP, worker, box, media/module copy or cleanup retry occurred. No
maintained code defect was demonstrated; no production code or build changed.
Historical failed scopes and rejected cleanup actions were untouched. Box ID,
state, expiry and stop receipt are null. Evidence includes exact Git identity,
relevant binary diff, source pins and owned script recovery patches; result.json
is published last after admission closure, documentation publication and release.
