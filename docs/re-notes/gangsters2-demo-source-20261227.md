# Gangsters 2 demo source scout — 2026-12-27

Original 2001 Windows demo identified. **Selective nonmusic recovery and redistribution remain blocked:** an applicable game-specific licence and complete nonmusic/installed-file map are unknown. No game payload was downloaded, installed or run; no playability claim follows.

## Scope and prior coverage

Read `CLAUDE.md`, current `TODOS.md` PRIORITIES and `docs/agent-workflow.md`; searched registry and notes before research. The existing [Gangsters source report](gangsters-demo-source-20261227.md) covers the first game, not this sequel. No Gangsters 2 registration or recovery note was found. ROOT's 09:45:34 Uprising retirement/review supplied a free task slot. Actual scan showed three workers including this task; available disk was 6,087,667,712 bytes and RAM 4,350 MiB, with watchdog PID 94040 live. Higher rows remain owned/blocked; SimCity stays first eligible game startup. Only this report and ignored task evidence are owned.

## Identity, provenance and requirements

The [original English cabinet readme](https://discmaster.textfiles.com/view/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files/ReadMe.rtf) identifies Gangsters 2 Demo, version 1.00, dated May 16, 2001. It describes a tutorial and a scenario with three in-game days to eliminate Clarke Hamilton. Minimum requirements: Windows 98/ME, Pentium II 266 MHz, 64 MB RAM, DirectX 7-compatible 4 MB graphics and sound, 4x CD-ROM, 300 MB disk, mouse and keyboard. Recommended: Athlon/Pentium III, 128 MB RAM, 16 MB graphics, 8x CD-ROM. Section 2.1 says DirectX 7.1 or later while other passages say DirectX 7; preserve that inconsistency rather than invent a corrected version. These documents establish a Windows demo, not DOS, retail, a remake or a community edition. Executable architecture/version resources were not inspected.

The original [PC Gamer September 2001 disc catalog](https://discmaster.textfiles.com/view/24090/2001-09_-_Disc_7.6.iso/Data/demodata.txt) names Eidos Interactive as publisher and Hothouse Creations as developer, describes the tutorial/campaign demo, and points to `Demos/gangsters2/Setup.exe` and its readme. The actual preserved directory has the prefix `Software/`. Catalog fields give CPU 266, RAM 64, HD 241 and `gameDX2=8`; the latter two differ from the readme and are not silently substituted for its requirements.

Two original installer shortcuts identify [Eidos](<https://discmaster.textfiles.com/view/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files/Eidos%20Interactive.url>) and [the game site](<https://discmaster.textfiles.com/view/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files/Hothouse%20Creations.url>). They record historical addresses; the game-site endpoint was not contacted. This provenance is original documentation preserved by a third party, not a current publisher-hosted demo or verified publisher upload. The disc is a magazine publisher's compilation, not an Eidos-branded disc.

The [German PC Action July 2001 readme](https://discmaster.textfiles.com/view/39974/PCACDB0701.ISO/Demos/Gangsters2/DATA1.CAB/All_Files/ReadMe.rtf) separately identifies version 1.0 (D), May 16, 2001, explicitly calls it beta quality, and specifies 650 MB disk. Its [Setup.ini](https://discmaster.textfiles.com/view/39974/PCACDB0701.ISO/Demos/Gangsters2/SETUP.INI) names Gangsters2 Demo and German language `0x0007`. Do not merge this edition with the English one or assume equal bytes.

## Available metadata and exposed members

All linked preservation metadata/document pages returned HTTP 200 during this scout via bounded document-only requests. This establishes page availability, not successful payload retrieval.

The [English installer directory](https://discmaster.textfiles.com/browse/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2) exposes `data1.cab` (886.7 KiB), `data2.cab` (151.5 MiB), `data1.hdr`, `ikernel.ex_`, `layout.bin`, `Setup.bmp`, `Setup.exe`, `Setup.ini`, `setup.inx` and an external `Readme.rtf`. Most demo components are dated May 22, 2001. The external readme is 39.4 KiB, dated June 15; the cabinet readme is 94.2 KiB. Both documents were read; they must not be treated as byte-identical.

The [cabinet's All_Files listing](https://discmaster.textfiles.com/browse/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files) exposes:

| Kind | Members |
| --- | --- |
| Program | `Gangsters2Demo.exe` (3.7 MiB), `Binkw32.dll` (267.0 KiB) |
| Documentation | `ReadMe.rtf`, two publisher/developer URL shortcuts |
| Component directories | `Fonts`, `Game_Data`, `Graphics`, `Interface`, `Language`, `Levels`, `Mugshots`, `Music`, `Samples`, `Scripts`, `Sound`, `Video` |

These are virtual extraction paths reported by the index; the relationship between the split cabinets, displayed members and final installed paths has not been independently recovered. No complete installation/registry/dependency map or local payload hash exists.

The [Internet Archive metadata record](https://archive.org/metadata/Gangsters2Demo) independently labels a 2001 Windows demo, creator Hothouse, publisher Eidos, uploaded in 2014. It advertises `Gangsters2Demo.rar`, 159,886,122 bytes, MD5 `52a6b6d18b30fcbb3469ed690595c1ac`, SHA-1 `f383dfc6dbf16f830b2b2ca2d637ea6869510811`, with `filecount=10`. These are remote assertions, not locally computed fingerprints. No member-name inventory, licence, SHA-256 or identity with either cover-disc build is established. The RAR and its accompanying image/torrent were not fetched. Archive availability and an uploader's demo label do not establish distribution permission.

## Distribution terms and selective recovery blocker

The original [PC Gamer disc LICENSE.TXT](https://discmaster.textfiles.com/view/24090/2001-09_-_Disc_7.6.iso/LICENSE.TXT) grants limited single-computer use subject to third-party agreements, which prevail in conflicts. It restricts reproduction, distribution, transfer and modification, with an archival-copy exception tied to applicable law. It is not a general demo redistribution grant. No matching game-specific agreement or permission to redistribute an altered nonmusic subset was found in the exposed readme/member roots. Installer script text and any licence displayed during installation remain unexamined; no licence was accepted.

The original Eidos shortcut's [current HTTPS address](https://www.eidos.com/) redirects to Eidos-Montréal. Its linked [current terms, dated January 30, 2023](https://legal.eidosmontreal.com/en/terms-of-service/), reserve rights and describe limited personal, noncommercial use and restrictions. They do not identify this 2001 demo or establish its historical distribution terms. Applicability to this preserved edition and current Gangsters 2 rights ownership remain unknown. No current publisher demo download or demo-specific redistribution permission was verified.

Recovery must therefore stop at these reproducible document checks:

1. Reopen the linked disc catalog, original cabinet readme, disc licence and installer/member listings. Select the English PC Gamer edition explicitly; keep the German beta and Archive.org wrapper separate.
2. Obtain the applicable original demo agreement and a documented authorized source before acquiring game members. Do not fetch a whole ISO, RAR, installer, cabinet, or the site's “download all” output as a shortcut.
3. Use directory metadata to establish an explicit nonmusic allowlist and installed-path mapping before any future selective recovery. Exclude **all `Music/`**: its [38-member listing](https://discmaster.textfiles.com/browse/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files/Music) includes WAV music, DLS banks, DirectMusic styles and segments. File extension alone is insufficient. Hold `Video/` (embedded audio unknown), `Samples/`, opaque containers and unclassified files. The [Sound listing](https://discmaster.textfiles.com/browse/24090/2001-09_-_Disc_7.6.iso/Software/Demos/Gangsters2/data1.cab/All_Files/Sound) includes WAV ambience, RAW entries and opaque `Sound.dat`; names do not prove complete nonmusic classification.
4. Only after those blockers are resolved may a separately authorized task recover individually approved members, record source paths/sizes/SHA-256 and preserve notices. No executable recovery command or ready-to-run manifest is justified now. Whether omission of music permits startup is unknown.

## Evidence and outcome

Ignored evidence: `scratch/runs/P4-gangsters2-demo-source-20261227/`. It retains document responses, HTTP provenance, original text-only RTF documentation, rough text extractions for searching, checks, an owned report patch and publication receipt; `result.json` is written last. RTF text extractions are aids, not faithful rendered editions. No game archive/executable/music/recording/media download, runtime/browser/emulator/lease, compiler/FULL, source/registry/test/shared-index edit, remote box, perf run, worker or deployment occurred. Box ID/state/expiry/stop receipt: all null.

Outcome: authentic original Windows demo identified; exact licence and selective nonmusic recovery blockers documented. No playability, installation success, audio or performance claim.

## WineHQ source follow-up,30 December2026

[German-demo historical issues](gangsters2-winehq-screen-20261230.md) have primary fixed/closed evidence: menu mouse27142 in1.3.23, video test28491 around1.3.37 and timing28577 in1.5.8. They do not establish current unresolved Wine failures or validate the English edition. Current exact-demo rating and tested-byte identity remain unknown. No payload/runtime was acquired; the original selective-media intake remains closed.
