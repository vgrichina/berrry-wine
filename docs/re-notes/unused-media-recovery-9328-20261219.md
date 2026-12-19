# Inactive original media recovery, 2026-12-19 (9328)

OWNER1039 authorized retirement of proven recoverable, inactive expanded
Populous demo and Enigma 1.01 media. Future launch of either tree requires a
**full restore first**. Both original archives remain unchanged locally.
No emulator, installer, benchmark, download, source edit or external box was used.
Workspace/WIP publication remains the coordinator's separate responsibility.

The run is `scratch/runs/cleanup-unused-media-9328-20261219/`.
Its durable `recovery-map.json` records every original path, archive member,
SHA-256, size, allocation, inode/device/link count, type, permissions, owner and
timestamps, including retained files and directories. Preserve this map and
`recover.cjs` permanently alongside the original archives. The helper is an
ignored run artifact, not tracked production code.

| Tree | Removed files | Allocated bytes retired | Preserved |
| --- | ---: | ---: | --- |
| Populous `extracted` | 373 | 36,028,416 | 11 hardlinked files and `Readme.txt` |
| Enigma `Enigma-1.01` | 2,456 | 22,966,272 | `COPYING`, `README`, `README-SDL.txt`, `data/thumbs/README` |
| Total | 2,829 | 58,994,688 | All archives, directories, original documentation and shared fixture donors |

Removed logical bytes were 52,890,137. Immediately around retirement,
filesystem available space increased from **1,501,974,528 to 1,560,592,384
bytes**, an observed gain of **58,617,856 bytes**. Shared filesystem activity
and metadata mean this differs from the allocation retired; it is not a
logical-size claim. Both trees contain a compact `RESTORE-REQUIRED-9328.txt`
marker. Directories were kept, so directory blocks are not claimed as recovered.

## Retained sources and exact old-path mapping

All paths below are relative to `/home/user/wine-assembly`.

* Populous source:
  `test/binaries/candidates/populous-the-beginning-demo/sources/POPULOUS.EXE`,
  19,193,856 bytes, SHA-1
  `abf9dcba52eac145ae5a893565ec0061c88b6210`, SHA-256
  `103d9e7b27d6daa9872cfd3d40c60315cb2c28b9c49d64cad933c561f769fca4`.
  Normalize each ZIP member's backslashes to `/`; its old path is
  `test/binaries/candidates/populous-the-beginning-demo/extracted/<member>`.
  All 385 files, 38,504,127 original bytes, match the retained parent
  `coordinator-populous-manifest-recovery-20261219T0833Z/media.json`.
  The original SFX has 393 ZIP entries and exactly 387 zero padding bytes after
  the ZIP footer; those bytes are covered by the whole-archive hashes.
* Enigma source:
  `scratch/runs/enigma-first-puzzle-9096-20261219/Enigma-w32-1.01-w7.zip`,
  12,132,834 bytes, SHA-256
  `a738a8b1508675bfaf12db07b7bdb42356f013f4c2d5c2a494516d78d25070a1`.
  Its 2,521 entries include 2,460 files, 17,591,277 original bytes. Every file
  matches the 9096 `media-before.json`. Each member already begins
  `Enigma-1.01/`; its old path is
  `test/binaries/candidates/enigma-101-original-9096/<member>`.
  See [the original investigation](enigma-first-puzzle-9096-20261219.md).

The generated Populous browser manifest remains at
`test/binaries/candidates/populous-the-beginning-demo/.wine-assembly-browser.json`,
SHA-256 `7880a75b5eded571a43cec7d9c0d96ccecec6d984e06ead9863b25b014918dc7`.
It describes the complete restored media, not the retired tree.

## Verification and recovery

Before retirement, whole-archive identities, CRC-32 of every decoded member,
central/local headers, safe paths, file types, case-insensitive duplicates,
entry counts and nonoverlapping member extents passed. Every original file
was compared **byte for byte** against its exact member in ordinary RAM and
checked against the retained parent inventory. No payload copy was staged.
All selected files had stable identities and exactly one link. Dependency-map
searches found only the existing Populous fixture-sharing map; all its media
paths remain because they are hardlinked. Frozen holds and unrelated fixtures,
evidence, recovery maps/helpers, donors and binaries were untouched.

With the build and all three emulator locks held, a privileged read-only
`/proc` scan found zero matching file descriptors, mapped files, working/root
directories or command-line consumers, with zero denied observations. Before
unlinking, the worker repeated identity/hash/link checks and wrote/fsynced the
map, helper and pre-retirement receipt. A separate process tested reconstruction
of every selected path in RAM against its recorded hash and existing bytes.
After retirement, archives and retained file identities/hashes passed again;
the complete RAM reconstruction check passed again under all four locks.
The filesystem-writing restore was not exercised, because this task prohibited
payload copies; the exact decoder and mapped output bytes were exercised.

To check or restore, first coordinate an idle lane. From the repository root:

```sh
flock -n /tmp/wine-build.lock flock -n /tmp/wine-emu-slot-1.lock flock -n /tmp/wine-emu-slot-2.lock flock -n /tmp/wine-emu-slot-3.lock node scratch/runs/cleanup-unused-media-9328-20261219/recover.cjs --dry-run
flock -n /tmp/wine-build.lock flock -n /tmp/wine-emu-slot-1.lock flock -n /tmp/wine-emu-slot-2.lock flock -n /tmp/wine-emu-slot-3.lock node scratch/runs/cleanup-unused-media-9328-20261219/recover.cjs --restore
```

The helper revalidates both complete archive identities and all member CRCs,
then restores only missing selected files to their exact old paths. It refuses
different existing bytes, checks SHA-256, reapplies owner/mode/timestamps,
fsyncs files and directories, and reapplies original directory metadata.
It requires the entire missing logical size plus 1 MiB above 1.5 GB available
before writing. Keep additional allocation headroom: the removed set occupied
58,994,688 physical bytes. Original inode numbers and ctime cannot be restored;
those values remain audit evidence. Historical retirement markers remain after
restore. Do not remove archives or shared retained files after restoration.

Durable map SHA-256:
`4bad3c3943dbbf299d41a7e11dc71872563e13f45b9b18e8d84955c48f9b3d97`.
Helper SHA-256:
`f3079e4e34e92b25dfd46dc22512938823727e9dd8be98f5c0e8e50a17b33e52`.
`pre-retirement.json` and `cleanup-measurement.json` retain the inactivity,
allocation and free-space receipts; `result.json` closes the run last.
