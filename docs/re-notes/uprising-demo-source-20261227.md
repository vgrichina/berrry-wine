# Uprising: original Windows demo source scout (2026-12-27)

Outcome: **authentic period Windows demo identified; applicable distribution terms and selective nonmusic recovery remain blocked.** This report supports Wine Assembly's Windows game compatibility work. Only document and metadata pages were retrieved; no game archive, executable, music, recording or media payload was downloaded. No installer, browser, emulator, game, licence acceptance or runtime lease occurred. There is no playability claim.

## Identity and provenance

The selected candidate is the **German Uprising 3DFX Demo** on **GameStar April 1998**, `GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe`. The publisher's [April 1998 CD directory, PDF page 1](https://download.gamestar.de/public/33600/33666/04_1998_cd.pdf#page=1) explicitly lists that demo path. Its [page 4](https://download.gamestar.de/public/33600/33666/04_1998_cd.pdf#page=4) independently describes three training missions followed by a combat mission, Windows 95, Pentium 90, 16 MB RAM and a required 3dfx card. Its disk figure is 53 MB. The menu's Windows 3.1 support on page 1 describes the magazine launcher, not this game's platform.

The [preserved disc entry](https://discmaster.textfiles.com/browse/41075) identifies GameStar 1998 April and links [the archive collection](https://archive.org/details/GSCDA1998). This archival attribution plus the publisher-hosted catalog and included documentation support period-demo identity; they do not prove an original physical disc's chain of custody or publisher-signed byte identity. DiscMaster is an archival metadata/extraction service, not the current rights holder's download service.

The [current publisher page](https://ziggurat.games/game/uprising-join-or-die) identifies **Uprising: Join or Die**, original Windows platform, Cyclone Studios and October 17, 1997. It advertises current commercial storefronts. That date is the game's stated initial release, not this demo's release date. Do not substitute a current paid release, retail disc, Uprising 2, Uprising X, remake or reconstructed/community build. The [community reconstruction's own README](https://github.com/pdromnt/uprising_decomp) describes native C/OpenGL builds and a reconstruction with no selected project-wide licence; it is not the original demo executable and supplies no demo redistribution grant.

The selected [outer original instructions](https://discmaster.textfiles.com/view/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/liesmich.txt) and [inner instructions](https://discmaster.textfiles.com/view/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX/liesmich.txt) are dated January 20, 1998 in the index. They name Ubi Soft and The 3DO Company but also say Criterion Studios, whereas the current publisher names Cyclone. Preserve this attribution discrepancy; do not silently correct the original text. DiscMaster's default Amiga character decoding garbles some German characters; technical names and numeric requirements remain legible.

## Requirements and original installation instructions

The included instructions call for Pentium 90, 16 MB RAM, a 3dfx card and separately installed DirectX 5.0; Pentium 133 and 32 MB are recommended. They discuss Windows 95 swapping and approximately 50 MB additional free space. Their 57 MB game footprint differs from the magazine's 53 MB; neither is a measured footprint here.

They instruct extraction to any directory while preserving subdirectories, then starting `Uprising3dfxDemo.exe`. This is a documented direct-extraction layout, not an observed successful installation. The demo has three training missions and one mission, no save/load, and some English screen text despite German documentation. The full edition has additional campaign/multiplayer content. The outer readme also distinguishes equipment purchasing/upgrading in the full version. No actual installation state, driver behavior or minimum working subset was tested.

## Exposed source and member metadata

The [package listing](https://discmaster.textfiles.com/browse/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe) identifies a PKZip archive despite its `.exe` extension. Only HTML/JSON metadata was read. The outer package contains `liesmich.txt` and `Uprising_Demo_3DFX/`.

| Object | Metadata identity |
| --- | --- |
| [Outer package JSON](https://discmaster.textfiles.com/view/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe?json) | 22,718,624 bytes; indexed date 1998-01-21; BLAKE3 `d546323b5382618374df0d203fc3040f13fd12c4a0286618cc9bb736edc065a4` |
| [Demo executable JSON](https://discmaster.textfiles.com/view/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX/Uprising3dfxDemo.exe?json) | 1,906,176 bytes; indexed date 1997-12-19; BLAKE3 `48a590c294924c80795b80badecd2a9a0d9b244de5dd9ac4326093e2a6a581e0`; PE32/i386 Windows GUI metadata |
| [Opaque data JSON](https://discmaster.textfiles.com/view/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX/uprising.cln?json) | 37,845,831 bytes; indexed date 1997-12-11; BLAKE3 `bc197db6bc9e62b491fd4ec8979e7b578b4b5b132bfc8c09e0279829ce593e36`; unknown format |

These are remote archival hashes and file dates, not locally verified payload SHA-256 values, authenticated build numbers or formal demo release dates.

The [inner listing](https://discmaster.textfiles.com/browse/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX) exposes `Uprising3dfxDemo.exe`, `IFORCE.DLL`, `ramlockC.VXD`, `SMACKW32.DLL`, `uprising.cln`, `liesmich.txt`, `FONTS/` and `Grids/`. Its eight immediate children are not a recursive file count. The [FONTS listing](https://discmaster.textfiles.com/browse/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX/FONTS) exposes `LAUCLP__.TTF`, `Neuropol.ttf`, `campaign.cfg`, `hints.txt`, `settings.cfg`. The [Grids listing](https://discmaster.textfiles.com/browse/41075/GS0498.ISO/DEMOS/Uprising/Uprising_Demo.exe/Uprising_Demo_3DFX/Grids) exposes `depths/`, `gohs/`, `packs/`, `palettes/`, `skies/`, plus `.cam`, `.hzs`, `.lfl` and `.slk` files for Sahara and Training1–3. Subdirectory contents were not recursively inventoried. Unknown containers and executable resources are not certified music-free.

All retained document/metadata requests returned HTTP 200 on 2026-12-27. This establishes page availability only. Original-file links, archive download endpoints and payload integrity were not tested.

## Other demo and existing coverage

An earlier, separate [Level February 1998 disc package](https://discmaster.textfiles.com/browse/36605/Level_1998-02_cd.bin/Demos/Uprising/UPDEMO.EXE) exposes an English beta demo. Its [original README](https://discmaster.textfiles.com/view/36605/Level_1998-02_cd.bin/Demos/Uprising/UPDEMO.EXE/README.TXT), indexed August 28, 1997, identifies Cyclone, DirectX 5.0, Windows 95 and a target P133/32 MB configuration. Its RAR package metadata reports 18,477,014 bytes, unlike the selected German ZIP package. These are distinct candidates, not byte-identical mirrors. Do not merge their manifests or treat the beta's requirements as a minimum specification for the selected 3dfx build.

Registry and Markdown searches found no existing Uprising demo-source entry. The incidental [BG extractor reconciliation](bg-is5-extractor-reconcile-20261020.md) mentions a historical Uprising embedded-header compression problem. It identifies neither this disc/package nor a recoverable demo manifest; it is not evidence that this ZIP candidate needs that extractor, or that its extraction succeeds.

## Reproducible recovery boundary and terms

**Actual demo distribution terms remain unknown.** Neither included readme provides an explicit redistribution grant, and no separate applicable licence was exposed in the inspected immediate listings. Terms could exist inside opaque data or executable resources. Period magazine inclusion demonstrates that a demo was distributed there; it does not establish permission for anyone to redistribute the complete package or a stripped subset. Current commercial sale, archival access and community code terms do not supply that missing grant. No licence was accepted.

1. Reopen the publisher catalog, disc entry, two original readmes and three JSON records above. Match exact paths, sizes, dates and remote hashes. The ignored `sources.jsonl` records literal document URLs and response status.
2. Obtain the applicable original demo agreement or rights-holder confirmation for the intended acquisition and any subset distribution. Until then, redistribution authority remains unresolved.
3. Before any future payload transfer, establish an authoritative complete nonmusic allowlist, including `uprising.cln`, `Grids/packs/`, other opaque files and executable resources. Filename absence of a Music directory is insufficient. Exclude all unclassified content; do not fetch the complete mixed ISO/ZIP or another edition as a shortcut. `DemoStar/Music.wav` belongs to the magazine interface and is explicitly outside the proposed game recovery scope.
4. If separately authorized and those prerequisites are met, the indexed archive exposes individual-member pages under `Uprising_Demo.exe/Uprising_Demo_3DFX/`; these are the selective recovery mechanism. Preserve exact relative names and hash each permitted acquired member. No original-file link was followed here. A complete permitted selection and its total byte count remain unknown.
5. Follow the original preserved-subdirectory layout, with separately authorized dependencies. The documented entry point is `Uprising3dfxDemo.exe`; do not infer working driver/registry state or compatibility from these instructions. No runtime is authorized by this scout.

The exact remaining blockers are **applicable licence/distribution authority and complete nonmusic classification**. Original layout instructions exist, but selective recovery completeness is unproved. No playability, music-free payload, successful extraction or emulator support is claimed.

## Evidence and validation

Small ignored evidence: `scratch/runs/P4-uprising-demo-source-20261227/` contains metadata/document responses, source ledger, admission facts, focused document checks, report patch, Git publication receipts and an artifact hash manifest. `result.json` is written last. Git holds only this report. No source, registry, test, shared-index or TODO edits; no compiler/FULL, staging copies, cleanup, remote boxes, perf or workers.

PRIORITIES and the agent workflow were read. ROOT's BeastsAndBumpkins retirement/review supplied the replacement slot; actual process/resource checks permitted light document work and higher rows remained owned/blocked. Live watchdog PID 94040 and guardian PID 2813654 were confirmed. SimCity keeps first future eligible game startup. Box ID/state/expiry/stop receipt are all null.
