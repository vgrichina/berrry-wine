# Completed Codex rollout compression — 2026-12-19, task 9408

The authorized completed-session set could not supply 200 MB or unblock the
Settlers 9400 browser admission. Four logs reclaimed **3,239,936 allocated bytes**.
Actual `/home` availability was 1,530,261,504 bytes at the metadata inventory and
1,531,629,568 bytes after verification; concurrent session writes reduce the net
filesystem gain. The 1,500,000,000-byte floor was unchanged. Settlers subsequently
required 1.65 GB admission, so it still needed about 118 MB at that observation.

Evidence: `scratch/runs/game-headroom-cleanup-9408-20261219/` (ignored).
`inventory.json` records every raw rollout, exclusion, source metadata, processed
completion ledger and earliest age eligibility. Of 1,177 existing gzip archives
and 22 raw rollouts, only five raw logs met the initial age/completion filter.
No preexisting gzip/raw pair was present among those five.

Archived thread IDs:

- `01a28d8f-2296-71d3-b59e-74656ad4699c`
- `01a28d9c-30b2-7172-b50a-342c4e31a835`
- `01a28da9-6e61-78d2-a297-63cd1459c651`
- `01a28b35-3544-7c50-a84c-fc943ccf734b`

Each per-thread `recovery-map.json` names the exact original and adjacent
`.jsonl.gz`, raw/archive SHA-256, byte sizes, permissions and original timestamps.
Exclusive archives and recovery maps were synced before raw retirement. Every
original byte was compared with an independently decoded on-disk archive, whose
gzip CRC and SHA-256 were checked. Privileged scans found no raw/archive FD,
mapping or live session identity before compression and before retirement;
source inode, size, mtime, ctime and link count remained stable. A second cold
decode checked the archive after retirement.

The reused Date-based timestamp assignment rounded sub-millisecond mtime and
tripped the final assertion after successful byte verification and raw
retirement. Original failure logs remain intact. `finish.cjs` independently
reverified all four archives, corrected timestamps using numeric seconds at
Node/POSIX microsecond resolution, checked permissions and wrote receipts.
Original numeric timestamps remain in the inventory/maps; `verified-summary.json`
records the small timestamp precision differences and final successful checks.

The Dec 18 rollout for `01a28726-55a7-7da1-8540-902a40948998` was left RAW:
privileged scan found PID 1646881 holding FD 73. Other raw logs were younger
than two hours or belonged to protected/live sessions. No active root, Settlers,
cleanup session, game input, source/WIP, tooling database/cache, existing recovery
map, memory donor or held game scope was changed. No game, benchmark, build or
box was run, and no emulator lock was taken.

## Standard recovery

Follow `ops/README.md`, “Old Codex sessions are gzipped.” Locate the named archive
in its per-thread recovery map. Ensure enough space for the entire decoded raw
file above the current owner floor, then run:

```sh
gunzip /home/user/.codex/sessions/YYYY/MM/DD/rollout-EXACT-NAME.jsonl.gz
codex resume THREAD-ID
```

Use the exact path and thread ID from the map, rather than the placeholders.
Search archived history with `zgrep` or `zcat -f`. Preserve the archives, inventory
and per-file maps. Recovery instructions also appear verbatim in each map.

The current safe set is exhausted. More capacity requires separately authorized
storage or session logs becoming both two-hour idle and free of all live
references; the open Dec 18 log cannot be treated as available space. Even the
entire initial five-file set held only 6,818,475 raw bytes. The next processed
young rollout first reaches two-hour age at approximately 12:25 UTC and is only
4.36 MB raw, so waiting within this task's bound cannot supply the shortfall.
