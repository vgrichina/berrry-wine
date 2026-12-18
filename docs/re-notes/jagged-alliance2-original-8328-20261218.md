# Jagged Alliance 2 original demo: archive recovered, browser ZIP cache blocker

2026-12-18. Evidence: `scratch/runs/ja2-original-8328-20261218/`.
Windows 98 emulator compatibility engineering only. **The complete original
retained archive is verified. Normal installation, tactical action with
consequence and normal Quit remain unverified.** The first real blocker is
browser media mounting, before the original SETUP executes.

## Exact recovery and original identity

The [source note](jagged-alliance2-demo-source-20261202.md) and
[predecessor acquisition](jagged-alliance2-original-8304-20261218.md) remain
historical evidence. The predecessor's 180-second network timeout was not an
emulator or package failure. Initially verified its unchanged size, inode,
mtime and prefix SHA-256; lsof reported no open descriptor.

One request, bounded at 180 seconds, fetched **only** bytes
`36929290-62733965` from
`https://archive.org/download/JaggedAlliance2_1020/ja2demo.zip`. It completed
in about four seconds with 206, exact Content-Range, 25,804,676 bytes, no
content encoding, and the same strong ETag `"5046510d-3bd3e8e"`. A new owned
combined file held a copy of the old prefix; the old raw prefix was never
appended or modified in place. `recovery.json` retains the response headers.

Complete `ja2demo.zip`: **62,733,966 bytes**, computed SHA-256
`81199cb869caadfd4dce12972365a0bffc13d95d21a2e794856572b2c0fa0675`.
Published SHA-1 `819475ff74b25e61af8fccc576c5aee050833bc3`, MD5
`609984299a3b91419f43c2fc403ab57f`, and CRC32 `502dc807` all match.
Existing ZipMount extraction checks every member's size and CRC, all 15
catalog records agree with the predecessor's ranged directory, and safe-path
mount planning passes. This establishes Archive retained-file identity,
not a publisher signature or an updated demo.

`content.cjs` uses existing ZIP and InstallShield 5 parsers in memory. It
retains only original small notices/catalog/version metadata on disk: no
62 MB host cabinet or installed payload tree was written. Original DATA.TAG
names Sirtech Canada Ltd., Jagged Alliance 2 Demo, Version=Demo. The English
README identifies a beta-stage, primarily tactical demo with specially made
maps, no strategic game, and documents ordinary movement/fire controls.
Original `license.txt` is a **21-byte placeholder**, "Blah, Blah," followed
by "Blah!"; preserve it literally and infer no redistribution grant.

The cabinet's `ja2.exe` is 2,433,024 bytes, SHA-256
`1514c873cbfd8242b8f7783c100b80326fb614c1f6f252288da4d6ae604a8f34`,
file/product version **1.0.0.1**. This is package metadata, not an installed
version observation. Sir-Tech's separate English **1.0.0.6** listing stays
distinct; no update, retail/Gold/Wildfire, source port or replacement was used.
All original notices remain local; no asset deployment is authorized.

## First causal blocker and reproducer

Fresh Chrome `/opt/google/chrome/chrome`, normal Threads Auto/default clocks
and quality, launched the original `C:\JA2SET\SETUP.EXE` through the visible
picker and Launch button. Existing HttpByteRangeProvider and media-import
mounted the intact original ZIP, with no guessed installed EXE or registry.
The launch failed at **19:06:02.839Z**:

```
[launchApp] failed: Error: ChunkCache: fill did not satisfy read
```

`lib/zip-mount.js:mountZip` materializes each deflated member by requesting
its compressed bytes from the cached source. For `data1.cab`, that is
**61,973,342 bytes at ZIP offset 313,324**, covering 60 one-MiB chunks
(indices 0–59). `lib/byte-provider.js:ChunkCache.readRange` calls `fill`,
which fetches all required chunks into an LRU whose default capacity is
**16 chunks**. Later chunks evict earlier chunks. The subsequent `tryRead`
cannot retrieve chunk 0 and throws the quoted error. This is a loader/cache
capacity defect, not corruption, an HTTP timeout, an InstallShield error or
an observed guest Win32/API failure.

Finite offline reproducer, using pinned canonical source and the same real
archive/range (no emulator slot or browser):

```
FPC1031_BASE=$(cat scratch/runs/ja2-original-8328-20261218/base.txt) \
NODE_OPTIONS=--require=$PWD/scratch/runs/ja2-original-8328-20261218/source-view.cjs \
node scratch/runs/ja2-original-8328-20261218/reproduce-cache.cjs
```

`cache-blocker.json` records the same expected failure after 61 exact partial
responses (catalog probe plus 60 data chunks), resident chunks 44–59, and
missing first chunk. Independently extracting the member succeeds with
61,999,121 bytes and CRC `14c52416`. The original browser range events and
served-source hashes corroborate the same path. A first reproducer attempt
omitted the catalog probe and its assertion about missing chunk 0 failed:
the HTTP provider retained its first response, allowing chunk 0 to be
reloaded synchronously. The corrected original-order reproducer includes
that probe and passes. No runtime was retried and no production fix is
claimed. A repair must support reads larger than cache capacity while
preserving exact bytes, bounded residency and close/cancellation behavior;
raising cache capacity just for this game would hide the defect.

No installer-created icon/path, completed installation, owned tactical move,
attack, consequence, normal Quit, gameplay WASNAP or WARP was obtained.
No global app/candidate registration or performance measurement is claimed.

## Coherent source and lifecycle

Initial strict pull passed. Source pinned to Git
`94b7cdf3bb225306adb78fd649fd475a56850c41`, including the six published S3
repairs. Its 81 canonical module inputs match the preceding build receipt;
retained module SHA-256 is
`0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84`.
Actual served generated map SHA-256 is
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Existing Git-source-view excludes foreign WIP and preserves the layout guard.
`served.json` records actual module/map/provider/ZIP source bytes.

One finite detached native-supervise scope held small slot 3, admitted with
1,693,724,672 bytes disk free and 4,036,620 KiB available RAM. Its unchanged
1,550,000,000-byte running guard sampled a minimum **1,624,719,360 bytes**;
no resource termination occurred. The visible launch helper subsequently
reported readiness failure; that is secondary to the captured explicit cache
error. Native exit **1**, no leaks, all tracked PIDs absent, temporary Chrome
profile removed. No failed endpoint was contacted again. Chrome exit/EOF and
host guest/render retirement were not captured on this exception path and
remain **unobserved**; native process absence is verified separately. Slot 3
is released. No external box: ID/state/expiry/stop receipt are all null.

Documentation and source catalog only: no code fix, fixed PASS or full build
is claimed. Performance recipe remains **UNREADY**, zero runnable entries.

## Critical donor and prefix recovery

The single complete archive in this run is a **critical donor: preserve it**.
Independent `cmp -n 36929290 old-prefix complete-ZIP` compared every byte.
The initial unprivileged descriptor scan failed closed on EACCES; the
privileged scan found zero matching descriptors and zero inspection errors.
Stable inode/size/mtime/nlink and prefix hash were rechecked. The complete
ZIP was fsynced, then recovery pointers were fsynced with their directories,
then the old prefix was unlinked and its directory fsynced.

Old run `PREFIX-RECOVERY.json` and new run `prefix-retirement.json` retain
full hashes and the exact recovery recipe: copy the first **36,929,290 bytes**
from the complete donor into a new file, fsync, require prefix-only SHA-256
`f3213b039b9db16234bfe8cc01a975b78d81e167d801931cf0318c0e032e82f5`.
No network is needed for prefix reconstruction. Prior acquisition receipts
and result remain unchanged. `retire-prefix.cjs` documents the check sequence;
it intentionally refuses reuse after successful retirement. If the full
archive itself is lost, recover the pinned URL once and require all hashes
and member checks above before acceptance. Never retain a duplicate full
archive or bypass normal resource guards.
