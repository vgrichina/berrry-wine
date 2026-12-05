# Homeworld: another tactics-target destruction, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T0404/`.

One additional Target Drone was destroyed through original guest controls after an F3 Neutral-tactics input. This is new progress beyond the focused drone destroyed by the predecessor. I personally viewed the new intact orange target, its large explosion after 100 batches, and its absence after 200/300 batches. The tactics objective still explicitly reads INCOMPLETE. No mission completion, total kill count or independently confirmed tactics-menu selection is claimed.

This is solely Windows 98 emulator compatibility testing. No guest patches, cheats, disassembly, private game-memory probes, Wine reference, WARP, CPU capture, production fixes, workers or boxes were used.

## Qualified input and original controls

Continued [S19013](homeworld-progress-20261205T0350.md), SHA-256 `bedaa91ae42aa69c01603a0bc399a36c9c3c0a02c1dfa54318c42589829edde5`, using its exact `ordinary/runtime.json` arguments with only snapshot-load changed. Node v20.20.2 and retained `homeworld-progress-20261205T0123/current.wasm` SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9` were preserved. All 33 input/media/save pins and 115 loaded-source identities matched. Initial +20 to S19033 reproduced the predecessor PNG byte-for-byte, personally viewed.

Back to Game, group1 and F focused the seven inherited Scouts. Both-button drag widened the view; Space opened Sensors Manager. Clicking the red contact at (324,241) returned to a wide game view with a remaining red drone below the Scouts. F3 requested Neutral tactics, as documented by the installed original quick-reference card. Alt+left click (311,340) focused the new intact target without changing Scout selection. A normal left click (280,260) ordered its attack. The intact view is S19388, explosion view S19518 and absent-target view S19618. No further attack order was issued. `objective-after.png` and `reload-hud.png` retain the incomplete objective.

## Persistence

Game Options → Save Game wrote a new `hw0404`; the Load Game list displayed it. Selecting that row and Load Game returned to gameplay. The supported snapshot VFS codec extracted the actual guest-written save: 758,892 bytes, SHA-256 `347a3f0fb3e054f4f69f91bd360b032a1ebf801e6de53ec808c9eee2436c4070`. Existing saves remain unchanged.

Normal checkpoint `fleet-progress.wasnap` saved at S20399, done:true, no refusal, 16,117,551 bytes, SHA-256 `e315e4e64f77ea160851f2b6b4f229a2b930fe297f23628071db31fef51b294a`. Original +20 comparison is S20419, `baseline.png`. Exact recovery is described in the run's `RECOVERY.md`.

The original runtime exited guest/native0, no leaks. The first restore launcher refused before starting a guest because actual free disk 6,820,044,800 bytes was below its unchanged 6,856,000,000-byte admission threshold. Its native1 scope is closed and preserved; no guest input or restore occurred. After actual headroom recovered above that threshold, a fresh scope queued for the first actual short restore. By the time its slot became available, free disk had fallen to 6,604,402,688 bytes; that scope also refused before guest startup, native1/no leaks. No actual S20399 restore ran. No failed runtime was retried and no storage guard was lowered.

**S20399 remains an unqualified new checkpoint. S19013 remains the current qualified checkpoint.** The actual short-restore requirement was not fulfilled because resource admission refused both launchers. The intact target, explosion, absence and original UI save/reload are reviewed; no image-continuation equivalence is claimed for S20399. Both refused scope logs are retained, and their endpoints were never contacted.

## Resources and evidence

The owner reserved the whole 856,000,000-byte batch before launch. The task cap is 100MB with a 4.5MB finalization reserve, before-write guards and an actual 6GB disk floor. Each 512MiB guest takes one global weighted emulator slot via finite blocking flock -w900 and finite native process-group supervision. All qualified/open-comparison pins are retained; archive NONE. Git commit plus binary source diff, loaded-source identities, owned new-file patch and actual compiled-module twins preserve recovery without source-tree or media staging. Docs only, no build required. Box ID/state/expiry/stop receipt are all null. `result.json` is written last.

Final checks: all 33 retained pins still match, all 181 original control requests succeeded, all ten tracked processes/supervisors are absent, all slot holders and the board watcher are released. Minimum sampled free disk across all scopes was 6,604,402,688 bytes; no 6GB-floor trigger occurred. The before-write over-cap negative check passed. Evidence uses under 25MB of the 100MB cap. The tested original loaded sources match all 115 predecessor identities; any later shared-checkout drift is separately recorded in `source-check.json`, alongside the original source recovery patches. No inputs were archived or removed.
