# Urban Assault original Windows trial: source scout, 2026-12-27

Outcome: **authentic period Microsoft Windows trial identified; selective nonmusic recovery and redistribution remain blocked.** Original demo licence text and exposed archive members establish the candidate. No archive, executable, audio, recording or media was downloaded; no game, browser, emulator, lease, installer, licence acceptance or remote box was used. There is no runtime or playability claim. SimCity remains the first future eligible game startup.

Read `CLAUDE.md`, current `TODOS.md` PRIORITIES and `docs/agent-workflow.md`. Searches for `urban.?assault|urbanassault` in the registry, notes and priorities found no existing entry. The board confirms this fresh replacement occupied a retired task slot; higher priorities remain blocked/closed/owned. Observed free disk was 6,154,825,728 bytes, available RAM 4,083 MiB, watchdog PID 94040 and guardian PID 2813654 live. The 6 GB floor and game startup reserve were unchanged. Only this report and `scratch/runs/P4-urban-assault-demo-source-20261227/` are owned.

## Identity and provenance

The candidate is **Microsoft Urban Assault (Trial Version)**, the original 1998 Windows demo, developed by TerraTools. The decisive primary document is the [demo's EULA rendered from Maximum CD October 1998](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/EULA.TXT): its title explicitly identifies the trial and its agreement names Microsoft Corporation. This is original publisher content preserved by a third party, not a current Microsoft-hosted download or a publisher signature.

Independent period publisher-disc corroboration: [GameStar October 1998 CD contents, p. 1](https://download.gamestar.de/public/33400/33409/10_1998_cd.pdf) lists Urban Assault under demos at `\Demos\Urban\Msuademo.exe` and attributes the title to Microsoft. That proves a period demo distribution; it does not prove that GameStar's installer bytes equal the Maximum CD copy.

The [Maximum CD installer listing](https://discmaster.textfiles.com/browse/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE) exposes `UA_TRIAL.EXE`, Microsoft setup components, game assets and the trial EULA. The [single-player directory's parent](https://discmaster.textfiles.com/browse/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/LEVELS) reports five single-player and two multiplayer files. These are indexed file counts, not a tested level or gameplay count.

Do not substitute the retail `UA.exe`, Metropolis Dawn expansion, leaked development/source builds, AI helicopter patched executables, or OpenUA/UA:Source. The [community trial description](https://metropolisdawn.de/lexicon/entry/6-urban-assault-trial/) distinguishes original `ua_trial.exe` from its later OpenUA package and credits TerraTools/Microsoft. Its original-versus-community distinction is useful corroboration, not proof that any modern package is byte-identical to this disc candidate. Exact original trial revision/language and a publisher-authenticated checksum remain unknown.

## Availability and exact recovery coordinates

All checks were document/HTML/JSON requests on 2026-12-27. No payload endpoint was tested.

| Object | Exposed identity |
| --- | --- |
| [Preserved disc](https://archive.org/details/cdrom-maximum-cd-1998-10), [metadata API](https://archive.org/metadata/cdrom-maximum-cd-1998-10) | `maximum-cd-1998-10.iso`, 675,586,048 bytes; archive-supplied SHA-1 `645f01430328f6b759ea1862a3c73bda3d3b09f5`; metadata dates issue October 1998 |
| [Installer JSON](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE?json) | Exact member `Urban Assault/MSUADEMO.EXE`, 13,615,104 bytes, timestamp 1998-08-05; Cabinet archive detection with executable wrapper |
| Same installer metadata | DiscMaster-supplied BLAKE3 `2dd1dc226996738201146bf26aebdfc0c6f31648824bee2e600714806b5c8b8a`; not locally verified or a Microsoft signature |
| [Current community file information](https://metropolisdawn.de/filebase/file/6-urban-assault-trial/) | Advertises original trial, 13.23 MB, upload version 1.0.0 dated 2021-12-25; neither its payload availability nor equivalence was checked |

The ISO is a mixed magazine disc, not a minimal acquisition target. The original installer is the smallest **complete identified package** here; no claim that it is the globally smallest demo revision. Archive timestamps and checksums identify preserved objects, not authenticated release dates or provenance by themselves.

Exposed root members are `DUNGEON.TTF`, `EULA.TXT`, `how2play.txt`, `MULTIPLA.TXT`, `NUCLEUS.INI`, `README.TXT`, `DSETUP.DLL`, `DSETUP16.DLL`, `DSETUP32.DLL`, `MSS32.DLL`, `SETUP.EXE`, `SETUPENU.DLL`, `UA_TRIAL.EXE`, and directories `DATA`, `ENV`, `HELP`, `LEVELS`, `LOCALE`, `SAVE`. [DATA](https://discmaster.textfiles.com/browse/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/DATA) exposes `WORLD.INI`, `FONTS`, `MC2RES`, `OBJECTS`, `SCRIPTS`, `SET2`, `SET3`, `SET46`, `SETTINGS`, `SOUNDS`, `WIRELESS`.

## Requirements and original configuration

The [included July 1998 Microsoft README](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/README.TXT) specifies Windows 95 or higher, Pentium 133 or equivalent, 16 MB RAM, SVGA with 1 MB VRAM, compatible sound output and mouse; Direct3D acceleration and joystick are optional. It also gives 100 MB disk and a four-speed CD drive, but its purchasing language and retail-oriented instructions mean those two figures must not be presented as measured trial requirements.

The community page's attributed Microsoft trial description instead gives 27 MB installed, 12.9 MB compressed and DirectX 5 or later; these trial-specific numbers remain a secondary transcription, not independently recovered publisher trial requirements. Exact installed footprint, installer prerequisites and executable bitness remain unverified.

Original text/configuration is independently exposed: [NUCLEUS.INI](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/NUCLEUS.INI) selects `miles.engine`, 12 audio channels and movie player off. [ENV/ASSIGN.TXT](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/ENV/ASSIGN.TXT) maps relative data/save/help/level paths. Neither proves extraction alone replaces installation or supplies required registry state.

## Licence and selective nonmusic blocker

The original trial EULA grants installation/use and noncommercial reproduction/distribution, conditional on complete copies with copyright/trademark notices and the EULA. It licenses the software as one product and limits separating components across computers; it reserves ownership to Microsoft/suppliers and contains reverse-engineering restrictions with an applicable-law exception. This records the document's terms, not an enforceability determination. No licence was accepted.

A public **stripped** nonmusic package does not satisfy the documented complete-copy distribution condition. No separate permission for that route was found. A community file page's copyright label or open-source replacement engine does not grant rights to the original assets.

The [audio member listing](https://discmaster.textfiles.com/browse/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/DATA/SOUNDS) reports 82 WAV files plus `SPEECH/`. Names/durations suggest effects but do not prove every file is nonmusic. [WORLD.INI](https://discmaster.textfiles.com/view/36875/maximum-cd-1998-10.iso/Urban%20Assault/MSUADEMO.EXE/DATA/WORLD.INI) references effect samples, CD-track volume and movie paths; these may include inherited unused retail references. No media was opened or played. Music absence, embedded content classification and a complete nonmusic allowlist remain unknown. Muting audio would not establish a nonmusic acquisition.

## Reproducible route and stopping point

1. Reopen the linked GameStar index, Maximum CD metadata, nested listing and trial EULA. Retain the issue, exact case-sensitive paths and archive-supplied identifiers above. These document requests are the presently reproducible nonmusic route.
2. Before any future payload acquisition, resolve permission for selective extraction/distribution and classify every proposed member from original documentation. Obtain an authorized complete local source or a rights-holder-approved selective source; do not fetch the mixed ISO, whole installer or audio as a shortcut under this task.
3. If separately authorized later, recover the named original installer from that source and verify its size and archive checksum, while recording a local SHA-256. A match would establish preservation-copy identity, not a publisher signature. Do not mix it with community executables or retail assets.
4. Preserve relative directories and original EULA/notices. The exposed `SETUP.EXE` and `UA_TRIAL.EXE` are useful future installation coordinates, but no install command, registry recipe or minimum functioning subset is verified. Stop before installation/licence acceptance until those prerequisites and a lawful nonmusic selection are established.

This task closes with concrete licence/content-selection blockers, not a ready-to-fetch app manifest. No registry addition or startup is authorized by this report.

## Evidence and validation

Small ignored HTML/JSON evidence is retained under `scratch/runs/P4-urban-assault-demo-source-20261227/`, with source URLs, SHA-256 inventory, owned report patch and Git publication receipts. DiscMaster pages were retrieved successfully through ordinary HTTP after the web tool could not open them. The installer details page contains the host's automatic text/hex preview; it was not used to reconstruct an executable. No binary or media response was fetched.

Validation checks the document's required facts, evidence hashes/JSON, own-path patch and commit, and strict serialized pull/push. No code change means no compiler/FULL or runtime test was run. Box ID/state/expiry/stop receipt are all null; runtime acceptance is false.
