# AoE1 fresh southeast scouting and completed Barracks

One strict original resumed normal **S3742**, explored southeast/east with
ordinary guest input, then completed an affordable **Barracks350/350**.
Wood fell **223→98**, matching the inspected **125 wood** tooltip; food
remained **250**. No food target was identified during this short search.
This does not establish map-wide food absence. No emulator defect was
established and no maintained code changed. All input and inspection concerned
the emulated Windows98 guest for original-game compatibility engineering.

Evidence: `scratch/runs/aoe1-settlement-food-scout-and-construction-20261206T040839/`.
The source is the prior run's unchanged `checkpoint-resume-recipe.json`,
snapshot `game/food-progress.wasnap`, SHA256
`05f8c1a2694cbf8172cd2389d104b683034726a7e0a2680a1b58dfeef497d287`.
All actual argv, including max6000 and fingerprinted settings, matched exactly.
Offline decoding and live strict loading passed full512MiB memory, two actual
instances with4411 saved globals each, and19 host parts. The exact module is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
matched facts
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.

Fresh S3742 showed the selected Woodcutter and current settlement. Ordinary
right-clicks on visible grass at(534,259), then(609,225), moved this worker
to the southeast/east. S3860 and S3973 show arrival and additional revealed
terrain beside the shoreline. A short right-edge pointer pan produced no
clear camera displacement; no displacement is claimed. No food candidate
was selected or ordered, and the previous mistaken red Town Center/Tree
Forest candidates and historical shoreline coordinates were not reused.

At S3981 the selected worker's hammer command(130,405) opened the real Build
menu. Hover(260,405) identified **Storage Pit(S), Wood120** at S3986;
hover(175,405) identified **Barracks(B), Wood125** at S3991. The Barracks
command was selected normally. S4004 retains its preview over clear ground
at(510,120); that preview is not completion evidence. Ordinary placement
and travel produced the foundation, selected **Builder** and wood98 at
S4112. Selecting the actual foundation at(521,112) showed **Hatti Barracks,
77%,273/350** at S4420. At **S4600**, the completed building sprite and
selected **Hatti Barracks350/350**, with no construction percentage, prove
completion. Food250 and wood98 persist. No age prerequisite, military unit
production, food gathering, carried food or food delivery is claimed.

The normal checkpoint returned **DONE at S4601 before ordinary Quit**:
`game/settlement-progress.wasnap`, SHA256
`21d31c1da37a3933a2733e9299859c1a96397e599c85fb95dadcf9b5cab52142`
(18,059,124 bytes). Offline validation again passes full512MiB, two
instances with4411 globals each,19 host parts and the unchanged fingerprint.
No second original or restore-equivalence run occurred.

Recovery: use this run's `checkpoint-resume-recipe.json` verbatim, with its
absolute Node24.18.1 path, executable SHA and native-zstd check. The recipe
retains all actual argv and module/facts/snapshot hashes. Its provenance
records the tested Git source plus `source.diff.gz` and
`new-files.patch.gz`; reproduce that source and require both module and facts
hash equality before restore. No module, game-media or source-tree copy was
made. The `.wasnap` is the useful unique retained checkpoint.

Before first transport,389 source pins and144 input pins covered the actual
runtime, MIDI helper,153 compiler inputs, `tools/watx-facts.js`,
`tools/build-compile-wat.js` and all seven BUILD_FILES. Actual219 fixture and
346 original load records matched; postflight source/input drift was empty.
The awaited harmless fixture executed verbatim eval queries (including nonce
expressions), numeric13/27/65/69/79 held/released reads after advancement,
balanced left/right mouse, action:snapshot, normal save DONE and Quit.
Actual expressions also passed syntax compilation before transport.
Throwing/false qualification retained zero-original-spawn stub proofs.
Fixture launcher closure preceded original launch. Runtime Node children
used the absolute Node24.18.1 executable with SHA/zstd guards.

Weighted slot3 admission and runtime readiness preceded first transport and
the separate unchanged55s reply clocks. Original859 advances stayed below
1200; conservatively10 gameplay choices count both tooltip hovers, the
unsuccessful camera pan and preview pointer positioning (12 with save/Quit).
All214 original and62 fixture immutable replies matched,462/462 and132/132
raw sends/ACKs. Each request admitted at most5 TOTAL advances. No UNKNOWN,
resend, stale contact, second original or guest-state write occurred.

Both runtimes/controllers/native supervisors closed normally with exit0,
both EOFs, null native termination and no leaks. The outer orchestration
also returned0; the predecessor's separate outer-wrapper143 remains
historical UNKNOWN with no inferred cause. Six recorded runtime/supervisor
PIDs are absent; watcher stopped and slot released. Minimum sampled /home
free bytes:2,359,832,576. A postflight helper was initially invoked before
its audit input existed; it was rerun in dependency order and passed,
without further guest transport or runtime launch.

No workers, maintained fix/build, WARP, benchmarks, boxes, broad census,
full dumps, module/media copies, Wine reference or deployment. Box
ID/state/expiry/stop receipt are null. Documentation is published with an
explicit own-path commit and immediate strict pull/push; `result.json` is
written last after publication, cleanup and ownership release.
