# No One Lives Forever demo source and original startup

2026-12-12 update: the selected original Mega Mix 1.002 package was verified
and reached the first player world on current main. One balanced forward
press produced persistent displacement, then testing stopped. The December 2
preparation record below is historical; acquisition and startup findings are
appended at the end.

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

## Verified acquisition — 2026-12-12

Run `nolf-original-startup-runtime-fix-20261212T3796` rechecked local names
before downloading the exact selected GamesDomain mirror ZIP. It is
135,075,151 bytes, with computed MD5 `90f467ab8498d0c29ab7f07ddb49325c`
matching the published mirror value and computed SHA-256
`0baf11edd1abb88fa6abd840b3fc4342afd56ea6ca10ab50946c4cef42080804`.
This is not a publisher signature; equivalence to the historical Monolith
FTP body remains unproven. No alternative version was acquired.

All ZIP members passed CRC validation. The archive has 56 regular files:
48 under `Game/`, and eight installer files outside it. The game tree includes
`NOLFDEMO.exe` (573,440 bytes), separate `lithtech.exe` (790,528 bytes),
`d3d.ren`, original Miles/Bink modules, configuration files and
`nolfdemo.rez` (233,437,503 bytes). `SETUP.EXE` is an NE Windows installer.
The actual bundled README identifies **NO ONE LIVES FOREVER DEMO, version
1.002, March 7, 2001**. The full bundled license was read: single-computer
use, with restrictions on copying, uploads (including screenshots),
modifications and reverse engineering. Media and captures stay local.

Missing-only extraction produced
`test/binaries/candidates/nolf-demo/original/`, preserving the archive layout.
The evidence records size/SHA-256 of every original file and compares every
extracted member with the verified ZIP. Recovery is the exact URL above,
strict size/MD5/SHA-256 verification, `unzip -t`, then missing-only extraction;
never substitute another package or DLL. The local companion manifest maps
the 47 original companions in `Game/` alongside the original launcher.
This establishes an extracted original tree, not a completed native install
or invented registry/DirectX state.

## Original startup — 2026-12-12

The fresh browser run used main `7d1a3345bd0c0e215893d4709870c18d26063fe1`,
freshly compiled with Node 24.18.1 from all 157 current-main WAT inputs.
The running module SHA-256 was
`eea3441213766a10d303395cfa33bf914bc0d02d6601c1b7024f58df38b8b7cb`.
Host sources were pinned to that main revision, excluding concurrent runtime
work. The local-only registry entry and unrelated Max Payne data-only entry
were present in the served app catalog. No game-specific startup settings,
registry entries, DLL replacements or CPU-capacity changes were added.

The original `NOLFDEMO.exe` launcher opened its performance dialog. Accepting
the focused **Average Performance** choice launched the original separate
`lithtech.exe` through ShellExecute. Ordinary UI navigation reached Demo
1.002's Single Player / Select Mission / focused Normal difficulty / The
Assignment briefing and objectives / Start Mission. Loading eventually
reached the player view facing the reception window. Loading time alone and
host critical-section release activity did not establish a blocker.

Two stationary views established the starting position. Exactly one trusted
`KeyW` down/up pair, 1,005 ms apart, moved forward toward that window. The
released view and another view at least three seconds later retained the
displacement. Testing stopped immediately, without combat or further mission
progress. No generic emulator blocker was demonstrated, so no repair or
RED/GREEN regression is claimed.

The actual renderer was `d3dim-gps`, WebGL 1, executing through ANGLE on Intel
Mesa UHD Graphics 620; it reported no context loss, worker error or GL errors
at the recorded checkpoints. Audio remained running at 22,050 Hz with original
voices. Worker threads and the ordinary unfrozen deadline service clock
remained enabled. Browser controls, including its default checked Skip intro
control, were untouched. No CLI clock override, snapshot, seeded save,
optimizer disable, forced renderer or audio disable was used. The native
installer was not run; generated browser VFS state was never copied over the
56 verified originals.

Validation: the Node 24 locked full build passed, as did eight focused
D3DIM, DirectInput, service-clock and host/renderer lifetime tests, refreshed
after the incoming main change. An earlier build refresh failed only on a
concurrent worker's pending callback-review anchor; that failure is retained.
The browser's supervised target exited 0 with no tracked leaks, both Chrome
output pipes reached EOF, guest memory was released, and the local server and
temporary profile closed. The outer tool session reported 143 separately;
this is not represented as a clean wrapper result. Small local evidence,
selected screenshots and receipts are in
`scratch/runs/nolf-original-startup-runtime-fix-20261212T3796/`.
No Boat box was created and no media or screenshots were published.
