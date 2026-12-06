# AoE1 Clubman northern terrain exploration

One strict S5149 restore explored new terrain northwest and north of the
settlement with the selected **Hatti Clubman40/40**. Five ordinary movement
orders and two minimap camera selections revealed a broad sandy clearing,
grassland farther north and west, and the eastern tree boundary. No berries,
prey or fish were verified by game hover or selection, so no villager gathering
order was justified. This bounded search does not establish map-wide food
absence. No emulator defect was established or maintained code changed.
This is original Windows-game compatibility, rendering and guest input
engineering; all controls addressed the emulated guest.

Evidence: `scratch/runs/aoe1-clubman-food-source-exploration-20261206T043751/`.
The predecessor's `checkpoint-resume-recipe.json` was used unchanged,
including max6000 and absolute Node24.18.1. Source snapshot SHA256 was
`cf9dc7524f8f9237f55b1c9a6e2facb82af275e694081cdeb122d1ece3a5abff`.
Offline decoding and live strict loading passed full512MiB, two actual
instances with4411 saved globals each,19 host parts and the exact fingerprint.
There was one original restore and no restore-equivalence execution.

Fresh captures ground the route: right-click(228,66) produced northwest
displacement and newly revealed sand at S5317. Minimap(530,422) recentered
the northern frontier at S5325. Ground orders(321,149), then(312,100),
revealed more sand by S5453 and S5561. Minimap(530,415) recentered north
at S5569. Ground order(321,200) exposed northern grass and sand at S5697;
the last northwest order(232,158) reached grassland at S5805. Clubman40/40,
food200 and wood98 persist in the final selected-unit capture. These establish
visible movement and exploration, not exact clicked-pixel arrival or food work.

Normal save was **DONE at S5806 before ordinary Quit**:
`game/exploration-progress.wasnap`,18,198,200 bytes, SHA256
`2a40575a1c9a82d519416751c6a57e90ddd8ce6a178428d29782a93b6c804a54`.
Offline validation again passes full512MiB/two instances/4411 globals/19 parts.
The run's exact `checkpoint-resume-recipe.json` retains unchanged max6000,
leaving194 advances. The selected Clubman is near(238,155) in the final
camera. A precise next ordinary direction is west-northwest toward visible
grass near(126,155), then inspect the newly revealed frontier for an actual
food target. No blind attack or age-unlock assumption was used.

Recovery requires module SHA
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
and matching facts SHA
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
The recipe records tested Git plus `source.diff.gz` and `new-files.patch.gz`;
require both hashes after reproducing that source. No source-tree, module or
game-media copy was made.

Before transport,393 source pins and144 input pins covered runtime/input
closure, MIDI,153 compiler inputs, all seven BUILD_FILES, watx-facts and
build-compile-wat. Actual219 fixture/316 original load records matched;
postflight source/input drift is empty. Absolute Node24.18.1 executable SHA
and native-zstd guards covered launcher/in-process native supervisor,
controller and runtime preload. Exact eval expressions were syntax compiled
and concretely fixture executed. Numeric13/27/65/69/79 held/released reads
after advancement, input consumption/dispatch, balanced mouse forms,
read-only action:snapshot, normal save DONE and ordinary Quit all passed.
Fail-closed throwing/false qualification proved zero original spawns; the
awaited harmless fixture closed before original launch.

One weighted slot3 and runtime readiness preceded transport, separate from
unchanged55s reply timers. Original657 advances and7 gameplay choices
(9 with save/Quit) stayed within750/12 and15 minutes. All174 original and62
fixture immutable requests matched;368/368 and132/132 sends/ACKs matched.
Every command admitted at most5 TOTAL steps. No UNKNOWN, resend, stale
contact or second original occurred. Historical senderUNKNOWN remains
unresolved.

Both runtime/controller/native-supervisor scopes closed0 with both EOFs,
null termination and no leaks; outer orchestration closed0. All six recorded
PIDs and watcher are absent and owned slot holders closed. Minimum sampled
/home free bytes:1,817,960,448. The pinned postflight helper tried to signal
the already-absent watcher and raised ESRCH; supplemental checks completed
the remaining offline assertions without runtime contact or helper mutation.
No workers, WARP, boxes, guest writes, full dumps or media copies occurred.
Box ID/state/expiry/stop receipt are null. Documentation is published with an
explicit own-path commit and immediate strict pull/push; result.json is last.
