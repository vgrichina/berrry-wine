# Closed worker log recovery — 2026-12-18

To recover a named archived log, use `zcat -f <path>.jsonl.gz` for reading, or `gunzip <path>.jsonl.gz` before a tool that requires the original raw pathname. Do not overwrite an existing raw file. Recovery restores the original opaque bytes; do not parse and reserialize JSON as a substitute.

The coordinator losslessly archived 13 closed Codex rollouts and 57 closed worker event logs. Before each raw file was retired: its processed completion and stable identity were checked, active readers were excluded with a privileged file-descriptor census, gzip was fsynced, a separate cold process compared every recovered byte/count/SHA-256 and checked gzip integrity, and a durable per-file recovery mapping was written. Files with readers were left untouched. Worker result and notification documents were not rewritten.

Evidence and the exact source/archive names, hashes, original metadata and cold proofs are in:

| Run under scratch/runs/ | Archived files | Net recovered bytes after run metadata |
| --- | ---: | ---: |
| coordinator-idle-rollouts-20261218T0630Z | 13 rollouts; one reader skipped | 71,323,648 |
| coordinator-closed-worker-events-20261218T0636Z | 13 event logs | 8,155,136 |
| coordinator-closed-worker-events-20261218T0638Z | 44 event logs | 71,114,752 |

Each directory contains `recovery-map.jsonl`, `retired.jsonl`, controls and `result.json` written last. Totals exclude this documentation publication and later activity. The first two manual batches selected processed terminal workers idle at least 30 minutes; the third used two hours. Automatic watchdog policy was unchanged. No game media, gameplay captures, snapshots, WARP recordings, runtime source, Git objects or game-run evidence was removed.
