# Bounded disk recovery, 2026-12-02 17:57 UTC

Run: `scratch/runs/20261202-disk-live-headroom/`.
Read previous recovery results `4c6bc4693` and `86d3a0b7d` first; their exhausted
prune and broad directory censuses were not repeated. This pass reclaimed
**19,050,496 allocated bytes**. Neither the immediate 150 MB target nor the
desired 8 GB headroom was achievable from the eligible candidates.

| Action | Allocated before | Additional allocation after | Reclaimed |
| --- | ---: | ---: | ---: |
| Five released identical Wasm copies | 13,127,680 | 0 | 13,127,680 |
| One newly idle rollout, gzip | 16,699,392 | 10,776,576 | 5,922,816 |
| Total | 29,827,072 | 10,776,576 | 19,050,496 |

Immediately before mutation, free space was 1,518,288,896 bytes; immediately
after it was 1,529,364,480 bytes. Independent verification sampled
1,544,269,824 bytes. Concurrent worker writes and releases affect free-space
delta; reclaimed allocation is calculated from file blocks. All sampled
checkpoints exceeded the 1,500,000,000-byte floor. Gzip workspace admission
reserved the full uncompressed size plus 2 MB above that floor.

The scoped census covered nine explicitly released run roots since 17:48 UTC
and seven retained canonical modules. Five fresh `current.wasm` copies in
`20261202-claw-compact-checkpoint-snapshot`, `20261202-caesar3-first-working-well`,
`20261202-diablo2-wilderness-consequence`, `20261202-cavestory-first-polar-star`
and `20261202-elasto-apple-flower-return` matched the retained
`scratch/runs/20261202-aoe1-house-completion/current.wasm`: 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Every path remains present, sharing that canonical inode. Size, SHA, filesystem,
mode and ownership matched before replacement; each replaced inode had one link.
Checks of process commands, environments, working directories, file descriptors
and mappings found no reader, writer or worker reference, including inode aliases.
Guards were repeated immediately before replacement. To split a shared inode,
copy to an owned temporary file, verify its hash, then rename over the owned path.

One rollout became eligible just after the initial plan: idle more than two
hours, with no matching active session process, open inode or mapping:
`~/.codex/sessions/2026/12/02/rollout-2026-12-02T14-42-12-01a23734-bc1d-7a62-ac6e-e9017785ff54.jsonl`.
Its `.gz` retains the original mtime. Recover with `gunzip` on that `.jsonl.gz`
path. Original size, decoded SHA-256, metadata and recovery command are in the
ledger; decompression was verified before removing the original plain file.

The current grower census found 72 plain rollouts occupying 937,291,776 bytes.
The largest was the live coordinator rollout, about 666 MB and modified within
the last minute; it was excluded. Other large plain rollouts were younger than
two idle hours. Only metadata was read for those active/ineligible files.
Prior results already established that allowed temporary cleanup and pruning
cannot supply gigabytes; neither census was repeated and no pruning was applied.
Further substantial headroom needs additional storage or a separate owner decision
about protected retention. This task stopped after its single bounded cleanup.

Independent system `sha256sum`, `gzip -t`, `gzip -cd`, `wc -c` and inode checks
passed all 41 checks: five module pairs, one gzip and 35 unchanged result,
recovery, patch and snapshot pins from the newly released roots. Every unique
module, snapshot and evidence file was preserved. The run retains the plan,
before/after grower metadata, small ledger, receipt and verification.

No build, game, download, worker, Boat operation or automatic review rejection.
No access or mutation to the rejected temporary census file or watcher 2063117;
no temporary/devshm cleanup, media, SQLite, ascii paths or foreign WIP changes.
Box ID, state, expiry and stop receipt are null. Only this report is committed;
bounded evidence remains ignored in the run directory.
