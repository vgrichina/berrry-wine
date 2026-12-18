# Exact recovery of coordinator preimages

Five closed coordinator backup gzip files from refills 7804, 7812, 7820, 7828 and 7836 are represented by literal JSON change recipes against an independent permanent anchor. The live completion ledger and all worker inputs remain unchanged.

Keep `scratch/runs/coordinator-headroom-preimage-deltas-20261218T0254Z/`, including `KEEP.json`, `anchor-7796.json.gz`, every `recipe-*.json` and `restore.cjs`. The old refill7796 anchor is also retained separately. The new anchor has one link and is a distinct inode. Adjacent `.gz.recovery.json` locators identify each original file and its exact expected length and SHA-256.

Restore to a new owned path with:

```sh
node scratch/runs/coordinator-headroom-preimage-deltas-20261218T0254Z/restore.cjs RECIPE_JSON NEW_OUTPUT
```

The tool uses exclusive creation, checks the anchor, reconstructs the exact original raw JSON, reproduces its original gzip and checks both full hashes before writing. Gzip levels 9 and 6 and the original trailing newline are recorded separately. The verified encoder was Node v20.20.2 / zlib 1.3.1-e00f703 on Linux; another encoder is accepted only if it reproduces the recorded gzip SHA-256 exactly.

Validation: five separate cold child restores wrote and fsynced new files; every original gzip byte and raw JSON identity matched. Existing-output, altered-anchor and wrong-encoder controls refused without altering output. Privileged read-only file-descriptor census precedes retirement and must have no readers or scan errors. Recovery maps and directories are fsynced before any old gzip is retired. Exact measured allocation, process receipts and final outcome are in the run result; filesystem free-space drift is not credited as savings.

Read-only preparation initially assumed no trailing newline and default gzip level; actual byte comparisons identified and retained each original format instead. No game state, failed result, code qualification or timing claim is changed.
