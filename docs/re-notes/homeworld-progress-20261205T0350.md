# Homeworld: one focused Target Drone destruction, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T0350/`.

One new Target Drone destruction was personally viewed through original guest controls. Seven Scouts attacked the individually focused drone; it was visible before the order, engulfed by explosions after 100/200 batches, and absent after 300 batches. The tactics objective still explicitly reads INCOMPLETE. No mission completion or total kill count is claimed. Predecessor enemy contact, group attack, Aggressive tactics and formation completion are inherited.

This is Windows 98 emulator compatibility testing using original Homeworld controls. No patches, cheats, disassembly, private game memory probes, Wine reference, WARP or CPU capture were used. No production code changed.

## Qualified input and action

Followed S17562 RECOVERY.md from [the predecessor](homeworld-progress-20261205T0321.md). Exact retained module: `scratch/runs/homeworld-progress-20261205T0123/current.wasm`, SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. Input snapshot SHA-256 `014ce943720e6f96ab03265ca521adf826f52970ae74e2cda7622751f8c86ee7`. Normal fingerprint arguments are retained in `ordinary/runtime.json`: Node v20.20.2, batch100000, batch clock200ms, seed5289186, cooperative threads, original save-vfs path/suffix. All 31 retained media/module/checkpoint/save pins and 115 runtime source identities matched before the first control input. The first launch was already parked at S17562 when this pin check completed; no controls had been sent. Its +20 image matches the predecessor byte-for-byte.

Back to Game, group1 and F focused the seven Scouts. Camera zoom and sensor checks exposed red target markers below the Scouts. At the wide view, Alt+left click (255,427), documented by the installed original quick-reference card, focused a drone without changing Scout selection. The unmodified orange drone is visible in `target-before.png`. A normal left click (280,260) ordered the Scouts to attack this enemy. `target-attack100.png` shows the named TARGET DRONE under fire and explosions; `target-after200.png` shows a large explosion filling the focused view; `target-after300.png` shows the drone gone and seven Scouts departing. I personally viewed all four captures. No further attack order was issued.

## Persistence and recovery

Game Options → Save Game wrote new `hw0350`. The original Load Game list displayed it; selecting its row and pressing Load Game returned to gameplay. `reload-hud.png` confirms the tactics objective remains INCOMPLETE. The actual guest-written save was extracted through the supported snapshot VFS codec: 761,740 bytes, SHA-256 `a6627df681b31d5afcd5084dc1a30af473d150b07641b627f90bee2b9f1faf87`.

New normal checkpoint `fleet-progress.wasnap`: S19013, done:true, no refusal, 15,889,450 bytes, SHA-256 `bedaa91ae42aa69c01603a0bc399a36c9c3c0a02c1dfa54318c42589829edde5`. Original +20 comparison is S19033. Recovery uses the exact ordinary runtime arguments, changing only snapshot-load to the new checkpoint; remain frozen, step20, PNG, quit. Save-vfs fingerprint and retained module must remain unchanged.

Each process uses 512MiB and one global slot via finite blocking flock -w900, with finite native process-group supervision. Whole-batch reservation1055MB above actual6GB; task cap100MB with4.5MB finalization reserve and before-write guards. No inputs were archived or removed: all qualified/open-comparison pins remain retained. Runtime source recovery uses recorded Git commit, binary source.patch, loaded-source identities, untracked source patch and actual compiled-module twins. No workers or boxes; box ID/state/expiry/stop receipt are null. Evidence result.json is written last.


Fresh normal restore S19013 +20 to S19033 reproduced both PNG bytes exactly: SHA-256 `34f1cadede090e70d70c15a263904a13b3948399d19b2fcfe2c8206084f1250c`. I personally viewed baseline and restored images. Both runtime scopes exited guest/native0, no leaks; all tracked PIDs are absent. Both runs observed 115 source identities with no differences, and their actual compiled snapshot modules match. All 184 original and three restore control requests succeeded. This proves normal restore and this image continuation, not strict whole-memory equivalence or three-arm VERIFY.

The restore waited once on the same finite blocking slot2 flock, then admitted at 7,159,611,392 free bytes. Minimum sampled free disk across both scopes was 7,135,981,568 bytes. Evidence uses under26MB of100MB. Both slot holders, supervisors and the board watcher are released. All31 predecessor pins remain unchanged; archiveNONE. Docs only, no build required. The global evidence checker is run with historical errors kept separate from this run's own checks.
