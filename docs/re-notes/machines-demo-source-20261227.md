# Machines: original Windows demo source scout (2026-12-27)

Outcome: **authentic period Windows demo identified; demo distribution terms and complete selective nonmusic recovery remain blocked.** This is a document/metadata investigation for Wine Assembly's Windows compatibility corpus. No game archive, executable, music, recording or media was downloaded; no installer, browser, emulator, game, lease or licence acceptance occurred. There is no playability claim.

## Identity and provenance

The candidate is the original **Machines** demo from Acclaim/Charybdis, preserved on **PC Player June 1999, disc B**, at `PCP0699B.iso/Demos/Machines/`. The decisive primary document is the [included demo instructions](https://discmaster.textfiles.com/view/33846/PCP0699B.iso/Demos/Machines/readme.txt), internally revised **2.19.99**; its indexed file date is **1999-03-18**. It explicitly describes a restricted demo and an Acclaim Entertainment / Machines Demo Start-menu entry. These are different date fields, not a verified release date.

Independent publisher-disc corroboration is [GameStar's June 1999 CD directory, page 1](https://download.gamestar.de/public/33000/33030/06_1999_cd.pdf): its Bonus-CD strategy demos include Machines at `\Demos\Machines\Setup.exe`. This establishes period magazine distribution, not equality between GameStar and PC Player bytes. The [preserved PC Player collection entry](https://discmaster.textfiles.com/browse/33846) identifies the issue and links its [Internet Archive collection](https://archive.org/details/pcplayerarchiv93-01). DiscMaster is an archival host, not Acclaim's current distribution service; optical-disc authenticity and publisher-signed hashes are unverified.

The [executable metadata](https://discmaster.textfiles.com/view/33846/PCP0699B.iso/Demos/Machines/data1.cab/full/machines.exe?json) identifies PE32, Intel i386, Windows GUI. Its reported subsystem version 3.10 does **not** make this a Win16/Windows 3.1 demo; use the original requirements below. No executable bytes or disassembly were acquired.

Do not substitute retail discs, retail patches, later freeware claims, or modern ports. The [current NightDive-Studio repository README](https://github.com/NightDive-Studio/machines/blob/master/README.md) describes a GL port source release with Night Dive's permission; its [licence](https://github.com/NightDive-Studio/machines/blob/master/LICENSE.md) is GPLv3. This is current publisher-hosted source documentation, not the 1999 demo's binary/asset distribution agreement. The [community fork's own README](https://github.com/WiredForWar/machines/blob/master/README.md) says it differs from the original source and uses separate modern assets and executable packages. Neither is the target demo.

Several demo revisions exist as archival leads. A [community recovery post](https://wiredforwar.org/topic/155/demo-versions-contains-early-beta-stuff) names January 14, February 19 and February 23 packages and associates the last with PC Player 06/99 B. Treat those names as a collector's account, not authenticated build identifiers. The selected candidate is pinned by its exact disc/member path and metadata below; its formal version number, original release day and equivalence to those repackaged ZIPs remain unknown. The inspected instructions are English; a formal language/revision identifier is unverified.

## Original requirements and scope

The original demo instructions specify Windows 95/98, Pentium 200 MHz or better, a Direct3D accelerator or fully compatible card, 32 MB RAM, 4× CD-ROM and 85 MB free disk. They recommend another 100 MB free for Windows swapping. DirectX 6.1 is listed; the notes allow 6.0 for the game and require 6.1 for online fixes. Aureal A3D and DirectSound-compatible cards are supported.

The document advertises two campaign missions, one skirmish and one multiplayer level, with up to four LAN/Internet players and a two-player Internet recommendation. These are documented features, not executed coverage. It says voice-overs, music, ambient sounds, FMV and in-game cut scenes were removed to reduce size. The actual indexed package nevertheless contains a Smacker movie; this statement alone cannot certify every member as nonmusic. Installed dependencies, registry writes, exact installed footprint, minimum working subset and operation without particular assets remain unverified.

## Available source and exposed members

All retained DiscMaster listing/document/JSON requests returned HTTP 200 on 2026-12-27. Availability means metadata and document access; payload endpoints and payload integrity were not tested.

| Object | Archival identity |
| --- | --- |
| [Original installer directory](https://discmaster.textfiles.com/browse/33846/PCP0699B.iso/Demos/Machines) | Expanded InstallShield distribution; `Setup.exe` and adjacent cabinets/header/script files |
| [Payload cabinet metadata](https://discmaster.textfiles.com/view/33846/PCP0699B.iso/Demos/Machines/data1.cab?json) | `data1.cab`, **72,916,628 bytes**, dated **1999-02-23**; archive-supplied BLAKE3 `467c67891c224841e03d41c837b29f1838e6ad62cc6ebabb84f6ad0d165ae57a` |
| [Demo executable metadata](https://discmaster.textfiles.com/view/33846/PCP0699B.iso/Demos/Machines/data1.cab/full/machines.exe?json) | `data1.cab/full/machines.exe`, **7,572,480 bytes**, dated **1999-02-23**; archive-supplied BLAKE3 `c5464f283768a67ca4f61229a61b7bc37766e59f1580b49e001becd558cf950a` |

These are remote archival identifiers, not locally verified SHA-256 values or publisher signatures. No claim that this is the smallest available demo package is made.

The outer installer directory exposes `Setup.exe`, `SETUP.INI`, `setup.ins`, `setup.lid`, `setup.bmp`, `layout.bin`, `DATA.TAG`, `lang.dat`, `os.dat`, `macunin.dll`, `_INST32I.EX_`, `_ISDel.exe`, `_Setup.dll`, `_sys1.cab`, `_sys1.hdr`, `_user1.cab`, `_user1.hdr`, `data1.cab`, `data1.hdr`, `readme.rtf`, `readme.txt` and `~$readme.rtf`. The indexed RTF is 18 pages; only its HTML metadata page was read, not its converted PDF/images.

The [payload's `full` directory](https://discmaster.textfiles.com/browse/33846/PCP0699B.iso/Demos/Machines/data1.cab/full) exposes:

- `machines.exe`, `a3d.dll`, `machstrg.dll`, `mmxww32d.dll`, `MSS32.DLL`, `SMACKW32.DLL`, `mach1.met`, `models.bin`.
- `data/` with `chatmsgs.txt`; `models/` with `planet`, `texture2`, `texture4`; `pdata/` with 21 `.arb`, `.bin` and `.psb` members; `gui/` with 12 subdirectories, including `sounds`.
- [`sounds/`](https://discmaster.textfiles.com/browse/33846/PCP0699B.iso/Demos/Machines/data1.cab/full/sounds) with 109 indexed WAV files and a `vemail` directory; names and short durations alone do not classify every file.
- [`flics/`](https://discmaster.textfiles.com/browse/33846/PCP0699B.iso/Demos/Machines/data1.cab/full/flics) with `animatic.smk` (reported 1m28s, 34.0 MiB) and `gui/`. Its soundtrack/content was not opened.

Here `full` is an extraction group **inside the documented demo**, not evidence of a retail edition. The cabinet listing's immediate-child count is not its recursive file count. No complete recursive inventory or minimal runtime manifest is claimed.

## Distribution terms and reproducible recovery boundary

**Demo-specific licence terms remain unknown.** The consulted original instructions and installer listings do not expose an applicable redistribution grant. No separate licence text was identified in those listings; terms may be embedded in installer resources or elsewhere. The modern GPL source release does not establish a grant covering this original demo executable and all bundled assets, nor permission to redistribute a stripped subset. Public archival availability and collector download links are not proof of such permission. No licence was accepted.

The reproducible document-first route is:

1. Reopen the linked GameStar catalog, PC Player collection/directory, original instructions, cabinet listing and two JSON metadata pages. Match the precise case-sensitive paths, sizes, dates and remote hashes above. Retained `sources.json` records literal URLs and responses.
2. Obtain the original applicable demo agreement or rights-holder confirmation covering the intended acquisition and any selective redistribution. Stop before treating the demo as freely redistributable or applying the source-code GPL to its assets.
3. Before any future payload transfer, establish an authoritative complete nonmusic allowlist, including executable resources and opaque `mach1.met`, `models.bin`, `.arb`, `.bin` and `.psb` content. Resolve all WAV and movie classifications. Exclude `flics/animatic.smk` and any other unclassified media from a proposed nonmusic acquisition; the original no-music statement is useful evidence but does not settle the indexed movie or all assets. Do not fetch a mixed ISO, complete cabinet or repackaged ZIP as a shortcut.
4. If separately authorized and those prerequisites are met, the exposed selective mechanism is individual original-member retrieval below `data1.cab/full/`, preserving relative names and separately hashing each acquired file. The member pages expose original-file links; none was followed here. A complete permitted selection, its minimum byte count and whether individual extraction supplies all installation state are unknown.
5. Recover installation mapping from original documentation or an authorized local source before preparing a manifest. `Setup.exe` and its adjacent InstallShield files identify the original installation entry point, but direct-copy setup, registry state and DLL requirements have not been verified. Do not fill missing files from retail or community packages.

This closes with exact **licence, nonmusic-classification and installed-layout blockers**, rather than a ready-to-fetch game manifest. It authorizes no runtime investigation.

## Evidence and validation

Small ignored evidence is in `scratch/runs/P4-machines-demo-source-20261227/`: HTML/text/JSON responses, admission facts, source ledger, evidence hashes, owned report patch and Git publication receipts; `result.json` is written last. Requests fetched only document/metadata bodies, with no automatic linked-resource retrieval. The executable JSON contains host-generated PE header metadata, not a downloaded executable.

Registry and Markdown-note searches found no existing matching demo entry before this report. Current PRIORITIES, agent workflow and recent board were read; ROOT confirmed a fresh retired task slot under cap four. Admission observed 6,137,413,632 bytes free disk, 4,044 MiB available RAM, live watchdog PID 94040 and guardian PID 2813654; higher rows remained owned/blocked. SimCity keeps first future eligible game startup. Only this report is published; no source, registry, test, shared index or TODO edits, compiler/FULL, workers, staging copies, cleanup, remote boxes or perf work occurred. Box ID/state/expiry/stop receipt are all null.
