# Recover idle Codex rollouts archived on 2026-12-18

The coordinator gzipped 50 completed-worker rollout files under `~/.codex/sessions/2026/12/{17,18}/`. Each was idle for at least two hours, belonged to an already processed completion, had no open file readers, and retained its size, inode, mode and modification time through verification. Current workers and the coordinator were excluded. No session contents were printed or committed.

An independent fresh Node process reopened each new gzip and compared every recovered byte with the original, checking byte count, SHA-256 and gzip integrity. The file, directory and recovery mapping were fsynced before the unchanged raw file was removed. Original mode and timestamps were retained. No raw session history was discarded.

The ordinary AGENTS.md workflow applies: use `zgrep` or `zcat -f` to search compressed histories. Before resuming a thread whose raw file is absent, run `gunzip /absolute/path/to/rollout-...jsonl.gz`, then `codex resume <thread-id>`. Keep the archive if a same-named raw file already exists; investigate the conflict instead of overwriting it.

Evidence and private per-file recovery mappings are in `scratch/runs/coordinator-idle-rollouts-20261218T0444Z/`: `catalog.json`, `recovery-map.jsonl`, `retired.jsonl`, controls and `result.json`. The maps preserve original path, metadata, complete raw and archive hashes, and the independent byte-comparison results. They stay local and ignored by Git.

The first attempt in `coordinator-idle-rollouts-20261218T0438Z` stopped on its staging guard before removing any raw log. Its 4,342,915-byte partial and all failure evidence remain retained. A fresh scope archived smaller files first, using actual verified retirements to make room for the largest file, with the same staging limit.

The successful scope retired 123,838,464 physical bytes and retained 48,599,040 bytes of new gzip files. After both scopes' metadata and the preserved failed partial, the measured net reduction was 70,647,808 bytes before this publication's small metadata and Git storage. Filesystem-wide free-space changes were not credited. This archival work makes no game, corpus, or performance qualification claim.
