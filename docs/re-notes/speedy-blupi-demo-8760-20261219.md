# Speedy Blupi / Speedy Eggbert demo 8760 — 2026-12-19

**First blocker: no authenticated, complete eligible original demo fixture.**
Zero game or installer executions. No compatibility or playability claim.
Evidence: `scratch/runs/speedy-blupi-demo-8760-20261219/`.

This task concerns original Windows 98 game compatibility. No guest code was
disassembled, dumped, patched or executed; no guest input or state was changed.

## Current tree and official permission

Initial strict SSH `git pull --no-rebase --no-edit origin main` passed, already
up to date. Inspected main: `5372e73ce129dfb9b83a9e9a118d26cf18900d93`.
Case-insensitive Eggbert/Blupi searches found no match in `lib/apps.js`,
`docs/re-notes/`, `tools/perf-suite*`, `test/candidate-corpus/`, or fixture
filenames under `test/binaries/` before this note. This is a scoped current-tree
check, not a claim about all ignored archives or historical sessions.

[The official Epsitec games site](https://www.blupi.org/) identifies itself as
official, permits free legal game downloads in About, and describes its archive
as ISO images/manuals of the last Epsitec releases. Its Speedy Blupi row says
v1.0 (1998), Windows, CD, linking
`https://www.blupi.org/download/img/SpeedyBlupi-en.en_US.fr.de.iso.7z`.
That full-CD link was **not fetched**. The permission corroborates the game and
official release; it does not authenticate a particular demo edition.
The saved `official-index.html` contains the About and archive statements.

## Bounded acquisition and checks

The [BBS mirror demo index](https://bbsfiles.retropc.se/filegate/gamesnet/demo/index.html)
lists `spdegb.zip`, dated 2000-01-08, as Speedy Eggbert 1.0, Win95/98 demo.
This is a mirror description, **not publisher provenance or a recovered period
coverdisc chain**. Its unrelated `speedy.zip` entry is Speedy Zone, not Blupi.

Downloaded once from
`https://bbsfiles.retropc.se/filegate/gamesnet/demo/spdegb.zip`:

| Object | Bytes | SHA-256 |
| --- | ---: | --- |
| `spdegb.zip` | 8,593,240 | `d51451fff5d3909366df7fd027ce20b601edc848a4a64dd4c28aa6bcbb74c03d` |
| contained `file_id.diz` | 262 | `679939db88feb8932cd9ea9e2907d89857bcfffaaab42a2c1e8ff329e474cf80` |
| contained `spdegb.exe` | 8,898,019 | `a182963bcffe487d228340e5870499f4a48fe542b5106288b7d3ae23d1076118` |

Streaming acquisition used a persistent cumulative 16,777,216-byte body limit,
declared-length refusal, timeout, length check and SHA-256. Successful bodies,
including the three saved metadata pages, total **8,695,009 bytes**; the media
download accounts for 8,593,240 bytes. External search/browser results and HTTP
headers are not part of this retained-body count. No other media was fetched.

`unzip -t` passed both entries. The Node 24 verification independently checked
the complete ZIP boundaries, single-disk directory, two exact safe unique
names, local/central name agreement, bounded inflation, lengths and both CRCs
(`50819dbd`, `953c64b1`). `archive-manifest.txt`, `archive-crc.log` and
`acquisition-check.json` retain the results. Only the original ZIP is needed
for recovery; extract named entries with `unzip -p`, then verify the table.

`file_id.diz` identifies a demo but mentions the full game's 40 levels. It does
not establish what this demo contains or any licence/launch instructions.
The PE might be a packaged installer; that has **not** been established.
7-Zip, cabextract and innoextract could not inventory it. No README, licence,
complete companion tree, original default INIs or genuine installation route
was authenticated. It was never used as a standalone game executable.

## Developer-source recovery request

A secondary search lead named the historical developer URL
`http://www.ceebot.com/download/blupi/speedy-e.exe`. The independently queried
[Wayback CDX record](https://web.archive.org/cdx/search/cdx?url=www.ceebot.com/download/blupi/speedy-e.exe&output=json&filter=statuscode:200&filter=mimetype:application/.*&collapse=digest)
returns one distinct captured payload:

- Capture: `20150326062122`.
- Original path: `http://www.ceebot.com/download/blupi/speedy-e.exe`.
- Recorded MIME/status: `application/octet-stream`, 200.
- CDX digest: `JJ7FTLDFTGZMOUNN463E6UWNT3RCAXTC`.
- CDX record length: `5044789`; this is **not a verified raw installer size**.
- Exact replay URL:
  `https://web.archive.org/web/20150326062122id_/http://www.ceebot.com/download/blupi/speedy-e.exe`.

That replay request returned **HTTP 429**, with zero payload bytes retained.
The current HTTPS developer path failed the Node fetch. No archived payload
SHA-256, internal manifest, licence, edition or completeness is asserted.
No alternate route or repeated replay request was attempted after the 429.

**Laptop sync requested:** recover that exact original developer installer,
check its CDX content digest, and provide its byte count/SHA-256 plus its
original README/licence and complete installer-contained companion inventory.
Requested destination:
`test/binaries/candidates/speedy_blupi_demo/source/speedy-e.exe`.
This path is a recovery request only; it has not been created or registered.
If the payload is a different edition, report that rather than substituting
it. A period coverdisc copy of the exact demo with its original directory,
README/licence and source identification is another acceptable recovery input.
The mirror ZIP above is retained only as an unqualified candidate with an exact
hash, not as the authenticated developer download.

## Execution, performance and publication limits

Startup free disk was **1,899,806,720 bytes**, below the required
1,950,000,000 bytes; available RAM was 4,427 MiB. No runtime admission was
attempted: media closure failed first. No admission queue extension, emulator
lock, game/installer process, Chrome endpoint, build, module, snapshot or WARP
was created. First level, owned movement/jump, collectible consequence and
normal Quit are all **UNTESTED**. No API or renderer bug was established.

Performance is **UNREADY**: there is no eligible gameplay window. No perf-suite
entry was fabricated for this missing, unregistered fixture. No app/candidate
manifest or DESKTOP_APPS registration was added. No code change means no
fresh full-build claim. Verification here covers acquisition and documentation.
No Wine reference, OpenEggbert source/oracle, full ISO, mod, wrapper, guest
patch, guessed configuration, bypass, deployment or foreign cleanup was used.
Foreign WIP, Fury8744/Frogger8752, frozen5216/4696/Moto8552 and all old maps and
donors were left untouched.

No benchmark box was created: box ID, state, expiry and stop receipt are null.
The worker publishes only this note, sends the owner the recovery request,
releases ownership and seals `result.json` last before stopping.
