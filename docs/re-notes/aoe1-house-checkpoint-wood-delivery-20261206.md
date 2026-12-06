# AoE1 Homelands wood gathering and delivery, 2026-12-06

One strict normal restore used the unchanged
`aoe1-settlement-house-construction-20261206T025006/checkpoint-resume-recipe.json`.
Its S2301 snapshot SHA256 is
`6f445325016e30ad8ffab36c941d758ebc1ebb698a7f2cb13c9cd6e13362950f`.
Before transport, offline decoding required full 512 MiB memory, two
instances with 4411 saved globals each, and 19 host parts. The matched
module SHA256 remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
facts SHA256
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
Live S2301 confirms the completed Hatti House 75/75, three villagers,
food 300 and wood 220. No construction or unit training was repeated.
See [the house investigation](aoe1-settlement-house-construction-20261206.md).

All coordinates below were freshly grounded in personally reviewed live
captures. Input operates only the Windows guest for emulator compatibility.
Select the visible northern tree at (430,60): S2309 confirms **Tree Forest**.
Select the nearby existing villager at (360,122): S2317 confirms **Hatti
Villager 25/25**. Ordinary right-click on the confirmed tree moves that
villager north and reveals more forest. S2395 shows the worker beside the
tree with the **Woodcutter** role and carried wood **0**. At S2495 its
chopping pose and carried wood **1** are visible; stockpiled wood remains 220.
The role or animation alone was not counted as gathering or delivery.

Select the nearby building at (295,182): S2503 confirms **Hatti Town Center
600/600**. Reselect the worker at its observed position (430,84): S2511
shows carried wood **2**, with stock still 220. An ordinary right-click on
the confirmed Town Center sends it southwest. S2569 shows actual return
travel with the load still present. At S2669 the worker has reached the
Town Center: its carried-wood row disappears and displayed stockpiled wood
is **221**, food still 300. Enlarged nearest-neighbor UI crops retain the
before/after readings. The displayed load and stock delta differ; no exact
internal resource amount or rounding explanation is claimed. The cleared
load and increased stock establish delivery, beyond tree selection or a
chopping animation. No emulator defect was established.

A useful normal checkpoint was queued at S2669 and reported **DONE at
S2670 before ordinary quit**. In the evidence run, `game/wood-progress.wasnap`
has SHA256
`107c37960077368583ef0208d812f8fdd23e94f9ca2129e7fabe3c1614a3ab07`.
Offline decoding again passes full 512 MiB, two instances with 4411 globals
each and 19 parts. `checkpoint-resume-recipe.json` retains exact argv,
unchanged cap 3000, source recovery and module/facts hashes. The new save
was not restored again; full replay equivalence was not tested.

The fresh harmless fixture qualified numeric key edges, balanced left/right
mouse edges consumed and dispatched, the exact input-state read expression,
action snapshot, PNG, queued save DONE and ordinary quit. Weighted slot
admission and bounded startup readiness preceded request timers. Explicit
Node 24.18.1 executable SHA and native zstd were checked. The same 385
source pins and 144 input pins cover fixture and original, including MIDI
and all 153 compiler inputs; all 219 fixture and 336 original actual-load
records matched, with no postflight drift.

Six gameplay choices, plus checkpoint and quit, used 369 advances including
checkpoint completion, within 10 choices/650 advances/15 minutes. Every
immutable command admitted at most five total advances. All 114 original
request/reply pairs matched; no UNKNOWN, resend, stale endpoint or second
original occurred. Both runtimes quit with exit 0 and both EOFs. All six
runtime/controller/supervisor PIDs are absent; owned watcher stopped and
slot 3 released. Minimum observed /home free space was 3,199,193,088 bytes.
No maintained code change/build, workers, WARP, benchmarks, boxes, guest
writes, process-offset guesses, broad census, full dumps, module/media
copies, Wine reference or deployment. Box ID/state/expiry/stop receipt are
null. Evidence is in
`scratch/runs/aoe1-house-checkpoint-wood-delivery-20261206T031106/`;
`result.json` is written last after cleanup and publication.
