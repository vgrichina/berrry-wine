# Majesty original Windows demo: source scout, 2026-12-27

Outcome: **AUTHENTIC_WINDOWS_DEMO_IDENTIFIED; SELECTIVE_NONMUSIC_RECOVERY_AND_REDISTRIBUTION_BLOCKED.** Metadata and original documents identify a late-1999 pre-release demo of *Majesty: The Fantasy Kingdom Sim*, developed by Cyberlore and published by Hasbro Interactive. No payload was acquired or run; no playability, installed dependency map, or music-free runnable subset is established.

Registry (`lib/apps.js`) and Markdown notes were searched first, with no Majesty entry. `CLAUDE.md`, `docs/agent-workflow.md` and `TODOS.md` PRIORITIES were read. The coordinator's 09:28:19 Motorhead retirement supplied a free metadata task slot; higher rows remained owned/blocked. Preflight found 6,130,167,808 bytes free on /home, 4,207 MiB available RAM, watchdog PID 94040 and guardian PID 2813654 live. SimCity remains first eligible game startup. This report is the only tracked file owned by this task.

## Identity, date, and availability

Cyberlore's surviving [PC demo page](https://www.cyberlore.com/majesty/demo.htm) identifies a single quest, *Vampiric Revenge*, and advertises a 43.5-meg download, Pentium 166, 32 MB RAM, DirectX 7 and compatible video drivers. It explicitly distinguishes the Mac download. The [December 29, 1999 news entry](https://www.cyberlore.com/majesty/majesty-news.htm) says the demo had been released and directs slow-connection users to the February 2000 Computer Games Magazine issue. This establishes period distribution, not an exact release day or byte size.

The current [developer downloads page](https://www.cyberlore.com/majesty/downloads.htm) marks the PC demo unsupported and offers the separate Mac demo. Its PC retail updates, Northern Expansion patches, extra quests, screensavers and sound downloads are not substitutes. No old download endpoint was contacted. The [developer FAQ](https://www.cyberlore.com/majesty/majesty-faq.htm) describes the demo as made while the game was in alpha; its general game requirements and approximate 45-meg description do not override the particular disc README below. Retail, Gold, Gold HD, Majesty 2, community editions and other-platform ports are outside this source identity; none was acquired.

## Reproducible document and disc locators

All locators below were readable as HTML on 2026-12-27 using ordinary HTTP document requests. These are provenance/catalogue records, not proof that their underlying payload is currently downloadable or licensed for republication.

| Record | Exact locator and finding |
| --- | --- |
| Disc provenance | [Computer Games CGCD 111](https://discmaster.textfiles.com/browse/45667), a 2000 magazine coverdisc, references [archive item cgcd-111-sleeve-front](https://archive.org/details/cgcd-111-sleeve-front). Catalogue lists `CGCD111.iso`, 636.3 MiB. No ISO or sleeve image fetched. |
| Original publisher-disc instructions | [CGCD111.iso/read.me](https://discmaster.textfiles.com/view/45667/CGCD111.iso/read.me), internal issue 111; explicitly lists Majesty at `\DEMOS\MAJESTY\MAJESTY\SETUP.EXE`, and identifies the demos as Windows 95/98 programs. |
| Demo package listing | [demos/majesty/Majesty](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty): 21 immediate members. InstallShield `data1.cab` 36.1 MiB, `_sys1.cab`, `_user1.cab`, headers, script and setup files; `DX70eng.exe` is a separate bundled DirectX redistributable. |
| Original demo documentation | [Readme.txt](https://discmaster.textfiles.com/view/45667/CGCD111.iso/demos/majesty/Majesty/Readme.txt), internal date 11-04-99, calls itself the demo, names Cyberlore/Hasbro and *Vampiric Revenge*, and anticipates Q1 2000 retail release. |
| Independent period disc copy | [CGW April 2000 listing](https://discmaster.textfiles.com/browse/40417/CGWAPR00.ISO/majesty/MAJESTY) and [README.TXT](https://discmaster.textfiles.com/view/40417/CGWAPR00.ISO/majesty/MAJESTY/README.TXT). Internal README date is also 11-04-99, although catalogue timestamps differ (November 10 versus November 4). Byte equality and identical revisions are unverified. |

The demo README specifies Windows 95/98, DirectX 6.0 or higher, Pentium 166 MHz (233 recommended), 32 MB memory, 2 MB DirectX video, compatible sound, 4x CD-ROM and approximately 60 MB disk space. Its duplication notice is restrictive. The web demo page instead advertises DirectX 7; both statements are preserved rather than silently reconciled. These are original stated requirements, not emulator observations. Demo revision number, exact original web-package filename, web-package digest and exact byte size remain unknown.

## Exposed member map and nonmusic boundary

The following paths are catalogue-visible virtual archive paths, **not an installed manifest**. Displayed sizes are rounded catalogue values. Nothing establishes that all members are necessary or sufficient.

| Metadata listing | Exposed members / significance |
| --- | --- |
| [data1.cab](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab) | Groups `Program_and_Support_Files` and `System_DLLs`. |
| [Program_and_Support_Files](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab/Program_and_Support_Files) | `MajDemo.exe` (2.0 MiB), `Hsbr-mp.exe` (2.2 MiB), `tls7012d.dll`, `bytecode.bcd`, `gameopt.ini`, `majestysite.url`, `data/`, `quests/`. A filename is not a classification of embedded assets. |
| [System_DLLs](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab/System_DLLs) | `Msvcp60.dll`, `Msvcrt.dll`, `Msvcrtd.dll`; no redistribution or dependency inference. |
| [data/](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab/Program_and_Support_Files/data) | `Buildings.txt`, `Quests.txt`; opaque `Action.cam`, `Company.cam`, `constants.rgs`, `gpltext.cam`, `interfacedata.cam`, `maindata.cam`, `SOUNDDESC.CAM`, `soundfx.cam`, `Terrtype.cam`, `textdata.cam`, `tilesetdata.cam`, `Unittype.cam`. Music content of these containers is UNKNOWN; names such as soundfx do not prove music absence. |
| [quests/](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab/Program_and_Support_Files/quests) | `QuestDescriptions.txt`, `Vampiric_Revenge.q`. |
| [Outer Data/](https://discmaster.textfiles.com/browse/45667/CGCD111.iso/demos/majesty/Data) | Separate `demodata.cam` (412.9 KiB); purpose/content unclassified. |
| [gameopt.ini document](https://discmaster.textfiles.com/view/45667/CGCD111.iso/demos/majesty/Majesty/data1.cab/Program_and_Support_Files/gameopt.ini) | References `D:/DATA`, local DATA, four CAM loads, bytecode, quests and 800x600 16-bit DirectDraw. This does not resolve installed path rewriting or the external CAM dependency. |

Do not fetch a CAB, EXE, ISO or whole-directory download to discover its music contents. No existing classification proves a selective nonmusic payload boundary here. Muting would not solve acquisition of embedded music.

## Actual distribution terms and recovery stop conditions

The installer exposes [license.txt inside _user1.cab/Language_Independent_OS_Independent_Files](https://discmaster.textfiles.com/view/45667/CGCD111.iso/demos/majesty/Majesty/_user1.cab/Language_Independent_OS_Independent_Files/license.txt). The Hasbro agreement grants personal single-computer use, prohibits transferring reproductions, requires prior written consent for copying/dissemination/distribution, reserves ungranted rights and restricts modification and reverse engineering. It describes the software as supplied gratuitously, which is not an unrestricted distribution grant. Reading its indexed text did not involve installation or acceptance. The README's duplication prohibition reinforces this blocker; the magazine's directory-copy guidance does not establish a right to redistribute a stripped demo.

Cyberlore's current [website terms](https://cyberlore.com/docs/terms_of_use.htm) condition personal noncommercial use and prohibit mirroring without written permission. They contain inconsistent copying/distribution wording; they are not treated as an amendment to the specific Hasbro agreement or permission to republish this package. This report records the stated terms, not a legal determination.

Reproduce this scout by opening the primary demo/download/news pages, then the CGCD issue README, demo README, installer licence and listing links above. Keep requests to HTML/text metadata; do not activate any original, converted, image, audio, download-all or installer link. Compare the internal title/date, Windows requirements, exact disc path and quest identity; reject a Mac/Linux package, patch, retail image or later edition even if labelled Majesty.

**Stop before payload recovery.** To unblock, obtain rights-holder clarification covering the intended acquisition, extraction and any redistribution, plus a trusted document-level asset inventory that positively distinguishes music from nonmusic in every selected container and embedded executable resource. A future separately authorized recovery could then select only verified nonmusic members from an authorized local/connected source, preserve paths and notices, and record exact sizes/digests and installed mapping. Exclude all music and any mixed/unclassified container. If required files cannot be separated this way, the source remains unsuitable; no blanket extraction or runnable subset recipe is supplied. No licence was accepted here.

## Evidence and limits

Ignored evidence: `scratch/runs/P4-majesty-demo-source-20261227/`, containing small HTML metadata/document responses, URL/status receipts, SHA-256 manifest, report patch, Git publication record and final `result.json`. No game archives, executables, music, recordings, media, staging copies, runtime/browser/emulator/leases, build/compiler/FULL, tests, workers, cleanup or remote boxes were used. Verification covers document facts, locators, scope and the one-file Git patch only. All box ID/state/expiry/create/stop-receipt fields are null. Runtime and performance are unmeasured; playability is unclaimed.

## WineHQ edition screen,30 December2026

The Wine33819 display report is a historical hardware/compositor lead; the cited discussion requests demo testing without establishing a demo reproduction or exact edition. [Batch source analysis](winehq-edition-batch-20261230.md) retains the distinctions and current unknowns. No payload or runtime was acquired; current exact-demo rating remains unknown and this source-only intake stays closed.
