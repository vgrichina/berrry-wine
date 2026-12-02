# Released-worker disk recovery, 2026-12-02

Run: `scratch/runs/20261202-released-worker-space-recovery/`.
Follow-up to `4c6bc4693`, restricted to worker releases since 17:30 UTC and
newly eligible idle rollouts. Reclaimed **20,279,296 allocated bytes**.
The desired 8 GB headroom remains unmet.

| Action | Allocated before | Allocated after, additional | Reclaimed |
| --- | ---: | ---: | ---: |
| Four identical released Wasm copies | 10,502,144 | 0 | 10,502,144 |
| One idle rollout, lossless gzip | 24,993,792 | 15,216,640 | 9,777,152 |
| Total | 35,495,936 | 15,216,640 | 20,279,296 |

The four `current.wasm` paths belong to `20261202-diablo2-wilderness-encounter`,
`20261202-deusex-first-interaction`, `20261202-claw-first-checkpoint` and
`20261202-caesar3-small-well-route`. All remain present as hardlinks to retained
`scratch/runs/20261202-aoe1-house-completion/current.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes. No result file or referenced module bytes changed.
To split a shared inode later, copy to an owned temporary file, verify its hash,
then rename that copy over the selected path.

The scoped census found eight explicitly released run roots, four fresh modules
and seven retained canonical candidates from the prior recovery plan. Worker
references, process environments, working directories, mapped inodes and open
file descriptors were checked through `/proc`, including other names for the
same inode. Before replacement, size, SHA-256, filesystem, regular-file type,
mode and owner matched; replaced inodes each had one link. Guards were repeated
immediately before atomic hardlink replacement. Individual paths were announced
and released on the board, with premutation metadata in `ledger.jsonl`.

One uncompressed rollout was older than two hours and had no matching active
session process, open inode or mapping:
`~/.codex/sessions/2026/12/02/rollout-2026-12-02T13-02-21-01a236d9-4fc8-7151-a645-0f8b51510afa.jsonl`.
Its verified `.gz` retains the original mtime. Recover with `gunzip` on that
`.jsonl.gz` path. Original size, decoded SHA-256 and exact recovery command are
retained in the ledger and verification record. Existing compressed sessions
and SQLite were untouched.

Independent system `sha256sum`, `gzip -t`, `gzip -cd` and `wc -c` checks passed:
four module pairs share the expected device/inode and bytes, the gzip decodes to
the exact original bytes, and all four original `result.json` hashes and sizes
are unchanged (nine checks). Evidence contains the scoped plan, allocated-byte
ledger, receipt, verification and run-local JavaScript recovery scripts.
An initial unscoped `git ls-files` exceeded Node's output buffer before any
mutation; the tracked-file exclusion was narrowed to `scratch/runs` and passed.

Free space was 1,557,368,832 bytes immediately before mutation and
1,577,549,824 immediately after; independent verification sampled
1,577,467,904 bytes. Concurrent filesystem activity means this observed delta
is distinct from reclaimed allocation. All sampled checkpoints exceeded the
1.5 GB hard floor; headroom above the 1.56 GB gameplay guard remains small.

No repeated prune, broad directory census, `/tmp` deletion or `/dev/shm` access;
no unique evidence/module removal, tracked existing-file mutation, media access,
build, game, download, worker or Boat operation. Box ID, state, expiry and stop
receipt are null. Only this report is published; evidence remains ignored and
below 500 KB. No automatic review rejection occurred.
