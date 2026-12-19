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

## Additional closed proof storage

The following operations retain exact recovery inputs. Their reported savings
are allocation measurements before small final metadata, not a promise of free
space remaining after other agents write files.

| Run under `scratch/runs/` | Change | Recovery requirement |
| --- | --- | --- |
| `coordinator-idle-rollout-20261219T1024Z` | One processed, terminal session idle over two hours: exact gzip, 3,080,192 bytes net before final metadata | Consult `recovery-map.jsonl`; gunzip its named `.jsonl.gz` before resuming the session. |
| `coordinator-closed-ledger-sharing-20261219T1030Z` | Eleven closed proof paths share four exact payloads; seven replacements, 4,669,440 bytes recovered | Run that directory's `recover-private-copy.cjs ABSOLUTE_SELECTED_PATH` before any in-place write. |
| `coordinator-closed-small-proof-sharing-20261219T1037Z` | Eighty-nine closed proof paths share 37 payloads; 52 replacements, 352,256 bytes recovered | The same private-copy requirement applies, using this directory's helper and map. |
| `coordinator-closed-dedup-backups-20261219T1040Z` | Thirty-six historical coordinator backups reconstructed exactly from a retained later backup; 5,652,480 allocated bytes retired | Run this directory's `recover.cjs ABSOLUTE_MAPPED_PATH` before a historical consumer needs the raw backup. |
| `coordinator-earlier-dedup-backups-20261219T1043Z` | Another 125 historical coordinator backups recovered by the same full-byte method; 8,818,688 allocated bytes retired | Use this directory's own `recover.cjs` and map. |
| `coordinator-closed-ledger-archives-20261219T1044Z` | Eighteen unique closed WinQuake 9288 source ledgers stored as exact gzip; 7,307,264 bytes net before metadata | Restore the raw path with this directory's `recover.cjs ABSOLUTE_MAPPED_PATH` before running a raw-only historical audit. |

**Keep `scratch/runs/coordinator-refill-20261219T9296/supplement-before.json`
unchanged.** It is the shared recovery donor for the 1040/1043 backup maps,
SHA-256 `394753ab0e5fe169a82b1e0e82b015bfec59d8390fff384cb0a8fa1eb32f71ff`.
Keep every associated map, helper and gzip. Recovery was checked against every
original byte before retirement; old result records were not rewritten.

The earlier `coordinator-closed-ledger-archives-20261219T1032Z` attempt retired
zero files because its space guard refused every candidate. Only the later 1044
operation performed the 18 ledger retirements. The 1035 micro-pack attempt also
stopped before writing a pack or retiring an object. Neither is counted as a
successful cleanup. Available space did fall below the owner floor during this
period; these records do not claim that the floor was maintained throughout.
