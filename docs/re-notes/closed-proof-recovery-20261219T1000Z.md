# Closed compiler proofs and Git storage — 2026-12-19

The operations below recovered disk space without changing current build bytes,
game media, snapshot bases, source history or old result records. Evidence and
recovery helpers remain under the named `scratch/runs/` directories. They do
not establish game playability or performance.

## Retired duplicate WinQuake baseline paths

`coordinator-win-canonical-copies-20261219T0950Z` retired only these two closed
run copies from `winquake-gdi-colors-9200-20261219`:

| Retired path | Bytes | SHA-256 | Retained exact donor under `coordinator-main-sync-20261219T0800Z` |
| --- | ---: | --- | --- |
| `canonical-facts.json` | 3,721,801 | `df11f98a8584477073fd1577f0be643c3448c5e2196695fb1eb4924cfa8d6df9` | `tested-facts.json.gz` |
| `canonical.wasm` | 2,916,941 | `914ddd74137bfd979ad406de214ab170bd9539ecf5be7b4c431bc20a6d52e642` | `tested-module.wasm.gz` |

Worker 9280 confirmed that its controls had closed and no new work depended on
those paths. Under the build lock, an independent child compared every decoded
byte, file identities remained stable, and the privileged reader scan found no
readers or errors. The recovery map and helper were durable before retirement.
The decoded donors and current raw build files were checked again afterward.
Immediate allocated recovery was 3,727,360 bytes: the module had shared storage
with the current build, whose path and bytes remained present.

Before an offline historical consumer needs either retired path, restore it:

```sh
node scratch/runs/coordinator-win-canonical-copies-20261219T0950Z/recover.cjs /absolute/mapped/path
```

The helper requires an absent mapped target, checks compressed and decoded
hashes and length, and requires space for the whole restore above the owner
floor. Keep both donor archives and `recovery.json`/`recover.cjs`. This recipe
does not reopen any historical game process or endpoint.

## Eleven identical closed facts files

`coordinator-closed-facts-sharing-20261219T1000Z/inventory.json` maps eleven
closed facts paths in MCM 9184, Disciples 9128/9144, Quake 9176, open-tier 9160,
Drakan 9152/9168, Hyperball 9120, Anno 9104 and SC3000 9136. Each contains the
same 3,721,801-byte payload, SHA-256
`b3cada0453ce651bc4d7f625424db4f74ff45110e8f3d952935c1f6fc947f337`.

All paths and bytes remain. Six paths were replaced with hard links to the
retained immutable payload after full byte comparisons, complete alias mapping,
stable file checks and a privileged zero-error/no-reader check. The three prior
inodes now share one, recovering 7,454,720 allocated bytes. The current build
facts file was not part of this operation.

Before changing any selected file in place, obtain a private copy:

```sh
node scratch/runs/coordinator-closed-facts-sharing-20261219T1000Z/recover-private-copy.cjs /absolute/selected/path
```

The helper verifies its recorded hash and restores a private inode and retained
metadata only when the complete copy fits above the disk floor. Keep the
inventory, recovery map and helper. Earlier recovery maps remain unchanged.

## Loose Git objects

`coordinator-loose-object-pack-20261219T1003Z` packed 100 existing loose objects
into a standalone Git pack, recovering 20,385,792 bytes before small evidence
metadata. The subsequent `coordinator-loose-object-pack-20261219T1005Z` packed
the remaining 1,251 loose objects, recovering another 25,063,424 bytes before
small evidence metadata. Free space was 1,542,217,728 bytes at its completion.

For each operation, the pack checksum, strict index and complete pack inventory
were verified and synced before the corresponding redundant loose copies were
retired. Every selected object's payload was then read through Git and compared
byte for byte with its original decoded payload; refs were checked unchanged.
Existing packs, history and unique evidence were retained. No expiry, history
rewrite or blanket pruning was performed. Git reads the original object IDs
normally from the verified packs; no source reconstruction is needed.
