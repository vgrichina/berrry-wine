# Beasts & Bumpkins: original Windows demo source scout (2026-12-27)

**Verdict: authentic period Windows demo identified; selective nonmusic recovery and redistribution blocked.** No game payload was downloaded, installed or run. No playability, emulator compatibility or audio claim follows from this report.

## Scope and existing coverage

Read `CLAUDE.md`, `TODOS.md` PRIORITIES and `docs/agent-workflow.md`; searched `lib/apps.js` and Markdown reverse-engineering notes for Beasts/Bumpkins before acquisition research. No existing game entry or source report matched. The coordinator's 09:29:34 KnightsAndMerchants retirement supplied this fourth metadata task slot; its 09:29:52 board entry confirms the four actual workers. Initial headroom: 6,127,411,200 bytes free on /home, 4,156 MiB available RAM; watchdog 94040 and guardian 2813654 live. Higher priority work remained owned/blocked, and SimCity remains first eligible game startup. Only this report and ignored evidence were authored.

## Identity and provenance

1. [Current developer Worldweaver homepage](https://www.worldweaver.com/) explicitly identifies its game-development history as Beasts & Bumpkins, EA, 1997. This establishes current primary attribution, not a current demo download or a copying grant. The static HTML was retrieved directly; the web search reader could not open it.
2. [GameStar's publisher-hosted November 1997 CD documentation](https://download.gamestar.de/public/33800/33885/11_1997_cd.pdf), printed pages 165 and 168 (PDF pages 1 and 4), lists Beasts & Bumpkins under playable demos, with the precise locator `CD 2:\Demos\Beasts\Setup.exe`. It specifies Windows 95 and DirectX 3, and describes building a settlement and capturing at least three cows. This is contemporary disc documentation, not evidence that the game ran here. The full game on this issue's other disc is EarthSiege II; that label does not apply to Beasts & Bumpkins.
3. [DiscMaster's CNET 1997 collection directory](https://discmaster.textfiles.com/browse/42992/1997.tar/1997/3000-2119_4-10010651_Beasts_%26amp%3B_Bumpkins_demo) exposes `demo(1).zip`. The path contains literal `&amp;` in the archived name; `%26amp%3B` in these URLs is intentional. Its [original bundled readme document](https://discmaster.textfiles.com/view/42992/1997.tar/1997/3000-2119_4-10010651_Beasts_%26amp%3B_Bumpkins_demo/demo(1).zip/readme.txt), indexed 1997-06-17, calls it a demonstration, names Electronic Arts, and describes unzipping Beastsdemo, running setup and launching the demo from Windows Programs. The [exposed version-resource document](https://discmaster.textfiles.com/view/42992/1997.tar/1997/3000-2119_4-10010651_Beasts_%26amp%3B_Bumpkins_demo/demo(1).zip/beasts.exe/version.txt) reports Electronic Arts Ltd., `beasts.exe`, Windows32 application metadata, version 1.0.0.1 and copyright 1997. This resource version is not independently established as a public demo release number.

The original readme plus period publisher-disc documentation establish the period demo/platform identity. CNET preservation is a later archival chain, not an EA-hosted distribution or proof of authorization. Byte identity between that ZIP and the GameStar disc is **UNKNOWN**. No exact original release day or independently signed publisher checksum was found. The archive's 2019-09-13 timestamp and executable resource's 2000-01-01 timestamp are not treated as demo release dates.

## Availability and exposed members

The [ZIP metadata page](https://discmaster.textfiles.com/view/42992/1997.tar/1997/3000-2119_4-10010651_Beasts_%26amp%3B_Bumpkins_demo/demo(1).zip) and its `?json` metadata were reachable on the research date. They report **17,034,101 bytes**, 18 exposed members, and archive-side BLAKE3 `a03ac708dcf6d875e4bf92194f1dfb5fb89dc12540f835e68274471a1462ec5b`. This hash was read from metadata; it was not computed against downloaded game bytes. Payload delivery and continuing availability are untested. The GameStar PDF proves a disc locator, not present-day availability of a physical disc or disc image.

The [member directory](https://discmaster.textfiles.com/browse/42992/1997.tar/1997/3000-2119_4-10010651_Beasts_%26amp%3B_Bumpkins_demo/demo(1).zip) exposes:

| Group | Exact member names | Recovery implication |
| --- | --- | --- |
| Original document | `readme.txt` | Read documentation before any payload recovery. |
| Program/installer | `beasts.exe`, `bbuninst.exe`, `setup.exe`, `QMIXER95.DLL` | Not downloaded; installed dependency map and embedded content classification unknown. |
| Icon | `beasts.ico` | Exposed icon member; not downloaded. |
| Data | `BBRBANK.FAT`, `BBSPRAUT.FAT`, `BBSUMMER.FAT`, `BBWINTER.FAT`, `DARKNESS.LUD`, `misc.box`, `missions.box`, `mistext0.box`, `MIX.DAT`, `REFLECT.DAT`, `SPEECH0.BOX`, `VIDEO.BOX` | Opaque containers; names alone cannot prove absence of music. |

Windows 95 and DirectX 3 are confirmed by the contemporary disc document. CPU, RAM, disk requirement, graphics mode, language, installed directory, registry state and minimal runtime file set are **UNKNOWN** from the primary documents inspected. Do not substitute retail requirements or infer requirements from modern compatibility reports.

## Actual terms and exact blocker

The original bundled readme states that the demonstration is promotional, prohibits sale/rental, reserves copyright, and requires prior written EA consent for copying/reproduction. It also disclaims warranties and describes installation. This is restrictive demo documentation, not a shareware/freeware redistribution permission. No separate granting demo EULA or written permission for this archive, selected assets, browser hosting or stripped redistribution was established. Those permissions remain **UNKNOWN**; the explicit copying restriction blocks a positive recovery/distribution authorization claim.

The [current EA User Agreement](https://www.ea.com/legal/user-agreement), marked updated December 17, 2026 when retrieved, describes a limited personal noncommercial licence and reserves copying/modification/distribution except where authorized or legally permitted (§2). It does not identify this 1997 demo or establish a title-specific recovery grant. Its applicability to this historical package is **UNKNOWN**. Merely reading the public document here did not involve an account, installation or licence acceptance.

## Reproducible document-first recovery route

1. Reopen Worldweaver's current page and GameStar's publisher PDF. Confirm the title, 1997 issue, playable-demo category, Windows 95/DirectX 3, and exact CD 2 locator above. Retain the document URLs and hashes with the investigation.
2. Reopen the CNET collection's directory, ZIP member listing, original readme, version-resource text and ZIP `?json` metadata using the cited URLs. Check the literal archived path, size, archive-side hash and 18 names. This step only reads metadata/documents; it does not fetch the ZIP, ISO, executable or a media member.
3. **Stop before payload acquisition:** obtain the actual applicable demo licence or written rights-holder permission resolving copying, selective extraction and intended use/distribution. A demo label, age, mirror listing or magazine appearance supplies no general grant. Do not accept a licence or contact historical FTP/download endpoints as part of this recipe.
4. If separately authorized later, first obtain a document-only complete member/container inventory with trustworthy classification of embedded music, including `VIDEO.BOX`, `SPEECH0.BOX`, `MIX.DAT`, all FAT/BOX containers and executable resources. Hold every opaque member until classified. No safe nonmusic allowlist is established here; a filename extension filter would be insufficient. Missing music must not be reconstructed.
5. Only after both blockers are resolved may a future task define exact nonmusic members, hashes and installed dependencies from an authorized local copy or independently authorized source. Exclude all music, recordings and music-bearing video/containers. Do not bulk-fetch the ZIP or entire magazine disc for this task. If the required container cannot be separated without acquiring protected music, retain the blocker and request a rights-cleared nonmusic subset. Installation and runtime validation require a separate task.

Retail ISO/rips, modern compatibility bundles and fan patches are not substitute demos. [The fan-patch project's own documentation](https://github.com/bb-patch/bb-patch) identifies a modern patch for the 1997 game and a retail-CD-based input; its code licence does not license EA game assets. Later remakes or similarly named games do not establish original demo provenance.

## Evidence and validation

Ignored evidence: `scratch/runs/P4-beasts-and-bumpkins-demo-source-20261227/`. Contains selected metadata/document HTML, archive JSON, publisher PDF/text, retrieval manifest, report patch and focused document checks; `result.json` is written last. No payload/media, runtime, browser, emulator, lease, compiler/FULL, registry/test/shared-index edit, worker, remote box or performance run. Box ID/state/expiry/stop receipt: **null**. Report checks validate the cited metadata fields, member names, document restrictions and report boundaries; no game acceptance is asserted.

## WineHQ edition screen,30 December2026

Wine48381 was resolved NOTOURBUG in2024 after a graphics-driver/distribution update; its owned-copy report does not establish a demo failure. [Batch source analysis](winehq-edition-batch-20261230.md) retains the distinctions and current unknowns. No payload or runtime was acquired; current exact-demo rating remains unknown and this source-only intake stays closed.
