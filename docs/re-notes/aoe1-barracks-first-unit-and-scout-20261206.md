# AoE1 first Barracks unit and short settlement movement

One exact normal **S4601** restore produced one **Hatti Clubman 40/40**
through ordinary UI and moved it southwest beside fixed settlement landmarks.
This is original Windows98 game compatibility engineering; input exercised
guest Windows APIs only. No emulator defect was established or maintained
code changed.

Evidence: `scratch/runs/aoe1-barracks-first-unit-and-scout-20261206T042608/`.
The predecessor's `game/settlement-progress.wasnap` SHA256
`21d31c1da37a3933a2733e9299859c1a96397e599c85fb95dadcf9b5cab52142`
was restored once, preserving its actual argv including max6000. Offline
validation covered full512MiB, two actual instances,4411 saved globals each,
19 parts and the exact fingerprint. Live loading reported S4601/two
instances/19 parts. No second original or restore-equivalence run occurred.

Fresh Barracks selection at(521,112), followed by hover(130,405), showed
**Train Clubman (T) (Food:50)** at S4614. Exactly one ordinary click queued
training. The immediate S4622 capture still has food250; by **S4742** food
is **200** and training is **29%**, then **77% at S4922**. At **S5032** the
progress percentage is gone and the new unit stands at the Barracks front.
Selecting its observed position(499,143) establishes **Hatti Clubman40/40
at S5040**, before movement. Wood98 persists; no age prerequisite prevented
this unit's production.

One right-click on visible grass at(465,184), then100 advances, produced
visible southwest displacement at **S5148**, from the Barracks frontage to
ground northwest of the House. Both buildings and the camera remain fixed;
the selected Clubman retains40/40. This establishes a short movement, not
exact arrival at the clicked pixel, terrain exploration, combat or food work.

The normal save returned **DONE at S5149 before Quit**:
`game/military-progress.wasnap`,18,085,823 bytes, SHA256
`cf9dc7524f8f9237f55b1c9a6e2facb82af275e694081cdeb122d1ece3a5abff`.
Offline decoding again passes full512MiB/two instances/4411 globals/19 parts.
Use this run's `checkpoint-resume-recipe.json` verbatim for the next restore,
including absolute Node24.18.1, SHA/zstd guard and max6000. The unchanged
module SHA is `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`;
matched facts SHA is `b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
The recipe records tested Git plus `source.diff.gz` and `new-files.patch.gz`;
reproduce those sources and require both hashes before restoring. No module,
source-tree or game-media copy was made.

Before first transport,393 source pins and144 input pins covered runtime
closure, MIDI helper,153 compiler inputs, all seven BUILD_FILES, watx-facts
and build-compile-wat. Actual219 fixture/316 original load records matched;
postflight source/input drift is empty. Absolute Node24.18.1 executable SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native-zstd checks execute in launcher/native-supervisor process,
controller and runtime preload for both scopes. Native supervision runs
in the guarded launcher process, not a separate unguarded Node invocation.

Exact read/nonce eval expressions were syntax compiled before transport and
executed concretely in the awaited harmless fixture. Numeric13/27/65/69/79
held/released state was read after advancement; trace proves consumption and
dispatch. Balanced left/right mouse, action:snapshot, PNG, save/status/DONE
and Quit passed. Throwing/false qualification proves zero original spawns;
fixture launcher closure preceded original launch.

One weighted slot1 was admitted separately from bounded runtime readiness
and55s ACK clocks. Original548 advances and5 gameplay choices (7 including
save/Quit) stayed within1100/12. All139 original and62 fixture immutable
requests matched;300/300 and132/132 raw sends/ACKs matched. Each control
request admitted at most5 TOTAL advances. No UNKNOWN, resend, stale request,
guest-state write, broad census, WARP, benchmarks, boxes or workers occurred.

Both guest runtimes, controllers and native supervisors closed0 with both
EOFs, null termination and no leaks; outer orchestration returned0. All six
recorded runtime/supervisor PIDs are absent, watcher stopped and slot released.
Minimum runtime /home free bytes:2,024,673,280. Box ID/state/expiry/stop receipt
are null. No maintained code build was needed. Documentation is committed
and immediately strict-pulled/pushed; result.json is written last.

Prior gaps remain: the historical outer-wrapper143 sender is UNKNOWN;
earlier food scouting does not prove map-wide food absence, food gathering
or delivery. This run does not resolve those questions or establish wider
playability beyond the observed training and short movement.
