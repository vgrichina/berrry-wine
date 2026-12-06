# AoE1 fresh settlement checkpoint and villager production, 2026-12-06

One fresh registered `aoe1` boot followed the seven-menu Homelands route.
Settlement capture S1674 shows food300, wood250 and three villagers. A normal
save was queued immediately, advanced once, and acknowledged **done at S1675**
before any selection or production. The useful settlement checkpoint is
`scratch/runs/aoe1-settlement-checkpoint-villager-production-20261206T023651/game/settlement-progress.wasnap`,
SHA256 `b9d913fac0eaabe6abb276deeee4a900fd2109a3982a0b99368fc546dbfb0c23`.
`checkpoint-resume-recipe.json` preserves exact argv, fingerprint, inputs,
module/facts identities and source recovery. Offline validation passed full
512MiB memory decoding, one instance with4411 saved globals and19 host parts;
no second runtime restore was attempted.

Freshly grounded Town Center click (297,183) selected **Hatti Town Center,
600/600** at S1723. Hover (130,405), S1763, offered **Create Villager (C)
(Food:50)**. One ordinary click debited **food300→250** and displayed **15%**
training at S1821. After300 more advances, S2121 shows the completed command
panel and a fourth villager east of the Town Center. Selecting the new unit
at (371,182) shows **Hatti Villager25/25**, S2149. Three original villagers
remain at their initial positions. Capacity admitted the fourth unit; the
inspected UI did not expose a numeric maximum, so the exact cap remains
**unknown**. No production blocker or emulator defect was established.

Evidence: `scratch/runs/aoe1-settlement-checkpoint-villager-production-20261206T023651/`.
Personally reviewed captures02–14 ground each menu choice and the settlement,
selection, enabled tooltip, food debit, progress and completed new unit. All
controls implement guest Windows input only, for emulator compatibility.
The earlier SIGTERM sender stays UNKNOWN; no historical recovery, endpoint
contact or substituted historical facts occurred.

Current module SHA256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
and matching facts passed provenance verification with153 compiler inputs.
The same385 source and143 input pins covered both fixture and game, including
MIDI; all219 fixture and396 game actual-load records matched, with no final
source/input drift. Exact Node24.18.1 executable SHA and native zstd passed.
No module/media copies were retained. Git HEAD and relevant dirty/new source
patches are retained for recovery.

The harmless fixture qualified numeric13/27/65/69/79, balanced left/right
mouse edges consumed and dispatched, action snapshot read, queued normal
save advanced to completion, and ordinary quit. Game used506 immutable
atomic requests/replies,1044 raw ACKs and2149 total advances; fixture used42
advances. Every command had at most five total advances. Ten gameplay
choices stayed within12; runtime work finished in under five minutes, within
the15-minute bound. Both runtimes quit normally with exit0 and both EOFs;
all six recorded runtime/controller/supervisor PIDs are absent. Each512MiB
runtime acquired one weighted slot, released after cleanup. Minimum observed
free disk was3,516,846,080 bytes. Board watcher stopped.

No maintained code change/build, guest-memory writes, cheats, WARP, full
dumps, broad census, Wine reference, workers, SHM, benchmark boxes or public
deployment. Box ID/state/expiry/stop receipt are all null. Documentation only;
`result.json` is written last after publication and cleanup.
