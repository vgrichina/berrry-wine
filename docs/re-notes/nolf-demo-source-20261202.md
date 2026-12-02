# No One Lives Forever demo source — PREPARATION only

2026-12-02; task `T-b8d60e2f-3084-4385-99af-9815be03d658`;
run `20261202-nolf-demo-source`. This is a bounded metadata scout for Windows
98 emulator compatibility engineering. No package was acquired, extracted,
installed, registered or run. Gameplay and emulator compatibility are unknown.
The parent Tier C task remains incomplete.

## Local check

Read `CLAUDE.md`, `~/.codex/AGENTS.md`, the Dashboard requests in `TODOS.md`,
workflow/evidence guidance, and the game-note index. Before acquisition,
recursively checked names in `test/binaries/` and searched
`test/binaries/SOURCES.md`, `lib/apps.js`, and top-level Markdown game notes for
`nolf` / `No One Lives Forever`: no matching paths or entries. This establishes
no identifiable local fixture in those checks, not that no historical copy ever
existed or that a differently named archive cannot contain one. Do not fetch a
second copy if a later inventory or laptop sync supplies the original.

## Concrete original release

The [official downloads page captured April 6, 2001](https://web.archive.org/web/20010406042131id_/http://www.noonelivesforever.com:80/downloads/)
identifies the **Mega Mix Demo, version 1.002**, approximately **129 MB**,
with four single-player levels and two multiplayer maps. It links the package
directly to Monolith and also lists period mirrors. This is primary archived
release metadata, successfully fetched as HTML (HTTP 200); the generic Wayback
URLs failed in the web tool before the exact capture was located through CDX.

| Field | Evidence and limits |
| --- | --- |
| Original developer package URL | `ftp://ftp.lith.com/pub/nolf/NOLFDemo.zip`, linked by that official page. Historical URL; FTP availability was not tested. |
| Original format | ZIP filename on the official page; current mirror HEAD reports `application/zip`. Magic bytes and members remain unchecked. |
| Recoverable mirror candidate | [GamesDomain archive mirror, exact package URL](https://ftpmirror1.infania.net/pub/gamesdomain/demos/NOLFDemo.zip). HEAD returned HTTP 200, `Content-Length: 135075151`, `Content-Type: application/zip`; no body request. |
| Mirror timestamp | HEAD `Last-Modified: Thu, 04 Apr 2002 22:00:00 GMT`; this is mirror metadata, not the original release date. |
| Published exact size | **135,075,151 bytes**, also shown by the [ModDB final demo listing](https://www.moddb.com/games/no-one-lives-forever/downloads/no-one-lives-forever-final-demo-v1002). |
| Published checksum | ModDB lists **MD5 `90f467ab8498d0c29ab7f07ddb49325c`** for its `NOLFDemo.zip`. A mirror-published package checksum, not a publisher signature and not a locally verified hash of either mirror. |
| SHA-256 | **Unknown / not computed.** No publisher SHA-256 found in the inspected metadata. No installed-file hashes established. |
| Readme date | [GameFront's reproduced demo README](https://www.gamefront.com/games/no-one-lives-forever/file/no-one-lives-forever-demo-v1-002) identifies version 1.002 and **March 7, 2001**. Visible in web-indexed page content; direct HTTP fetch returned 403. This date belongs to the readme. |
| Announcement date | ModDB reproduces a NOLF Team announcement dated **March 15, 2001**; its upload date is September 14, 2016. Neither is the readme date. |
| Installed executable | **Not verified.** A [firsthand file-layout report, comment 66](https://bugs.winehq.org/show_bug.cgi?id=9027#c66) names archive-relative `Game/NOLFDEMO.exe` and `SETUP.EXE`. Treat these as inspection targets, not a proven installed manifest, launcher/engine distinction or executable identity. No Wine behavior is adopted as reference evidence. |

The [mirror directory index](https://ftpmirror1.infania.net/pub/gamesdomain/demos/)
also lists `NOLFDemo.zip` at 129M. Its other `nolf.zip` entry is a different
candidate, not an interchangeable spelling. The official page separately offers
the older technology demos: `ftp://ftp.lith.com/pub/NOLF/NOLFTechDemo.exe`
(108 MB) and `ftp://ftp.lith.com/pub/NOLF/NOLFSTechDemo.exe` (45 MB).
Do not substitute either, NOLF 2, the Goodman engine demo, retail/GOTY media,
patches, tools, repacks, modernizers or cracks for the selected release.

## Recovery and verification still required

1. Recheck local/source inventories and free disk before any later acquisition.
   Reserve the 135,075,151-byte ZIP, its as-yet unknown expanded size and bounded
   logs while maintaining actual free disk above 1.5 GB. This task's roughly
   1.5 GB free space does not establish room to acquire and expand it.
2. Save the exact official HTML/CDX provenance and mirror response metadata in
   the acquisition run. Prefer an archived original Monolith package if one is
   demonstrably available; otherwise use the exact GamesDomain URL above as the
   concrete recovery candidate. The original FTP body was not checked here.
3. In that authorized acquisition task, retrieve only the demo ZIP with a finite
   timeout and byte limit. Record final URL, redirects, byte count and computed
   SHA-256 and MD5. Compare size with 135,075,151 and MD5 with the published
   mirror value. A mismatch stops identity acceptance; equal size alone proves
   no equivalence. Keep published and computed values in separate fields.
4. Validate ZIP integrity and list members before extraction. Inspect bundled
   README/license/version data and reject modified/repacked or retail content.
   Confirm v1.002, demo restrictions and permitted use from the actual payload;
   the official promotional link establishes release provenance, not a new
   redistribution grant. Record installer members and installed game members
   separately, with size and SHA-256 for each retained file.
5. Inspect `Game/NOLFDEMO.exe` if present: identify PE architecture/imports,
   version resources, launcher versus engine, data/DLL dependencies and required
   working directory. Determine whether the original ZIP carries a usable game
   tree or needs its setup program. Setup format and final installed path remain
   unknown. Do not describe the ZIP checksum as an installed EXE checksum.
6. Only after payload verification, add an accurate `SOURCES.md` entry and
   complete registry/manifest as separately authorized work. Read CLI/build
   guidance, build current main under the build lock, then perform one bounded
   first emulator triage under the required slot discipline. Preserve exact
   startup outcome, renderer, API/CPU blocker and ordinary-input evidence if
   reached. No menu, gameplay, performance or playability claim follows from
   this source scout. A Windows reference run, if needed, must use a real
   Windows VM supplied by the owner.

## Evidence and validation

Small metadata receipts, local inventory result, the owned documentation patch
and validation/publication receipts live in
`scratch/runs/20261202-nolf-demo-source/`; `result.json` is written last.
Validation is documentation/source consistency, HTTP metadata and `git diff
--check`; no code change requires a build. No installer body, binaries, media,
module, browser gameplay or Boat box was copied or created. Box ID, state,
expiry and stop receipt are all null. All package and installed-payload identity
checks remain pending as listed above.

Resource limitation: the initial local evidence check sampled 1,506,930,688
free bytes, above the 1,500,000,000-byte floor. The final validation sample
fell below that floor during concurrent shared-box work. Resource validation
therefore failed; no continuous floor compliance is claimed. Browsing stopped,
with only minimal documentation/evidence publication remaining. No other
owner's files were removed.
