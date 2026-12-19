# Closed snapshot headroom, 2026-12-19 (8960)

Three idle, closed Serious Sam 6900 snapshot copies were losslessly archived
with the existing native zstd delta format. Their original allocations totaled
183,988,224 bytes; retained patches occupy 24,576 bytes. Net recovery exceeds
183 MB after task helpers and evidence, with the exact final allocation in
`scratch/runs/game-run-headroom-8960-20261219/result.json`. Observed free space
after archival was 2,132,541,440 bytes; peer activity can change this independently.

Restore the exact original path before using a historical recipe:

```sh
node scratch/runs/game-run-headroom-8960-20261219/recover.cjs /home/user/wine-assembly/scratch/runs/serious-sam-cpu-20261216T6900/snapshot-verify/S.wasnap
node scratch/runs/game-run-headroom-8960-20261219/recover.cjs /home/user/wine-assembly/scratch/runs/serious-sam-cpu-20261216T6900/snapshot-verify/S2.wasnap
node scratch/runs/game-run-headroom-8960-20261219/recover.cjs /home/user/wine-assembly/scratch/runs/serious-sam-cpu-20261216T6900/full450/end.wasnap
```

Coordinate ownership and acquire all three emulator locks nonblockingly before
restoring. Each restore requires room for the complete original file above the
unchanged 1.75 GB runtime floor. The helper validates donor, patch and complete
decoded bytes/length/SHA before publishing without overwriting existing different
bytes, then restores original permissions, UID/GID and timestamps.

Preserve this run's `README.md`, `inventory.json`, `recovery-map.jsonl`,
`patch-*.zst` and `recover.cjs`. Both raw bases must remain unchanged:

- `scratch/runs/serious-sam-cpu-20261216T6900/current-karnak-left.wasnap`
- `scratch/runs/serious-sam-cpu-20261215T6520/serious_sam_demo/end.wasnap`

The worker checked matching stopped/native-zero/both-EOF/no-leak receipts and
absence of their historical process IDs. All selected originals were ordinary
files with one link; donor/target device, permissions and ownership matched.
The privileged process command/maps/open-FD census, including inode aliases,
found zero readers and zero scan errors. Original inode/stat/hash checks and
durable recovery records preceded retirement. Cold reconstruction compared every
original byte, length and SHA before unlink; separate post-retirement streaming
decodes independently rechecked all lengths and hashes. Tiny owned controls
actually restored bytes/metadata and rejected corrupt patches, wrong bases and
different existing targets. No full-size temporary restored copy was written.

All three locks were held only during archival, obtained on the first attempt
within a fixed 600-second queue. The 763 prior recovery-map/inventory files
checked during selection remained byte-identical afterward. Existing recovery
donors, mapped targets, frozen scopes, game media, unique modules/logs/PNGs,
active Glide8944/Demon8952 artifacts and current build files were preserved.
No emulator, game, worker or benchmark box was launched; box ID, state, expiry
and stop receipt are null. No resource guards changed. This is a documentation
commit; no production code or build changes were required.
