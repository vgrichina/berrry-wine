# Bounded idle-rollout recovery, 2026-12-02

Recovered **0 bytes**. One newly age-eligible rollout was preserved because
complete live-process exclusion could not be proved. This pass is finished;
there was no rescan, polling, compression, or unlink.

The fixed start was `2026-12-02T18:37:35.967Z`. One filesystem metadata query
selected regular `rollout-*.jsonl` files modified after
`2026-12-02T16:13:59.583Z` and before `2026-12-02T16:37:35.967Z` (start minus
two hours). The query's upper comparison includes equality; the sole result
was strictly below the boundary. Earlier candidates were not opened.

The sole result was session `01a23782-aa7f-7bd2-8b56-98ab7f927337`, Myth demo
worker, modified `2026-12-02T16:37:29.487958640Z`. Its final `task_complete`
record and the board's `16:37:24Z` release establish completed worker status.
It held 3,689,529 logical bytes and 3,690,496 allocated bytes. Device, inode,
size, mtime, ctime, link count, and file type matched on the next stat.

The single process sweep examined 235 processes, 1,403 accessible descriptors,
and 182 accessible maps files. No session-command, inode-descriptor, or map
matches were observed, but 351 checks returned permission errors. This is
incomplete coverage, not proof of no readers. The original was preserved
before temporary gzip creation; hash comparison and unlink were never reached.
No alternate privileged route or second attempt was taken.

| Ledger | Bytes |
| --- | ---: |
| Available before pass | 1,521,635,328 |
| Available after preservation decision | 1,517,928,448 |
| Shared-filesystem observed change | -3,706,880 |
| Exact allocated bytes reclaimed by this task | 0 |

Both samples exceed 1,500,000,000 bytes. Concurrent shared-box changes explain
why the observed delta is not a reclamation measurement; continuous floor
compliance is not claimed. No files were compressed or removed.

Evidence: `scratch/runs/20261202-new-idle-window-recovery/`, with census,
selected completion records, conservative recovery script and refusal receipt,
ledger, owned documentation patch, Git publication receipt, and `result.json`
written last. Evidence is capped at 80,000 bytes. An initial bounded metadata
header parse failed because the first JSONL record exceeded 8 KiB; the same
candidate was subsequently parsed with a streaming line reader. An attempted
read-only Git tracked-path check outside the repository was invalid; no Git
operation changed that rollout.

Validation is scoped to the window query, completed-worker evidence, stable
stat, refusal before mutation, ledger arithmetic, documentation whitespace,
and own-path Git publication. No build, game, Boat box, source copies, existing
gzip, SQLite, binaries, or gameplay evidence were touched. Box ID, state,
expiry, creation/deletion times, and stop receipt are all null.
