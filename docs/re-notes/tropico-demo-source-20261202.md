# Tropico original Windows demo — source prerequisite only

2026-12-02; `T-b8d60e2f-3084-4385-99af-9815be03d658`;
evidence: `scratch/runs/20261202-tropico-demo-source/` (maximum 60,000 bytes).
This is Windows 98 emulator compatibility preparation. No package downloaded,
installed, extracted, registered or run. No playable/ready or performance entry;
**corpus acquisition remains incomplete**.

## Existing notes and scope

Read `CLAUDE.md`, workflow/evidence guidance, game-note index and messageboard.
No Tropico match in `sources.md`, `test/binaries/SOURCES.md`,
`test/candidate-corpus/manifest.json`, `lib/apps.js`, the corpus recovery/gaps
notes checked, or existing Tropico game-note filenames. `TODOS.md` lists Tropico
under the parent Tier C task. This search does not exclude differently named
archives or laptop copies. No `test/binaries/` mutations occurred.

Initial observed free space was 1,504,436,224 bytes; a later shared-box sample
was 1,497,378,816 bytes. The floor was therefore **not continuously maintained**
during shared activity. Only small documentation/metadata was retained; no build,
game, installer, binary copy, Boat box or payload-body request was made.

## Authentic official distribution, and the unresolved byte identity

The [historical official PopTop Tropico page](https://web.archive.org/web/20020805131535id_/http://www.poptopsoftware.com:80/Tropico.htm)
is a frameset. Its [TropicoInfo frame, captured 2002-08-05 13:25:27 UTC](https://web.archive.org/web/20020805132527id_/http://poptopsoftware.com/TropicoInfo.htm)
announces the demo and links directly to the publisher's
`http://www.godgames.com/download/demos/Tropico%20Demo.exe`.
This establishes an intentionally distributed original-game demo, separately
from retail, Paradise Island and Tropico 2. Package license terms remain unread;
no public redistribution permission is asserted.

The [Wayback index for that exact publisher URL](https://web.archive.org/cdx/search/cdx?url=www.godgames.com%2Fdownload%2Fdemos%2FTropico%2520Demo.exe&output=json&filter=statuscode:200&fl=timestamp,original,mimetype,statuscode,digest,length&collapse=digest&limit=5)
returns a 2006-03-19 01:53:49 capture, HTTP 200, application/octet-stream,
digest `QKQHLJL4PY7ECNGTT7X7B243EEGBCLCM`. Decoding that base32 SHA-1 gives
`82a075a57c7e3e4134d39feff0eb9b210c112c4c`. This is **archive-published metadata**,
not our computed payload hash and not an author-published checksum.
CDX `length=181224015` is the archive record length, **not package byte size**.
A HEAD request to the archived payload timed out after 18 seconds; its exact
payload length is UNKNOWN. No GET of that executable was issued.

Historical official recovery URL (archive index confirms availability;
payload transfer untested):

`https://web.archive.org/web/20060319015349id_/http://www.godgames.com/download/demos/Tropico%20Demo.exe`

## Current mirror recovery candidate

[ModDB's demo listing](https://www.moddb.com/games/tropico/downloads/tropico-demo)
reports `tropicodemo.exe`, uploaded by GameWatcher on **2003-08-13**,
**181,033,640 bytes**, MD5 `80b815386dee39696ae4059d94fd3689`.
The upload date is not a verified original release date.

[Internet Archive item metadata](https://archive.org/metadata/TropicoDemo_201607)
independently lists `TropicoDemo.exe` with the same exact byte size and MD5,
plus SHA-1 `c610fbbf1a9e6f313b577e32180149c518ae51f6` and CRC32 `03fa3f1d`.
Its uploader-supplied date `2001-04-24` is not accepted as the demo release date.
The following stable URL answered **HEAD HTTP 200**, Content-Length
**181033640**, Accept-Ranges bytes, on 2026-12-02:

`https://archive.org/download/TropicoDemo_201607/TropicoDemo.exe`

**The mirror SHA-1 differs from the official URL's archived SHA-1.** Matching
mirror metadata supports recovery of that mirror candidate; it does not prove
byte equivalence to the publisher capture. Neither file was locally hashed.

| Identity field | Current evidence |
|---|---|
| Product | Original Tropico Windows demo candidate; PopTop / Gathering |
| Selected mirror package size | 181,033,640 bytes, two catalogs plus live HEAD |
| Published mirror MD5 / SHA-1 | As above; not locally computed |
| Published mirror SHA-256 | UNKNOWN |
| Computed payload MD5 / SHA-1 / SHA-256 | UNKNOWN / UNKNOWN / UNKNOWN |
| Exact selected package release date | UNKNOWN |
| Exact selected package version / language | UNKNOWN / UNKNOWN |
| Installed executable identity / size / SHA-256 | UNKNOWN / UNKNOWN / UNKNOWN |
| Runtime, compatibility, gameplay, performance | NOT RUN |

## Other packages must remain separate

[Softpedia](https://games.softpedia.com/get/Games-Demo/Tropico.shtml) advertises
**1.06b**, `Tropico_Demo.exe`, 172 MB, with a 2009-11-06 listing update. It
publishes no binding checksum in the inspected page. Do not transfer that
version to either candidate above merely because the rounded size is similar.

[GameSpot's contemporary announcement](https://www.gamespot.com/articles/e3-2001-tropico-demo/1100-2764185/)
is dated 2001-05-22 20:28 PDT (search metadata; direct open failed).
[Gameswelt's 2001-05-24 report](https://www.gameswelt.de/tropico/news/endlich-ist-sie-da-62569)
also describes PopTop releasing a roughly 172 MB demo. These establish the
period of public availability, not an exact release/version for today's file.

[4Gamer's English demo page](https://www.4gamer.net/patch/demo/data/print_demo/tropico_p.html)
points to the same historical official website but describes a **127.84 MB**
`tropicodemo.exe`, one map with tutorial and main modes. Its exact bytes/hashes
are UNKNOWN. The different displayed size prevents equating it to the selected
mirror. Mac demos and retail/Gold/Reloaded packages are outside this task.

The older [Archive item](https://archive.org/metadata/TropicoDemo) instead
contains `TropicoDemo.rar`, 181,067,963 bytes, published MD5
`2834b7fd3c8b3b244ef6b17ed2975b7f`, SHA-1
`1c92daba4602a44079b02345092b8f87b4efa3b8`. Those identify the RAR wrapper,
not any embedded executable; contents were not inspected.

## Recovery and first original triage plan — not executed

Wait for sufficient disk headroom for package + expanded tree + extraction
workspace + build/runtime evidence, above the 1.5 GB floor. Recheck shared
ownership and existing fixture availability first. Prefer the historical
official URL; if using the current mirror, preserve its separate provenance
and do not silently substitute it for the publisher capture. After acquisition,
record `stat` size and compute MD5, SHA-1 and SHA-256 with Node crypto; compare
only against the corresponding published metadata. Any unexplained mismatch
stops that package's preparation.

List the recovered `.exe` with `7z l` before extracting. Installer/archive
format and expanded size are UNKNOWN. If it exposes an InstallShield cabinet,
choose the matching repository JS extractor after identifying its actual
format (`tools/is3-extract.js` or `tools/is5-extract.js`); this is a conditional
plan, not a claim that either supports this package. Keep original data,
readme/license, DLLs and directory structure; record per-file sizes/SHA-256
and inspect the game's actual PE version/imports with `tools/pe-version.js`
and `tools/pe-imports.js`. Do not replace original files with retail patches.

The next concrete package-inspection command after recovery is:

```sh
7z l scratch/runs/<fresh-acquisition-run>/TropicoDemo.exe
```

A fully bound game command is **UNKNOWN** until extraction identifies the
game executable and companion assets. After that inspection and a passing
required build, the initial finite CLI shape is:

```sh
node test/run.js --no-build --exe=<verified-original-game-exe> \
  --vfs-include='<verified-companion-file-patterns>' \
  --quiet-api --max-seconds=30 --max-batches=2000
```

Use the required emulator-slot lock and `tools/native-supervise.cjs` with finite
runtime/cleanup deadlines and disk guard. This command is a future template,
not a registered app or a tested route. Only a real subsequent original demo
run can support registration/triage or a performance entry.

## Evidence and validation

Run-local JSON retains selected official links, CDX/availability metadata,
current mirror file records, recovery HEAD, failed direct requests, local
checks, this note's patch and exact publication identities. Relevant code and
binary diff: empty (no changes by this worker). Documentation-only validation
checks URLs/identities/unknown fields, MD5/size agreement, distinct SHA-1s and
artifact containment/size. No build is warranted or authorized by this source
task. Box ID/state/expiry/create/delete/stop receipt: **all null**.
