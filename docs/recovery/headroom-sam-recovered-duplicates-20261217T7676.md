# Closed Sam recovery duplicates, HEADROOM7676

Run: `scratch/runs/headroom-recovered-duplicates-20261217T7676/` (ignored).
This task reclaimed **32,456,704 allocated file bytes** from 77 matching pairs
in the closed NORMAL7536 recovery. Every original path and all 32,262,710
logical bytes per tree survive. Selected unique allocation changed from
**64,913,408 bytes / 154 inodes** to **32,456,704 bytes / 77 inodes**. These
counts include the permanent donor pins without double counting hard links.
Task metadata uses additional disk. Available space immediately around the
operation changed from 1,726,083,072 to 1,757,298,688 bytes; that difference
includes task metadata and concurrent writes and is not the allocation proof.

## Scope and historical evidence

Only matching regular files beneath these exact trees were coalesced:

- `scratch/runs/serious-sam-custody-recovery-20261217T7536/main-v3-recovery/original/`
- `scratch/runs/serious-sam-custody-recovery-20261217T7536/main-v3-recovery/NEW-recovered/`

The 7536 author launcher result is exit0. Its local final audit verifies 77
files and two copies; recovery-v3 and all three custodians have actual awaited
close/exit0/BOTH_EOF receipts, and their recorded process identities are absent.
The preserved platform/stop records agree that `bx_jpkr2ptu` was archived at
2026-12-17T15:45:38.816Z with completed receipt
`stop_ce4fad0ff37cfbff`. The published 7536 note at
`e72feffde1d3172a4fc540a1bf3a155bd3a4017c` is unchanged and ancestral to this
task. This task made no platform or stale endpoint calls.

Both production JSON files still match their pins; all 61 declared files match
their size and SHA-256. The original receipts, remote listings, command
dispositions, endpoint failures, author result, closure and archive proof remain
unchanged. `plan.json` pins the checked metadata and lists every selected old
path, donor pin, SHA-256, byte count and original inode metadata. The independent
downloads remain historical facts. **Their physical copies are now shared**;
this operation does not preserve independent physical redundancy. All recovered
samples remain **UNQUALIFIED** and all game/performance/adoption gates remain open.

## Preservation and verification

Each pair initially had equal 0600 modes, separate same-device inodes, nlink1,
matching size/SHA-256 and a complete byte comparison. All 77 pairs passed;
no mismatch, unknown or nonregular path was changed. The six historical non-file
endpoints were not replaced with files. Seventy-nine fresh privileged `/proc`
scans checked command lines, cwd, mappings, FD paths and selected inode identities
before all work, before every pair replacement and after all work. They found
no readers, writers or path references and no permission errors; disappearing
process/FD entries were recorded separately.

Before each replacement, a fresh exclusive, independently allocated NEW copy
was written using bounded Node reads/writes, fsynced, SHA-256 checked and compared
in full. The proof receipt was fsynced before any coalescing for that pair.
The original donor then received an extra permanent hard link under this run's
`donors/`; the donor inode was made read-only **0400**. A verified temporary
hard link replaced the corresponding NEW-recovered path by atomic rename.
The detached former target was observed with nlink0 and its measured block count
unchanged, then its final held FD was closed. Its measured allocation is the
per-pair reclaimed amount, rather than a free-disk estimate.

After replacement, both old paths and the pin were rechecked for shared inode,
nlink3, 0400 mode, size, SHA-256 and full bytes. A second fresh independent NEW
copy was recovered and verified for every pair. All 154 overwrite-original
attempts were refused. All three `.gz` files passed CRC/decompression checks on
both old copies, the pre-replacement proof, both surviving paths and the fresh
post-replacement recovery. Final checks reread every old path and pin and
authenticate the unchanged historical metadata. Detailed fsynced intent/proof
events and per-row allocation/identity receipts are in `events.jsonl` and
`ledger.json`. Only the task's named temporary recovery copies were unlinked
after successful checks. Copies were sequential; the largest was 9,546,118 bytes.

Hard links share inode metadata. Both old aliases now have donor mtimes and
0400 mode; original modes, mtimes, ctimes, link counts and identities remain in
the ledger. The donor directory is 0500. These permissions prevent ordinary
accidental writes; an owner or privileged process can still change them.
Preserve all old paths, pins, `donors/KEEP.txt`, `plan.json`, `ledger.json` and
the recovery recipe. Never write or chmod a shared alias in place. The task
result explicitly retains both source directories and the donor directory for
the run-pruner's directory-reference retention rule.

## Recover to a NEW independent path

The standalone JavaScript recipe imports only Node built-ins and reads this
run's `plan.json` and permanent pins. It needs no game binaries, source rebuild,
credentials, network or archived box. Choose the row index in `plan.json` and
an unused destination outside both protected trees and `donors/`:

```sh
node scratch/runs/headroom-recovered-duplicates-20261217T7676/recover.cjs INDEX /disk/unused-NEW-path
```

The parent directory must exist. The recipe refuses existing destinations and
protected old paths/pins, including resolved parent aliases; it creates an
exclusive independent inode, restores the recorded original mode on that copy,
fsyncs, verifies SHA-256/full bytes and checks gzip CRC where applicable. It
prints a receipt. A failed partial stays for inspection. An authorized later
task needing a writable old path must verify a NEW independent copy first and
atomically replace that alias; never overwrite the shared inode.

No original7508 data, active7644 outputs, predecessor UNKNOWN scopes, source code,
unique inputs, KEEP bases or credentials were changed. No global pruning,
recursive deletion, unrelated pool search, emulator run, benchmark or box was
used. The 1.5 GB actual disk floor and Sam's active 256 MiB cap were unchanged;
observed free space is not a resource or future-completion guarantee. Only this
note is committed. This task's box ID/state/expiry/create/delete/stop receipt
are all null; the older archived-box receipt above is historical evidence only.
