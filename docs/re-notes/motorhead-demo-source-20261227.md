# Motorhead Windows demo source — 2026-12-27

Authentic period Windows demo identified; selective nonmusic recovery and redistribution remain blocked. Documentation/metadata investigation only: no game archive, executable, music, recording or media downloaded; no installation, licence acceptance, browser/emulator/runtime or playability claim.

## Scope and admission

Read `CLAUDE.md`, `docs/agent-workflow.md`, `TODOS.md` PRIORITIES and current board. Case-insensitive `motor.?head` search in `lib/apps.js`, `docs/` and `TODOS.md` found no existing entry. This fresh metadata task follows the released Urban Assault slot; higher rows were owned/blocked per current priorities/coordinator board. Initial free disk 6,065,942,528 bytes, available RAM 4,150 MiB, watchdog PID 94040 live. SimCity retains first eligible game startup. Ownership is limited to this report and ignored `scratch/runs/P4-motorhead-demo-source-20261227/`.

## Identity and provenance

- Current first-party developer history lists Motorhead dated April 1, 1998. This establishes DICE's historical title, not a current demo download or distribution grant. No current publisher-issued licence authorizing this demo's recovery/redistribution was established. [DICE: Our Games](https://www.dice.se/our-games).
- The original demo document identifies a playable edition **with intro**, product **MOW1PA02**, copyright 1998 Digital Illusions CE AB, exclusively licensed to Gremlin Interactive Ltd. It solicits bug reports before the finished game. This is direct demo evidence rather than an inference from an archive filename. [Original `demo2.txt`, rendered as HTML](https://discmaster.textfiles.com/view/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Data/demo2.txt).
- Its installer document labels the product **v0.99b** and reserves rights to Digital Illusions CE AB, 1997–1998. Treat that as the installer document's version; the executable's internal version was not independently inspected. Despite the filename `demo2.txt`, no equivalence to a community-labelled “Demo 2” is established. [Original `license.txt`](https://discmaster.textfiles.com/view/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/_user1.cab/USERSETUP_LANGINDOSIND/license.txt).
- A separate original magazine-publisher catalog confirms a Motorhead demo on GameStar July 1998 at `\Demos\Motor\Install.exe`. It does **not** establish byte identity with the Level installer below. [GameStar 7/98 CD contents, p. 1](https://download.gamestar.de/public/33500/33540/07_1998_cd.pdf).

The chosen recovery anchor is **Level (Czech), May 1998, issue 40**, identified as a Vogel magazine coverdisc by its archive catalog. The exact chain is `czlevel40cd` → `Level_1998-05_cd.bin` → `Demos/MotorHead/motordemo.exe`. This is a preservation copy of period distribution, not a current publisher-hosted source. [Disc catalog](https://discmaster.textfiles.com/browse/36609), [Internet Archive metadata](https://archive.org/metadata/czlevel40cd).

Do not substitute full retail/OEM discs, community repacks, patches, or the later PlayStation-derived Steam edition. A community version guide distinguishes these and multiple software/3dfx/multiplayer demos, but is a discovery aid rather than primary proof of this package's revision or rights. No remake was selected or verified. [Community version guide](https://motorhead.cc/versions.php).

## Requirements from this demo's own document

The cited `demo2.txt` specifies Windows 95, Intel Pentium 133 MHz, 24 MB RAM, DirectX 5.0 or newer installed beforehand, PCI SVGA with 1 MB RAM/high colour and DirectDraw 5.0 drivers, 40 MB free disk, and keyboard. Do not replace these with retail requirements or infer Windows NT support. It documents arrow-key driving and Escape exit; these are instructions, not tested behavior. Exact track/car/lap limits and renderer revision remain unknown.

## Availability and exposed members

On 2026-12-27 the metadata and member HTML pages returned HTTP 200. IA advertises `Level_1998-05_cd.bin`, **780,330,096 bytes**, remote SHA-1 `a8b134d7277e3f04abb2ec7698fa61f3b250fd17`. Neither the image nor its cue, scans or ancillary archive was fetched. Metadata availability does not prove a payload download would succeed or grant permission.

Discmaster's search metadata advertises `motordemo.exe`, **30,252,911 bytes**, dated 1998-02-16, remote BLAKE3 `6af99898117893210469dc576675e22d658101f21f5c1337ac5f107b86763c09`. These are archive-supplied values, not local byte verification. The earlier document timestamps are 1998-02-13; they do not prove an exact public release date. [Installer member listing](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe), [search metadata](https://discmaster.textfiles.com/search?q=motordemo&outputAs=json&limit=35).

The exposed InstallShield tree contains `data1.cab`, `_user1.cab`, `_sys1.cab`, setup support and scripts. In `data1.cab`:

| Exposed location | Meaning and recovery disposition |
| --- | --- |
| `Program_Executable_Files/motor.exe`, `SMACKW32.DLL` | Named program members, not downloaded or validated. |
| `Data/demo2.txt` | Original demo documentation; safe document-first recovery anchor. |
| `Data/cars`, `Data/tracks`, `Data/Data` | Asset directory names; not a complete classified allowlist. |
| `Data/Movies/demo.pak` | Approximately 21.3 MiB, two nested members reported; exclude entirely from nonmusic recovery. |
| `Data/sounds` | 38 WAV entries plus `STARTEN` subdirectory; names include `DANCE2.WAV`. Filenames/durations cannot certify absence of music. Exclude until classified from authoritative documentation. |

Member citations: [program group](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Program_Executable_Files), [data group](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Data), [movies listing](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Data/Movies), [sound listing](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Data/sounds).

`Data/Data` also exposes unknown `data1.bin`–`data5.bin` and other unclassified formats. Installed paths, registry dependencies, required files, intro-omission behavior and a complete nonmusic inventory remain unverified. Directory labels alone do not establish their contents. [Asset metadata](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/MotorHead/motordemo.exe/data1.cab/Data/Data).

## Actual terms and reproducible recovery boundary

The exposed 83-byte `license.txt` says **“All rights reserved”** and contains no permission to copy, modify, redistribute or distribute a stripped subset. Its presence does not establish that no other terms exist. Demo status, historical coverdisc inclusion and an archive download link do not establish public-domain/freeware status or a redistribution grant. Full applicable demo terms and authority for selective distribution remain **UNKNOWN**.

Reproduce the documentation investigation without fetching payloads:

1. Read the DICE history, original GameStar contents, IA JSON metadata and Level catalog URLs above. Confirm the exact disc identity and member path; retain retrieval date and metadata hashes.
2. Follow only `/browse/` listings and the two named text `/view/` documents. Record product MOW1PA02, v0.99b document label and requirements. Do not use archive-wide download, converted-media, playback or open-in-emulator links.
3. Before any future asset acquisition, obtain the applicable original demo distribution terms or rights-holder permission for the intended use/subset. Do not accept an installer licence during this scout.
4. Require a fully enumerated, documented nonmusic allowlist, including nested containers and executable-embedded resources, before requesting selective individual members from an authorized library or source. Exclude Movies, all music and unclassified sound/container members. Do not fetch an installer/disc first and strip media afterward.
5. A future authorized recovery must preserve archive member paths and record actual byte sizes/hashes plus an independently established install mapping. Do not substitute similarly named demo builds or retail patches.

**Stop condition:** the document/member provenance is reproducible now; a complete nonmusic runtime recipe is blocked by unknown classification/install mapping and missing applicable copying/distribution permission. No payload recovery or runtime admission follows from this report.

## Evidence and validation

Ignored evidence run: `P4-motorhead-demo-source-20261227`. Retained HTML/JSON only, source URL map, focused report/metadata checks, exact Git base and owned report patch; `result.json` written last. No source/registry/index/test edits or compiler/FULL run (documentation-only scope). No workers or remote boxes created; box ID/state/expiry/stop receipt are all null. Runtime acceptance is false.
