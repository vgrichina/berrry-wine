# Disk headroom recovery, 2026-12-02

Run: `scratch/runs/20261202-disk-headroom-recovery/` (ignored evidence).

Actually reclaimed **79,450,112 allocated bytes**: 70,901,760 from 26 identical
released Wasm copies and 8,548,352 from two idle rollouts. `/home` free space
rose from 1,576,128,512 bytes at 17:21:06 UTC to 1,649,205,248 bytes at independent
verification. Concurrent workers share this filesystem; the observed free-space
delta is not the task's reclamation count. The 1.5 GB floor held at sampled
checkpoints. The requested 8 GB headroom was not achieved.

Read `CLAUDE.md`, `docs/agent-workflow.md`, the storage/rollout/prune sections of
`ops/README.md`, TODOS Dashboard requests and the previous
`20261202-disk-recovery-owner` report before acting. That pass had reclaimed
309,657,600 bytes at 16:32 UTC. This pass restricted Wasm work to newly released
roots since that report; it did not repeat the already exhausted older-module
deduplication or source-archive removal work.

## Actions and recovery

- Ran `ops/prune-runs.js scratch/runs --keep-ext=.wasm,.iso --min-age-days=1
  --keep-latest-images=1 --keep-read-days=3` in dry-run mode: zero eligible files.
  No prune apply or evidence deletion.
- Two rollouts were untouched for more than two hours, with no matching session
  process, open descriptor or mapped reader. Each was individually announced on
  the board and losslessly gzipped. Original inode metadata, decoded SHA-256,
  sizes and exact `gunzip` recovery commands are in `plan.json`, `ledger.jsonl`
  and `receipt.json`. No SQLite file was changed.
- Hashed 41 modules in newly released run folders and replaced 26 ordinary
  duplicate inodes with hardlinks to identical retained modules. Required equal
  SHA-256, size, filesystem, mode and owner; excluded tracked files and current
  process references, descriptors, working directories and mappings. Rechecked
  metadata/readers immediately before replacement. Every referenced path and
  tested byte remains available. To split a shared inode later, copy to an owned
  temporary file, verify its hash and rename over the desired path.
- An independent postflight used system `sha256sum` on both paths of every
  hardlink, checked shared device/inode and original size, and ran system
  `gzip -t` plus `gzip -cd` with decoded hash/size checks on both rollouts.
  All 28 checks passed; see `verification.json`.

Every changed closed path received individual OWN/RELEASE board entries and a
premutation ledger record. The implementation and receipts live only in the run.
No build, download, game, benchmark, remote box or additional worker was started.
Only this new report is committed; no existing tracked files were changed.

## Remaining space and next lever

The compact before/after census covers `scratch/runs`, per-task modules,
`scratch/perf-suite`, build, `/tmp`, `/dev/shm`, Codex sessions, node_modules and
stray staging/repository directories. Hardlinks make independent directory totals
non-additive; `after-du.txt` measures runs before perf-suite in one invocation.
Runs account for roughly 22 GB, sessions roughly 9 GB, with additional perf-suite
storage. The prior report documents another roughly 16.65 GB of protected game
media; `test/binaries` was not rescanned or touched. History SQLite, compressed
sessions, unique snapshots/replays/logs and tested modules remain protected.

`/tmp` is only about 17 MB. Its remaining ordinary files include coordinator
state and unique receipts without disposal/recovery authorization. The previous
pass had removed old dead socket directories less than an hour earlier; no
repeat removal was justified. `/dev/shm` was censused only, including preservation
of all `ascii-*` markers. Private system temporary directories were unreadable
and untouched. Foreign Army Men stages, backup/source copies and installed
dependencies were preserved: their ownership/recovery was not established, and
their measured sizes cannot close the multi-gigabyte gap anyway.

At the verification checkpoint, reaching even decimal 8 GB required another
6,350,794,752 bytes; reaching 8 GiB required 6,940,729,344 bytes. No proven safe
candidate of that scale exists within the authorized levers. The next safe
incremental lever is the normal idle-rollout gzip pass as more finished sessions
cross two hours, with fresh writer checks, plus duplicate modules from subsequent
explicit worker releases. Substantial headroom needs additional storage or
owner-selected retention changes for protected media/evidence with verified
recovery; this report authorizes neither deletion. Seven-worker coordination and
the measured reclamation were posted to the board.

No remote box: ID, state, expiry and stop receipt are all null. No automatic
review rejection, public deployment or foreign WIP modification occurred.
