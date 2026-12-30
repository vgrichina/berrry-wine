# Magic & Mayhem: original Windows demo source scout (2026-12-27)

Outcome: **AUTHENTIC_WINDOWS_DEMO_IDENTIFIED; SELECTIVE_NONMUSIC_RECOVERY_AND_DISTRIBUTION_BLOCKED.** The original 1998 demo is documented inside two preserved magazine discs. No game archive, executable, music, recording or other media was downloaded; no installer, browser, emulator or guest ran. This is source research for Windows emulator compatibility, with no playability claim.

## Scope and priority

Read `CLAUDE.md`, `docs/agent-workflow.md`, `TODOS.md` PRIORITIES and recent board ownership. Searches of `lib/apps.js` and `docs/re-notes/` found no existing Magic and Mayhem entry. ROOT's 09:33:04 board entry retired Machines/Alien Nations and queued this metadata slot; higher rows were owned or blocked. Preflight found 6,111,657,984 bytes free on `/home`, 4,257 MiB available RAM and watchdog PID 94040 live. SimCity remains the first eligible game startup. Only this report and ignored run directory were owned, apart from required append-only board coordination.

## Identity and provenance

The current [ESRB record](https://www.esrb.org/ratings/3939/magic-and-mayhem/) names Bethesda Softworks and Windows PC. A [current account by original programmer Thaddaeus Frogley](https://thad.frogley.info/portfolio/magic-mayhem.html) identifies the Mythos project, his 1997–1999 involvement, and its Windows 95 implementation. These corroborate the original game, not a particular demo build or distribution permission.

The [preserved original demo readme](https://discmaster.textfiles.com/view/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Readme_Files/Readme.wri) is titled “Magic & Mayhem Demo” and dated 27/08/98 14:14. DiscMaster exposes an 8,064-byte Windows Write document and a three-page PDF conversion; its printed headers say pages 1–3 of 4. A fourth page's existence/content is unknown; none is reconstructed. The supplied pages specify Windows 95 or 98, DirectX 6, Pentium 133, a 4× CD-ROM drive, 16 MB RAM and SVGA graphics. These are demo requirements, not measured emulator requirements.

The [Level cover-disc catalog document](https://discmaster.textfiles.com/file/39334/LEVEL1098R.html?html=true&encoding=CP437) lists Magic & Mayhem under demos, credits Virgin, describes two levels, and names `/Magic & Mayhem/SETUP.EXE`, 16 MB RAM and 70 MB HDD. Its platform string literally reads `Win9M5`; use the demo readme for the unambiguous platform. The [preservation item metadata](https://discmaster.textfiles.com/browse/39334) identifies *Level 1998 November*, magazine coverdisc from Vogel, group Level (Romania), linked to [Internet Archive item LEVEL1098R](https://archive.org/details/LEVEL1098R). That collection identity and dating are catalog assertions, not a locally authenticated physical disc.

A [mirror of Bethesda's historical press release](https://bethsoft.racesimcentral.net/corporate/mmrelease.html) credits Mythos, identifies the earlier name *Duel: The Mage Wars*, and announces a US release in Q2 1999. Its displayed dateline is January 7, 1998; preserve that inconsistency without correcting it. Its 32 MB/8×/100 MB figures concern the announced product and do not replace the demo's requirements. The mirror is not a current publisher host. Current Bethesda-domain searches did not locate an original-demo offer or product-specific copying grant; current publisher availability and authorization remain unknown.

## Reproducible metadata locators and exposed members

All URLs below are HTML listings, not payload download instructions. On 2026-12-27 each fetched listing/document returned HTTP 200. This verifies document availability only.

| Source | Exact nested locator and evidence |
| --- | --- |
| Primary documented recovery candidate | [Level folder](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem): `LEVEL1098R.iso/Demos/Magic & Mayhem/`; InstallShield setup files and `DATA1.CAB` (displayed 48.7 MiB), dated 1998-08-27. |
| Independent disc-container lead | [The Games Machine 51 item](https://discmaster.textfiles.com/browse/22415), Xenia magazine coverdisc, 1998, linked to [IA cdrom-gamesmachinecd-volume-051](https://archive.org/details/cdrom-gamesmachinecd-volume-051). [Demo folder](https://discmaster.textfiles.com/browse/22415/HCDEMO_UK.iso/Magic%20%26%20Mayhem) exposes `Magic&MayhemDemo.exe`, displayed 49.3 MiB. |
| Second installer nesting | [Installer member listing](https://discmaster.textfiles.com/browse/22415/HCDEMO_UK.iso/Magic%20%26%20Mayhem/Magic%26MayhemDemo.exe/disk1): `disk1/data1.cab`, setup files and August 27 dates. Similar filenames, sizes and dates do **not** establish byte identity with Level. |
| Executable/configuration | [Program group](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Program_Executable_Files): `Chaos.exe` (displayed 1.9 MiB) and `CDROMDrive.cfg`. [DLL group](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Program_DLLs): `jpeg.dll`. |
| Realm data | [Celtic listing](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Realms/Celtic): `Forest`, `Plains`, `Celtic.cfg`, two numbered wizard files, two numbered scripts, `RealmView.cfg`, `regionNames.txt`, `Test.Cfg`. |

The [cabinet listing](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB) exposes 18 logical groups: AI experience, bitmaps, configuration, creatures, generic/high/low interface screens, high/low portraits, DLLs, programs, readme, realms, sounds, high/low speech boxes, sprites and wizards. These are extraction group names, not a proved installed directory layout. The [installation-type configuration](https://discmaster.textfiles.com/view/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Configuration_Files/Install%20Type.cfg) says `Type=Full`; that is an installation option inside the documented demo, not evidence of a retail edition.

The executable's server-generated [metadata page](https://discmaster.textfiles.com/view/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Program_Executable_Files/Chaos.exe?details) reports PE32, Windows 4.00 GUI, Intel i386. The HTML also contains a server-generated partial hex display; no executable bytes were downloaded as a payload and no disassembly or binary execution was performed. No local payload hash, signature, complete member census or installer destination map was established.

## Music boundary and actual terms

The [music configuration text](https://discmaster.textfiles.com/view/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Configuration_Files/music.cfg) references main track 2 and region-dependent tracks 3–11, with a comment about CD-track randomization. This is a track-number map, not music; it neither proves that audio tracks occur on either preserved disc nor authorizes retrieving them. Exclude all disc audio, soundtracks, recordings and music assets from recovery. The [sound group listing](https://discmaster.textfiles.com/browse/39334/LEVEL1098R.iso/Demos/Magic%20%26%20Mayhem/DATA1.CAB/Sound_Files) contains 227 entries, mostly named WAV effects plus documents/configuration; names and short reported durations alone do not prove every member is nonmusic. No audio was fetched, played or classified by listening.

The demo readme footer reserves Mythos copyright and states “Confidential and proprietary Not for reproduction.” This is a restrictive notice, not an affirmative demo redistribution license. No complete installer EULA or grant permitting selective extraction, modification, bundling or public distribution was exposed in the inspected documents. Their actual conditions remain unknown. Historical magazine distribution establishes a period distribution event; it does not establish a transferable right to republish this subset today. Do not equate public archive access or a demo label with such permission.

## Document-first recovery recipe and blockers

1. Reopen the Level item, original catalog and exact readme locator above. Compare title, date, minimum requirements and footer with the retained text. Use the Games Machine locator as a separate corroborating source; do not silently substitute its installer or claim identical bytes.
2. Obtain the demo's actual accompanying distribution agreement and applicable permission from the rights holder or an authorized source. Resolve the restrictive readme notice and whether private extraction, a nonmusic subset and redistribution are permitted. No licence was accepted in this task.
3. Before any separately authorized payload work, obtain a complete member manifest and installer destination map through documentation/metadata. Classify every selected member, including opaque realm/sprite/creature and speech/sound groups, for embedded music. Keep unknown containers excluded. Do not use blanket extraction, a whole-disc fetch, the self-extracting installer, CD audio, soundtrack files or broad WAV globs as a selective recovery method.
4. Only after these blockers are resolved, a future authorized task can recover explicitly allowlisted nonmusic members from the exact licensed source, preserve source-relative names, record locally computed sizes/hashes and map them to documented guest paths. At present there is **no complete nonmusic allowlist or runnable installation recipe**. Even `Chaos.exe` plus `jpeg.dll` is not a demonstrated sufficient set.

Original Windows demo identity is established. Current authorized payload availability, complete distribution terms, nonmusic classification and installation mapping block recovery. Retail disc/RIP packages, community compatibility installers, remakes and *The Art of Magic* sequel demos cannot fill these gaps. The original-game authorship and August 1998 readme identify this candidate without importing any later edition's contents or terms.

Evidence: `scratch/runs/P4-magic-and-mayhem-demo-source-20261227/` retains small metadata HTML, the original-demo document conversion/text, fetch receipts, focused document checks, report patch and Git publication receipt; `result.json` is written last. Documentation-only validation; no compiler/FULL or runtime tests. Remote box ID, state, expiry and stop receipt are all `null` because none was created.

## WineHQ edition screen,30 December2026

Wine34695/34696 explicitly concern Magic&Mayhem2:The Art of Magic, a separate target from this original1998 demo. [Batch source analysis](winehq-edition-batch-20261230.md) retains the distinctions and current unknowns. No payload or runtime was acquired; current exact-demo rating remains unknown and this source-only intake stays closed.
