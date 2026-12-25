# Chapters I–II: moved source catalog and local recovery gate, 2026-12-25

**New finding:** the old Internet Archive item's current catalog explicitly
links the original Chapters ZIP to a different item,
`digitoxin_20261023_154935`. That item's live file metadata lists the exact
original filename, size and pinned SHA-1. The December 23 404 remains valid for
the old URL; it was not requested again. This resolves the catalog-location
question, but does **not** authenticate the installed support files or establish
download permission or successful payload delivery. No archive, binary, audio,
image, video or other media was fetched.

Evidence: `scratch/runs/P1-bgchapters-source-light-20261225/`. Scope was bounded
metadata/text research only, before any emulator, browser, native fixture,
compile, capture, replay or benchmark. Candidate:
`baldurs-gate-chapters-1-2-demo`; app: `baldurs_gate_chapters_1_2_demo`.
The [December 23 source blocker](baldurs-gate-chapters-quest-combat-20261223.md),
[December 20 historical gameplay](baldurs-gate-chapters-current-release-20261220.md)
and [three-preview distinction](baldurs-gate-demos.md) remain separate findings.

## Verified current metadata chain

1. The [old item's own metadata API](https://archive.org/metadata/20230723_20230723_0858)
   returned HTTP 200 and 461 file records. None matches the Chapters ZIP name
   or pinned SHA-1. Its HTML description, however, has a Chapters row identifying
   version `1.1.0003`, Demo, one CD, and linking both the moved archive and
   Redump disc 11206. `chapters-catalog-row.html` preserves that exact row;
   `ia-item-metadata.json` preserves the actual response.
2. The [new item's own metadata API](https://archive.org/metadata/digitoxin_20261023_154935)
   returned HTTP 200 and 100 file records. Its title is *BioWare PC CD/DVD Image
   Collection*. Exactly one file has the original Chapters name. This is a
   link supplied by the existing catalog, not a guessed mirror or a renamed
   retail package. `ia-moved-item-metadata.json` and both request receipts retain
   the raw response, times, status and headers.
3. [Redump's primary disc record](https://redump.info/disc/11206/), checked with
   the web tool and a text-only HTTP request, independently identifies Demo
   `1.1.0003`, serial `CD-C95-1071-0`, one Data/Mode 1 track, 320,512 sectors,
   and the BIN/CUE checksums below. Redump supplies disc metadata, not permission
   to acquire or distribute its contents. `redump-disc.txt` retains the HTML.

| Object | Exact name | Bytes | SHA-1 |
| --- | --- | ---: | --- |
| Moved IA ZIP | `Baldur's Gate - Chapters I & II (USA) (Demo).zip` | 612538616 | `2e5256bc8c418aec51ea39ef1a5bf8640dd3317a` |
| Redump raw disc | `Baldur's Gate - Chapters I & II (USA) (Demo).bin` | 753844224 | `2c84165622c3082b3ed4c9c84f22bcb2fbb47ca7` |
| Redump cue sheet | `Baldur's Gate - Chapters I & II (USA) (Demo).cue` | 110 | `b49c0c0d1c1188b4e9be92ac2cfb6badb9446a06` |

Moved ZIP metadata also reports MD5 `c9600974a3f04cf5221247f888a21fdd`, CRC32
`0463c2e0`, format ZIP, source `original`, and `filecount=2`. These are archive
service assertions, not a new local measurement. ZIP SHA-256 is still unknown.
The raw BIN hashes are a different checksum namespace: neither they nor the
matching executable hash prove that an arbitrary ZIP contains this disc.
The disc-to-ZIP relationship still needs a local authenticated extraction.

The catalog's new payload link is recorded here **for identity only; it was
not opened, HEAD-probed or downloaded**:

```text
https://archive.org/download/digitoxin_20261023_154935/Baldur%27s%20Gate%20-%20Chapters%20I%20%26%20II%20%28USA%29%20%28Demo%29.zip
```

## Vendor/catalog research and access limits

The current [Interplay catalog](https://www.interplay.com/) was checked through
the web tool; its rendered text has no Chapters entry or download match.
The current [BioWare games URL](https://www.bioware.com/games/) redirects to
an EA page, rather than a Chapters demo catalog. Neither inspected page supplied
an exact Chapters source or redistribution grant. Search results from secondary
sites were not used as authority for the recovery chain.

Finite original-vendor archive checks used text/metadata only. Wayback's
availability API reports an Interplay `Bgate/` snapshot at `19991005085803`
and a BioWare `games/baldurs_gate/` snapshot at `20011227104644`. The subsequent
HTML requests both returned 429; their bodies are error pages, not inspected
vendor content. Earlier bounded CDX queries returned 503 and timeout. No
429 retry, alternate access route or invented vendor filename followed.
The request receipts preserve these failures. Snapshot availability alone
establishes neither a demo download nor a license.

The repository's [recorded source terms](../../sources.md) describe this as a
commercial abridged preview with a bundled prohibition on copying/electronic
distribution. This task did not re-read that original license from media.
The moved item's public metadata has no `access_restricted` field; absence of
that field is not authorization. IA's uploader-supplied creator, collection,
`source=original` and file hashes do not establish publisher permission.
No current vendor-authorized public acquisition route was verified. Protected
music must not be fetched, including as part of a disc/archive acquisition.

## Exact local recovery handoff

The only inspected candidate root currently contains `installed-extracted/`.
Directory/stat inspection found the same 55 installed files / 653,010,356 bytes
at:

```text
/home/user/wine-assembly/test/binaries/candidates/baldurs-gate-chapters-1-2-demo/installed-extracted/MinimumData/
```

They remain a separate local input. No payload was read, copied, edited or
rehashed in this task, and no existing source archive location was discovered
by that bounded root inspection. No machine-wide, session, laptop or disk
recovery search was performed.

For a future explicitly authorized **local-library** transfer, the exact
proposed receiving directory is:

```text
/home/user/wine-assembly/scratch/runs/P1-bgchapters-source-light-20261225/local-source/
```

It was not populated or created. Supply either the exact ZIP named above, or
both the exact BIN and CUE named above, plus `source-receipt.json` in that
directory. A future worker must claim the receiving paths before writing.
The receipt must identify the actual authorized local source path/library or
owner-held original disc, the access basis, transfer time, byte counts and
streamed SHA-1/SHA-256 of every supplied file. **The source-side authorized
path and receipt are presently unknown/missing.** No sync or contact was
initiated, and no laptop work was assigned.

After authorization and normal resource admission, a future recovery can:

1. Stream-verify the supplied local ZIP against the ZIP size/SHA-1 above and
   record SHA-256; or verify both supplied raw-disc files against their distinct
   size/SHA-1 pins. Preserve the existing installed tree read-only.
2. For the ZIP route, extract only in a newly owned ignored workspace and verify
   the resulting BIN and CUE against Redump before accepting the source chain.
   For a newly imaged owner-held disc, record the disc serial and acquisition
   receipt, then verify the raw image. A retail full-game disc is not a substitute.
3. Follow the existing manifest's MODE1/2352 extraction and InstallShield
   `MinimumData`/`English` groups; overlay English, `cd/cd1`, `cd/Override`,
   and `cd/Keymap.ini`. Treat manifest-generated `Baldur.ini` separately.
   Compare every registered original installed payload against that authenticated
   extraction before restoring any quest/combat source acceptance.

These are local-input recovery steps, not authorization to fetch the external
payload. The maintained fetcher still has the old URL and creates temporary
`package-1`; it has no local ZIP argument. Do not run it here or use `--prepare`
as authentication: existing-fixture preparation cannot establish provenance.
No source/manifest edit was necessary for this report, and none was made.

## Validation and closure

`verify-metadata.cjs` passes 15 checks against the retained raw metadata and
primary disc HTML. `metadata-verification.json` records exact metadata SHA-256s.
The initial checker failed because JavaScript's `encodeURIComponent` leaves
parentheses unescaped; correcting only that local URL comparison produced the
passing check. No source request or checksum pin changed to obtain a pass.

`source-input-state.json` pins published main
`8f875050e13c4653f9876cca47455107c0f18b41` and shows all nine relevant read
documents/catalog/helper paths equal to their physical counterparts at the
check. This is not a claim that the shared worktree or build is clean;
foreign/owner-held production WIP and the shared module were unused.
`relevant-source-wip.patch` is empty. The owned report patch is retained in the
run; Git remains the report's source archive.

Outcome: **new source location and disc identity verified from metadata;
authorized original local input and complete support-file authentication still
required**. Historical gameplay is not requalified. No fresh gameplay, sound,
Quit, speed or perf result follows. No maintained code/tests/build changed or
ran; no runtime, endpoint, deployment, worker or test box was created. Box
ID/state/expiry/stop receipt are all null. ROOT guardian
`3370277/start201240116`, expiry `11:12:42.043Z`, and the watchdog were untouched.
`result.json` is written last; ownership is released at closeout and this
single-task worker stops.
