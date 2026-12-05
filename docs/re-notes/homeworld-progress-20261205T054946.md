# Homeworld: Sphere order not achieved, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T054946/`.

The requested Sphere formation order and persistence verification were **not achieved**. I personally viewed seven selected Scouts and the current objective, `[INCOMPLETE] Destroy Target Drones using tactics`, in `start.png` and `objective-before.png`. No new objective completion or useful fleet order is claimed. The runtime closed before the formation submenu could be inspected; no Sphere selection, authentic save export or UI reload occurred.

Guest input and read-only inspection serve Windows 98 emulator compatibility. No new WASNAP, WARP/CPU capture, guest patch, cheat, forced call, production code change, worker or box was used. The closed 0515 runtime was never contacted. This task's failed scope was not retried.

## Recovery and admission

Used only qualified 0427 S20655, SHA-256 `ecf58c88ca6ed37c9f4062ffcd4503c4f3f41fffda0bb758d75df0592402befd`. The retained 044605 S21226 remains UNQUALIFIED and was not loaded. All 38 predecessor checkpoint/media/module/save pins matched before startup and after closure; all qualified/open inputs remain retained.

The coordinator's VALID `goal12-next-20261205T054946-homeworld-reservation.json` reserved the whole actual active batch: 75,000,000 bytes above the unchanged 6,000,000,000-byte floor. Guest admission observed 6,109,691,904 free bytes, exceeding the 6,075,000,000-byte requirement. Exactly 512 MiB uses one global weighted slot; slot 3 was held through blocking `flock -w 900` before guest creation. The native deadline was finite, 900 seconds, with a 15-second cleanup allowance. Native disk supervision used a conservative 6,005,000,000-byte stop threshold; guarded writes retained the 6 GB floor. The task cap is 10 MB including a 2 MB final reserve, with an 8 MB runtime write limit.

Before native supervision and again before guest startup, `preflight.cjs` independently reconstructed all 115 historical guest-host identities from 0404 Git commit `d818b06721b20534dc93eff0cbe04440709edc0a` and retained binary source/new-file patches. The native relative-import closure plus controller was also recovered from Git and binary diffs before guest: `tools/native-supervise.cjs`, `tools/native-proc.cjs`, `lib/cli-child-observation.js`, `test/control-session.js`. Physical native source checks do not freeze concurrent changes. All four still matched after closure. Run-specific untracked harnesses have an owned new-file patch.

Preserved `/usr/bin/node` v20.20.2 and exact historical runtime fingerprint arguments, including original save-vfs path/suffix, with only snapshot-load changed. Retained module SHA-256 is `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`; the actual compiled twin matched `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`. All 115 actual loaded historical sources matched.

## Personally inspected evidence and closure

S20655 loaded; +20 to S20675 produced `start.png`, personally viewed. It shows seven selected Scouts and the original context menu. Two Escape inputs closed the menu; `objective-before.png` at S20735 shows the still-INCOMPLETE objective. An attempted right-click used incorrect `mousedown:...:right` syntax, which the ordinary parser treats as a left click. `formation-before.png` at S20785 still shows seven selected Scouts; it does not establish a formation-menu selection or useful order. This input mistake is retained explicitly. A later batch using the correct `rmousedown`/`rmouseup` syntax was queued, but no corresponding ACK or screenshot exists; it is not claimed delivered. All 21 acknowledged controls succeeded; the last ACK is a frozen ping at S20785.

The supervisor log reports `Error: beforewrite guard` at the native terminal-receipt write. `ordinary/native/receipt.json.pending` is empty. No guest closure record or native terminal receipt survives. Guest/native exit, precise termination cause, tracked-leak receipt and the minimum free-disk interval are UNKNOWN; neither floor compliance throughout the run nor normal closure is claimed. The currently recovered disk sample does not repair that missing evidence.

Post-closure process inspection found the known supervisor, guest and sender absent, and all three global slot probes available. These are process-absence observations, not a substitute for the missing tracked-leak receipt. No stale endpoint was contacted after failure recognition. The board watcher is released during finalization. Rejected cleanup and SQLite files remain untouched; no automatic review rejection occurred in this task. No retained inputs were archived or removed. Box ID/state/expiry/stop receipt are all null.

Documentation only; no code build was required. Final metadata is written last. Overall HARNESS-ERROR; no fleet progress or durability claim.
