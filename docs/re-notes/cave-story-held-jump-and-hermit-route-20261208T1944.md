# Cave Story: held jump earns the lower barricade top; incoming SIGTERM closes the original

**The route advanced, but the assigned goal is incomplete.** One restored healthy First Cave session crossed both approach spikes and reached the lower barricade's supported top alive at batch845, HP3, x515.6640625/y576, vx832/vy0, flags8. It did not complete the far-side crossing, reach Hermit/Pole, acquire Polar Star, enter a new room, earn a new save or finish healthy normal QUIT.

At00:58:31 UTC an incoming SIGTERM propagated through the owned root/keeper/supervisor chain. The sender is unknown: Node records no siginfo. The watchdog records signalSent=false and closes because its scope ended. The disk guard did not trigger; its minimum was2,382,491,648bytes, above1.5GB. The game exited0 after termination, but QUIT ACK is false and controller completion is UNKNOWN. Last acknowledged Right+Z were still held (H=Q=66), renderer queue0. No allUP claim is made. Read-only inspection and the intended release plan were locally refused by the closed-scope guard before request publication; there is no request028 and no endpoint contact after closure. No reopen/retry followed.

The precise blocker is **CS1944-INCOMING-SIGTERM-CLOSES-SOLE-ORIGINAL-AFTER-SUPPORTED-BARRICADE-TOP-LANDING**. This is a process-lifetime interruption, with no established emulator defect or attribution to another worker. Evidence: `scratch/runs/cave-story-held-jump-and-hermit-route-20261208T1944/`.

This is Windows98 emulator compatibility engineering through read-only original game physics, terrain/actor inspection and ordinary supported guest input. No forced guest call, memory write, teleport, artificial poll, queue mutation or fabricated ACK occurred. Foreign WIP and automatic-review rejected actions **and parts** remain untouched; no review rejection occurred here.

## Exact restore and supported route

Read [1876](cave-story-earned-first-cave-to-hermit-and-polar-star-20261207T1876.md), authenticated published76c2f3995b, [1852](cave-story-atomic-control-and-first-cave-earned-save-20261207T1852.md), actual jump/gravity and landing instructions,1740 assets,1684 spike collision and applicable game/input/CLI/snapshot/workflow docs. Seed remains1852 `original/earned-first-quiet.wasnap`, S735,2,925,122bytes, SHA256 ab808ea3ea56d08e7fccf51c73cd9d77c25d95bab2090b3a09d7e5c2f86f1679. Source inventory base3ccc844ff7304b83ea19181faa4d6e5a13511b96, earning publication69e478280, canonical1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1, twin eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250 and Node24.22.1 are pinned. All435 media match, including CP932/font setup. Exact earning args preserve100000 blocks, entropy42, default service clock,800×600 and cooperative execution. This is earning-runtime continuation, without current-HEAD runtime-equivalence, title boot, old54a1 load or remint.

At actual onRestored, after all serializers and before STEP, every536,870,912 memory byte matched, including126,254 zero pages. All4,415 globals in ALL actual2 instances matched this save's ordered META identities (main0, coop1), rechecked after every host serializer. All19 complete host JSON records, every blob and all digests matched. Exactly40 advances reached775 at HP3,592/176. All360 observed source reads match6166 Git-only inventory entries. Existing historical seals remain unchanged (1764 checked).

Actual Cave assets identify stage12,60×45 map, PXE211 hazards (not tile42), lower solid base at tile32/37, and passable0x40 decoration above. Door110 at848/576 leads through TSC110 to stage90/Pole; Pole chest200 sets flag1640 and grants weapon2. These are asset facts, not actual room/weapon progress. Actual stage/actors corroborate route and hazards before movement.

Original held-Z gravity adds32 only while rising; falling gravity adds80.1876's batch867 already had positivevy720, so its early release alone is not established as the cause of short range. Here the launch is later, directly from the healthy838 supported x406.158203125/y592, vx834/vy0, waterfalse, movement0, gameFlags3, jumpMask64, consumed Z release H=Q=2. No jump uses falling839/850 samples.

| Batch | Actual ordinary input and consequence |
| --- | --- |
|775–801|Established supported route crosses both upper/lower approach spikes, HP3.|
|810–836|Early brake avoids descent bat; healthy bottom turn and lower lip380.885/586.443.|
|838|Right2 run-up reaches supported dry406.158/592, vx834/vy0, HP3; fresh Z follows while Right stays held.|
|841|Right+Z held3 reaches453.850/546.063, vy−320, HP3.|
|843|Still held:485.686/551.844, vy800.|
|844|Still held:500.012/572.938, vy1520.|
|845|Still held through actual landing:515.664/576, vy0, support8, HP3. Reviewed image shows player standing atop lower barricade.|

This supported top landing is a new route consequence. It is not a far-side landing or new-room checkpoint. No save reserve/request occurred: the process ended before releases and the controller's qualifying far-side support gate. The original seed remains the recovery checkpoint.

## Native qualification, custody and publication

Before the original, the same actual driver/controller qualifies all31 nonempty chords over five supported keys, held Right+freshZ continuation, hold/release/post-keyup STEP, allUP/queue0, actual queries, initialized timers and idempotence. Main-FD and empty-env/empty-execArgv Worker reads pass. Equal-digest/corrupt-complete-JSON, growing-registry and post-serializer META identity negatives pass. A full512MiB fixture validates the actual snapshot writer's after-serializer full-memory/global/complete19JSON+blob proof; synthetic FIRST/BEST use separate reserve ACK and quiet+40. These are native fixtures, not earned saves.

Both actual request and response producers publish unique pending files, fsync/close, rename, and fsync directory. Delayed1,048,593byte partial writes180ms in both directions pass two concurrent reader processes; false ACK remains false and corrupt/closed/deadline cases reject without resend. Actual root/keeper/PID-qualified watchdog/native supervision remains alive65seconds, joins, and releases its slot before the original. Preparation failures (fixture plan bound, fresh log-path typo and missing synthetic global export) are preserved; fixes pass in fresh processes. No failed endpoint was reused.

The sole original uses110of1400 advances,20gesture starts (19completed balanced, one unfinished),44ordered input edges,12of20 personally reviewed PNGs and about126seconds of25minutes. Total native PNGs are2of2 synthetic fixtures. Finite900 weight1 admission honors global3/latestONEHeroes/no preemption; slot3 releases in finally. Root, keeper, independent watchdog, board watcher, native scopes and publication helpers join; logs finish EOF/gzip CRC/fsync and known owned PIDs are nonrunning. This proves cleanup, not normal QUIT/allUP.

Only this unique note is strict-SSH own-path commit/pull/pushed. No maintained code changed; no new locked full-build pass is claimed. Exact Git identity, relevant binary diff, owned helper/note patches and exact module/media recovery references retain reproducibility without source/media copies. Per-app CPU/FPS are null. Box ID/state/expiry/create/delete/stop receipt are all null; no heavy capture, WARP, timed benchmark, box, download, deployment, foreign cleanup or spawn occurred. Audits and publication precede result.json, written last. No further admission; ownership is released and this single-task worker stops.
