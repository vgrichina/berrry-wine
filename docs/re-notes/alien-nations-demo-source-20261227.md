# Alien Nations / Die Völker demo source — 2026-12-27

An authentic period Windows demo is documented: **Die Völker V2.0 – Sajiki Demo**, in German, on **PC Joker July 1999, disc 2**. Source identity is established by its original README and preserved disc directory, not by executing it. Selective nonmusic recovery and permission to redistribute a modified subset remain **BLOCKED**. No game payload, music, recording or other media was downloaded; no installer, browser, emulator, licence acceptance or runtime was used. No playability claim follows.

Repository check: `lib/apps.js` and Markdown reverse-engineering notes had no matching Alien Nations/Die Völker entry. `docs/win9x-compatibility-corpus-gaps-20261118.md` lists the title only, not a recovery recipe. P0–P3 remain owned/blocked as recorded in `TODOS.md` PRIORITIES and the board. ROOT's 09:24:54 UTC admission identifies this fresh fourth metadata slot; disk was 6,137,315,328 B free, RAM available 3,844 MiB, watchdog PID 94040 and guardian PID 2813654 live. SimCity remains first eligible game startup. This task changes only this report and ignored evidence.

## Identity, requirements and actual terms

The [original README](https://discmaster.textfiles.com/view/21707/PCJ0799CD2.bin/Demos/VOELKER/README.TXT) names V2.0, Sajiki and a completely German demo. It credits neo Software Produktions GmbH, copyright 1996–99, and references the original game, developer and JoWooD sites. The directory dates it 1999-05-10; that is preserved member metadata, not an independently authenticated release timestamp. The rendered default character encoding corrupts some umlauts but leaves the identity and conditions readable.

Its stated requirements are Windows 95/98/2000, DirectX 6, Pentium 200MMX+, 32 MB RAM+, 2 MB PCI graphics, 4x CD-ROM, compatible sound/mouse/keyboard, 70 MB installation space and at least 100 MB swap space. It also names Direct Media and Intel Indeo Video 5. Windows 2000 is the document's wording; no later revision date is inferred.

The terms define the demo as the entire package including instructions and components. Free copying for private purposes is expressly allowed. Commercial reproduction/transmission/storage, including excerpts, requires neo's written permission; modification is also restricted. No commercial hosting, public emulator distribution or stripped-subset permission is established. This paraphrase is not licence acceptance. [Original conditions](https://discmaster.textfiles.com/view/21707/PCJ0799CD2.bin/Demos/VOELKER/README.TXT).

## Reproducible source locations and exposed members

The [disc item](https://archive.org/details/PCJ0799CD2), [machine-readable metadata](https://archive.org/metadata/PCJ0799CD2) and [DiscMaster source page](https://discmaster.textfiles.com/browse/21707) identify PC Joker CD-ROM disc 2, July 1999, German. Metadata currently advertises `PCJ0799CD2.bin`, **809,661,888 bytes**, SHA-1 **e19c7262c8c06616a6c304ccd3947ae5ab581798**, and `PCJ0799CD2.cue`, 138 bytes, SHA-1 **08741a2f303064027ce05bc49fb5a059a040fcf9**. These are remote catalog values, not hashes of locally acquired payloads or proof of original publisher authorization. The disc includes unrelated material and an audio track; it is not an acquisition unit for this task.

Start at the [demo directory](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER). Its exact disc path is `PCJ0799CD2.bin:/Demos/VOELKER/`. Exposed members include `README.TXT`, `joker.bat`, `DieVoelker.exe`, `DSETUP.DLL`, `DSETUP16.DLL`, `DSETUP32.DLL`, and directories `DIRECTX`, `IntelIndeo5`, `MSDirectMedia`, `PC-DASH`, `SETUP`. The launcher is distinct from the installed game binary.

The [SETUP listing](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP) exposes InstallShield `DATA1.CAB`, `_SYS1.CAB`, `_USER1.CAB`, `_INST32I.EX_`, `SETUP.EXE`, `SETUP.INS`, `SETUP.INI`, `SETUP.LID`, `DATA.TAG`, `LANG.DAT`, `OS.DAT`, `LAYOUT.BIN`, `_ISDEL.EXE`, `_SETUP.DLL` and `SETUP.BMP`. These are names/classifications from HTML metadata only.

DiscMaster expands `SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/` into:

| Metadata location | Exposed contents | Limit |
|---|---|---|
| [Bin](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/Bin) | `DV.exe`, displayed as 708.0 KiB, dated 1999-05-10 | No locally verified executable bytes/hash or installed launch contract |
| [Data](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/Data) | `CDAudio.ini`; `SAJIKI/`, `SOUND/`; 25 unknown-format files including `dv.gd` (20.1 MiB), `mainmenu.gd` (13.7 MiB), `Sajiki0.dvm`, `Sajikis.mdb`, fonts and terrain-named files | Extensions and names do not prove absence of embedded music |
| [SAJIKI](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/Data/SAJIKI) | `DV.idb`, `interface.gd`, `interface.OD` | Formats unclassified |
| [SOUND](https://discmaster.textfiles.com/browse/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/Data/SOUND) | 68 WAV members named as SFX and `mentor/` with 81 entries | Names/durations alone do not classify every member as nonmusic; no audio fetched or heard |

The original [CDAudio.ini document](https://discmaster.textfiles.com/view/21707/PCJ0799CD2.bin/Demos/VOELKER/SETUP/DATA1.CAB/Ausf_hrbare_Programmdateien/Data/CDAudio.ini) sets `MENU=2`, `FIRST=2`, `LAST=2`. This establishes a track-2 configuration, not the contents of that track or a way to disable all music. Disc-root HTML separately lists `PCJ0799CD2-02.mp3`; exclude it and all audio-track recovery.

Independent publisher-disc corroboration: GameStar's original [August 1999 CD directory, PDF page 1](https://download.gamestar.de/public/32900/32937/08_1999_cd.pdf#page=1) lists Die Völker among demos at `\Demos\Voelker\Dievölker.exe`. Its bonus-disc patch `V2.02 SP 1` is listed separately. This proves another period demo distribution lead; it does not prove byte identity with the PC Joker Sajiki package. The GameStar PDF is the publisher's document, unlike archive uploader descriptions. Its July 1999 issue's Die Völker entry is a video, not this demo.

## Other editions and availability

The current [GOG storefront](https://www.gog.com/en/game/alien_nations) identifies Neo Software Produktions / THQ Nordic GmbH and Windows, and sells the full game with offline installation. It is current primary distribution information, **not an original demo grant**. Modern GOG requirements do not replace the README requirements. No purchase, soundtrack or other goodies were fetched.

The [Open Nations project documentation](https://github.com/Yeti47/open-nations) describes an unofficial fan reimplementation requiring an owned GOG copy. Its licence covers its project, not the original demo assets. It is not a period Windows demo. The [Titan Computer Mac demo listing](https://www.macgamefiles.com/detail.php?item=16928) is a different platform/version and is excluded. The Nations/Die Völker II and Gold/Mission Pack releases are also outside this demo identity.

A compact [Archive item](https://archive.org/details/AlienNations_1020), with [metadata](https://archive.org/metadata/AlienNations_1020), advertises `alien-nations.zip`, 32,622,321 bytes, SHA-1 `6aa409b6443a3e668aa3dc7b8e4f7fb532372788`. Its [HTML member listing](https://archive.org/download/AlienNations_1020/alien-nations.zip/) exposes only `setup.EXE`, 32,632,486 bytes, timestamp 2007-08-28. Exact demo version/language, provenance back to an original publisher download and equivalence to the PC Joker package are **unknown**. Do not treat its identifier suffix as a verified version. No ZIP or EXE was fetched. PC Games 07/1999 is another archive catalog lead, but its exposed 7z listing ends at disc images; it adds no verified installed-member map here.

## Document-first recovery recipe and precise stop conditions

1. Reopen the linked PC Joker item metadata and DiscMaster directories. Save only text/HTML metadata and the README rendering. Check the title, exact disc/member path, V2.0 Sajiki identity and original conditions. The README and `CDAudio.ini` are the currently identified document-only recovery candidates; this investigation fetched their rendered HTML only.
2. Before any later payload acquisition, resolve permission for the intended use: private free copying is expressly covered; commercial/public hosting and a modified subset are not established. Obtain a grant covering those uses if needed. Do not substitute current retail terms or an archive's availability for original demo permission.
3. Obtain a document-only complete member inventory, including CAB contents, sound classifications, container formats and installation destinations. Classify every selected member, including embedded resources, as nonmusic before selecting it. Exclude audio tracks, the MP3, music and mixed/unknown containers. `dv.gd`, `mainmenu.gd` and other unknown data currently prevent a complete allowlist; “Music off” would not establish safe acquisition.
4. Only under a separately authorized task, and after those blockers are resolved, recover individually named nonmusic members from the documented disc/CAB paths, preserve case/directory mapping and record exact per-file sizes and SHA-256. Do not fetch the whole BIN, CAB, installer or ZIP as a shortcut. `DV.exe` is a candidate installed executable, not an authorized or tested launch recipe. Registry keys, working directory, ancillary dependencies and the minimum installed set remain unverified.

Outcome: **AUTHENTIC_WINDOWS_DEMO_IDENTIFIED; SELECTIVE_NONMUSIC_RECOVERY_AND_PUBLIC_DISTRIBUTION_BLOCKED**. Evidence is `scratch/runs/P4-alien-nations-demo-source-20261227/`: metadata and HTML only, exact Git/report patch, focused document checks and final result. No code change, tests/registry/index edit, compiler/FULL, worker, lease, cleanup or remote box. Box ID/state/expiry/stop receipt are all null; runtime acceptance is false.
