# Closed proof and transcript recovery, 2026-12-19 08:29 UTC

To keep original game runs above the owner's 1.5 GB disk floor, five duplicate build proofs now share identical file contents. All ten named proof paths remain readable and pass full SHA-256 checks. Allocated space recovered is 16,404,480 bytes gross; metadata costs are separate.

The immutable inventories, full byte comparisons, privileged zero-error file-descriptor checks, original metadata and recovery maps are retained in these gitignored runs:

- `scratch/runs/coordinator-closed-twin-sharing-20261219T0822Z/`: the closed Disciples 9128 and Motocross Madness 9184 executed snapshot modules.
- `scratch/runs/coordinator-closed-facts-sharing-20261219T0826Z/`: closed Drakan 9152 and 9168 compiler facts.
- `scratch/runs/coordinator-closed-quake-proof-sharing-20261219T0828Z/`: closed Quake 9176 production module, compiler facts and executed snapshot module, paired with the corresponding closed Motocross Madness proofs.

**Before editing either an anchor or a target**, run the corresponding directory's `recover-private-copy.cjs` with that file's absolute path. It restores a private copy and retained metadata; do not modify an inode shared by another retained run. These operations changed no proof bytes, old result files or game media.

Four processed, terminal worker transcripts idle for at least two hours were losslessly archived in `scratch/runs/coordinator-idle-rollouts-20261219T0829Z/`. Its `recovery-map.jsonl` names the exact session paths and original metadata. Each complete gzip was independently decoded and compared byte for byte before the unchanged raw file was retired, with stable file identity, no readers and durable archive/map writes. Existing destinations and corrupt gzip controls were rejected. A separate postcheck decoded all 24,252,948 original bytes and checked length, CRC and SHA-256. Net recovery was 10,637,312 bytes before final small metadata writes.

The sessions are Pocket Tanks 9088, Enigma 9096, headroom 9112 and Hyperball 9120. Before resuming one, use `gunzip` on its exact mapped `.jsonl.gz` path. Read-only searches may use `zgrep` or `zcat -f`. Keep the recovery maps and archives. Frozen Spelunky 7852 and Moto Racer 8552 transcripts were excluded.

The earlier 08:20/08:24 compression attempts stopped on ordinary space checks before creating any transcript archive or retiring any raw transcript. The final archive retained the same 1.5 GB floor plus 16 MiB reserve, after duplicate proof sharing increased actual free space. The first Drakan sharing scope skipped its files because the launching shell itself contained their root names; the later scope ran after that process was gone and repeated the same reader checks.

Full postcheck: `scratch/runs/coordinator-closed-recovery-postcheck-20261219T0830Z/result.json`. It verifies ten shared proof paths and four complete transcript archives. Current game-worker outputs, production sources, game binaries, prior recovery maps and all frozen scopes were preserved. No game performance or new playability result is claimed by this storage work.

## Generated compiler intermediate, 08:36 UTC

The private generated `build/combined.wat` (28,711,435 bytes) was cold-verified and retained as a 4,835,738-byte gzip before its raw copy was retired. This ran under `/tmp/wine-build.lock`, with stable file identity, privileged zero-error/no-reader checks, a complete independent child byte comparison, durable recovery metadata and a full decoded postcheck. Production WASM, compiler facts and map hashes were unchanged. No source or current game output was modified.

Evidence and restore helper: `scratch/runs/coordinator-derived-combined-wat-20261219T0836Z/`. Before an old consumer needs that exact generated text, run its `recover.cjs`; it requires an absent destination and sufficient space above the owner's floor, verifies the archive and decoded bytes, and restores metadata. A normal `tools/build.sh` regenerates a current-source intermediate instead. Keep the gzip and recovery metadata. This is separate from the idle-transcript archive's unchanged reserve rules.
