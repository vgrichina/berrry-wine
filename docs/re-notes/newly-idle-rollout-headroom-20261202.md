# Newly idle rollout headroom, 2026-12-02

Run: `scratch/runs/20261202-newly-idle-rollout-headroom/`.
One bounded metadata pass at **18:13:59.583 UTC** found **zero eligible plain
rollouts**. This task compressed no files and reclaimed **0 allocated bytes**.
The owner's desired **8,000,000,000 bytes free remains unmet**.

Read `CLAUDE.md`, current repository and user `AGENTS.md`, the workflow evidence
rules, ops README “Old Codex sessions”, and the prior
`20261202-disk-live-headroom/result.json` and exact `ledger.jsonl` first.
The pass examined only rollout filename/stat metadata in today's session
directory, selecting last writes in **15:57:00.000 through 16:13:59.583 UTC**
(upper bound exclusive: strictly over two hours idle). No plain file matched.
No additional previously excluded completed-worker rollout had a new safe
inactivity fact available to justify expanding this selection.

An exact metadata check of the prior ledger's excluded session
`01a2375b-91be-7773-9072-6936191092c5` found its plain path absent and its
`.jsonl.gz` present: 3,690,256 logical bytes, **3,690,496 allocated bytes**,
device 64769, inode 1711071, retained mtime 16:05:18.186 UTC. This preexisting
gzip was neither modified nor credited as this task's recovery. Its content
was not read or independently verified here. Recover, when needed and with
sufficient disk reserve, with:

```sh
gunzip '/home/user/.codex/sessions/2026/12/02/rollout-2026-12-02T15-24-37-01a2375b-91be-7773-9072-6936191092c5.jsonl.gz'
```

| Checkpoint | Task-owned compression | Reclaimed allocation |
| --- | ---: | ---: |
| Before bounded pass | 0 files | 0 bytes |
| After bounded pass | 0 files | 0 bytes |

Free space at the pass was **1,520,377,856 bytes**, above the
1,500,000,000-byte floor. No gzip workspace was allocated. Final free space
is recorded in `result.json`; concurrent writes mean free-space changes do
not measure this task's recovery.

The exact prerequisite for any later compression is a still-plain rollout
newly crossing two hours since its last write, or an exact previously excluded
completed-worker rollout with newly established inactivity. Before mutation it
must have proven completion/idleness, no matching active session or process,
reader, writer, open inode or mapping, stable inode/stat, and conservative
temporary-space reserve above the floor. This pass did not wait for or rescan
later eligibility. No candidate was claimed or mutated.

No broad census, prune, hardlink cleanup, temporary cleanup, rejected path or
watcher access, SQLite, media, module, snapshot, WARP, foreign WIP, build,
game, download, worker or Boat operation occurred. No production scripts
changed. There were no automatic review rejections. Box ID, state, expiry
and stop receipt are null. Only this note is published; small pinned evidence
remains in the ignored run directory.
