# Heroes III proof aliases, 2026-12-17

Two closed 7200 actual-cell files were independently compared byte for byte and by SHA-256 before consolidating their duplicate storage. Both original paths remain readable and contain all original bytes:

- `scratch/runs/heroes3-branch-clock-corpus-20261217T7200/native/actual-cells-1461945.jsonl`
- `scratch/runs/heroes3-branch-clock-corpus-20261217T7200/record/actual-cells-1444868.jsonl`

Each is 8,784,697 bytes, SHA-256 `f78427e5ed513d1f002f8968a26225d576bdaf6471742055a57c58930a139352`. Both paths and the permanent donor below now share one read-only inode. They are **shared copies**, not independent physical backups. Original inode/mode/mtime information and the exact recovery proof are retained in `scratch/runs/coordinator-h3-closed-copy-recovery-20261217T2122Z/recovery.json`. The NEW donor path was read back in full and the recipe fsynced before replacing the second alias atomically. A privileged read-only FD census found no open target files. All original paths were checked again afterward.

Keep this donor, its parent KEEP marker, and the recovery recipe permanently:

`scratch/runs/coordinator-h3-closed-copy-recovery-20261217T2122Z/donors/f78427e5ed513d1f002f8968a26225d576bdaf6471742055a57c58930a139352.jsonl`

To recover an independent copy, choose a nonexistent NEW_PATH, then use noclobber redirection to copy the donor and verify the full byte count and SHA-256. Never write into either original alias or the donor. The donor file is mode0400 and its directory0500.

The operation freed 8,790,016 allocated data bytes; metadata savings are excluded. No snapshot, WARP field, API/FP/cell value, gameplay result or performance verdict was changed. The nlink4 memory-dump groups and all hidden-link/KEEP groups were left untouched. Evidence is in `scratch/runs/coordinator-h3-closed-copy-recovery-20261217T2122Z/`; the immutable original 7200 inventory remains unchanged.
