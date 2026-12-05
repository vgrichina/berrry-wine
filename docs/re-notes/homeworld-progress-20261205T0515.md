# Homeworld: qualified input loaded; fleet action not achieved

Evidence: `scratch/runs/homeworld-progress-20261205T0515/`.

The requested new fleet action was **not achieved**. S20655 loaded and acknowledged one administrative ping while frozen. No step, gameplay input, screenshot, authentic save or UI reload followed. The runtime scope then closed; its terminal receipt could not be written. Tactics remains INCOMPLETE. The proposed Sphere formation was never issued and is not progress. Earlier drone destruction is not recounted.

Guest input and read-only inspection serve Windows 98 emulator compatibility. No WASNAP was generated, and no WARP/CPU capture, patch, cheat, forced call, production code change, worker or box was used. No automatic review rejection occurred. The closed runtime was not retried and its endpoints were not contacted again.

## Qualified input and recovery before guest

Started only from qualified 0427 S20655, SHA-256 `ecf58c88ca6ed37c9f4062ffcd4503c4f3f41fffda0bb758d75df0592402befd`. The load log establishes loading, not a new continuation-image qualification. The existing qualification remains the 0427 result. Latest 044605 S21226, SHA-256 `fb6e334ab261383a9c773b7efd17a4d55c164db3c44e016a4557140105182221`, was retained and hash-checked; it remains UNQUALIFIED and was never loaded here.

The exact historical CLI arguments are retained in `ordinary2/runtime.json`: argv0 `/usr/bin/node`, Node v20.20.2, executable SHA-256 `6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`; module `homeworld-progress-20261205T0123/current.wasm`, SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. The original batch clock, seed, save-vfs path/suffix and other fingerprint arguments were unchanged. Actual compiled twin SHA-256 `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea` matched before use. No fingerprint override was used.

Before either supervisor and again before the sole guest, `preflight.cjs` independently reconstructed all 115 unique historical guest-host files from 0404 Git commit `d818b06721b20534dc93eff0cbe04440709edc0a` plus its retained `ordinary/source.patch` and `ordinary/runtime-new-files.patch`. Every reconstructed SHA-256 matched the retained loaded-source inventory. Changed historical hosts compile in memory; shared files were not overwritten. All 38 predecessor media/module/checkpoint/save pins matched.

The actual native relative-import closure plus controller was also independently Git-recovered BEFORE guest: `tools/native-supervise.cjs`, `tools/native-proc.cjs`, `lib/cli-child-observation.js`, and `test/control-session.js`. `all-host-recovery.json` records exact Git bases and hashes; `native-source.patch` records their binary diff. All four still matched after closure. Physical native checks do not freeze shared files against later mutation. This task corrects the previous worker's recovery timing gap without retroactively qualifying that worker.

## Supervision, disk refusal and cleanup

Explicitly used NEW whole REMAINING reservation `scratch/usage-watch/goal12-refill-20261205T0515-reservation.json`, 129,353,087 bytes, superseding obsolete totals only. Admission required 6,129,353,087 actual free bytes. The 6,000,000,000-byte floor was unchanged. Initial read-only sampling observed only 5,904,732,160 free bytes; no run artifacts were written until headroom recovered. Shared-box disk availability later fluctuated again.

The first native scope waited on slot 1 with blocking `flock -w 900`. I cancelled it before any controller or guest started to use free slot 2. Its terminal receipt records supervisor SIGINT, target SIGTERM, and no tracked leaks. This was a cancelled preguest waiter, not a failed guest retry.

The fresh slot-2 scope used the same finite 900-second lock and 1,800-second native deadline with 15-second cleanup allowance. Exactly 512 MiB needs one weighted global slot. After a 38,029 ms headroom wait it admitted at 6,140,522,496 free bytes. All recovery checks passed again before spawning guest PID3915229. The sole command was a successful ping at S20655. Before further commands were issued the native scope ended, and `supervisor.log` reports the before-write guard refusing the terminal receipt at `tools/native-supervise.cjs:298`. `native/receipt.json.pending` is empty. No normal controller closure or terminal native receipt survives; guest exit, native exit, termination cause and tracked-leak receipt remain UNKNOWN. A successful load/ping does not prove a successful runtime or durability.

The run-local guard enforces an 8,000,000-byte runtime limit inside the 10,000,000-byte task cap, preserving 2,000,000 bytes for finalization; its negative over-cap test passed. It also checks the actual 6 GB floor before guarded writes and refuses new `.wasnap` writes. The receipt refusal is preserved, not repaired or bypassed. No source/media staging or retained-input deletion was performed. All qualified/open inputs remain retained, archive NONE.

Post-closure read-only process-table inspection found the known guest and both supervisors absent and no process referencing this run's executable paths. No emulator slot lock remained at that inspection. This is process-absence evidence, not a replacement for the missing tracked-leak receipt. The board watcher is released during finalization. Box ID/state/expiry/stop receipt are all null. Documentation only; no code build was required. Evidence `result.json` is written last. Overall HARNESS-ERROR; no new fleet progress, durability or objective-completion claim.
