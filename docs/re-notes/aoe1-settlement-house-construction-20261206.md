# AoE1 Homelands house construction, 2026-12-06

One strict restore used the predecessor's unchanged checkpoint recipe and
normal settlement S1675, SHA256
`b9d913fac0eaabe6abb276deeee4a900fd2109a3982a0b99368fc546dbfb0c23`.
Before actions, offline decoding verified full512MiB memory, one instance,
4411 saved globals and19 host parts. Live S1675 visually matches the
pre-production settlement: **three villagers, food300, wood250**. This save
never contained the predecessor's subsequently produced fourth villager.
This run verified ordinary house construction, without training another unit.
Live visual equivalence was checked; a full replay equivalence comparison was
not performed.

Select the visible existing villager at(340,220): **Hatti Villager25/25**,
S1703. Its hammer command at(130,405) opens the actual build menu, S1711,
with enabled **Build House (E) (Wood:30)**. Click that icon, inspect the valid
preview over clear reachable ground at(440,235), then place normally.
S1792 shows **wood250→220**, the foundation and **Builder** role. At S2000
the selected building reads **Hatti House,83%,63/75**. After300 more bounded
advances, S2300 shows its completed house sprite and **Hatti House75/75**,
with the construction percentage gone. Food remains300 and wood220.
This establishes a completed normal house, rather than a Granary or preview.
The inspected UI does not expose a numeric population maximum; it remains
**unknown**. No emulator defect or construction blocker was established.
All coordinates were grounded in this run's personally reviewed live captures.
Controls implement only guest Windows input for emulator compatibility.

One useful normal checkpoint was queued after completion at S2300 and
acknowledged **done at S2301 before quit**:
`scratch/runs/aoe1-settlement-house-construction-20261206T025006/game/settlement-progress.wasnap`,
SHA256 `6f445325016e30ad8ffab36c941d758ebc1ebb698a7f2cb13c9cd6e13362950f`.
The run's `checkpoint-resume-recipe.json` preserves exact argv and source
recovery. New-save offline validation passed full512MiB decoding, two
instances each4411 globals, and19 host parts. This new save was not restored
again. The module remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
with matched facts
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
Git source identity, relevant binary diff and new-file patches provide
recovery; no module or media copies were made.

The fresh harmless fixture qualified numeric13/27/65/69/79, balanced left
and right mouse edges consumed and dispatched, action snapshot read, queued
normal save completion and ordinary quit before original transport. Same
385 source and143 input pins covered fixture and original, including MIDI
and153 compiler inputs. All219 fixture and316 original actual-load records
matched; postflight source/input drift was empty. Explicit Node24.18.1 SHA
and native zstd preflight passed. Five gameplay choices and626 additional
advances stayed within12/1000; each immutable atomic job admitted at most
five total advances. All160 original and43 fixture request/reply pairs
matched; no UNKNOWN, resend, stale endpoint or second original occurred.

Both runtimes quit normally with exit0 and both EOFs. All six recorded
runtime/controller/supervisor PIDs are absent and weighted slots released.
Minimum observed /home free space was3,387,695,104 bytes. No maintained code
fix/build, workers, WARP, benchmarks, boxes, guest writes, cheats, full dumps,
broad census, Wine reference or deployment. Box ID/state/expiry/stop receipt
are null. Evidence lives in
`scratch/runs/aoe1-settlement-house-construction-20261206T025006/`;
`result.json` is published last after cleanup and documentation publication.
