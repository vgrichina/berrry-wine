# Knights and Merchants Windows demo source scout — 2026-12-27

**Authentic 1998 Windows demo identified; selective nonmusic recovery and distribution remain blocked.** This report records documents and catalog metadata only. No game archive, executable, music, recording or media was downloaded; no installer, licence acceptance or runtime occurred. No playability claim.

## Admission and prior coverage

Read `CLAUDE.md`, `docs/agent-workflow.md` and current `TODOS.md` PRIORITIES. Searches for Knights and Merchants / KnightsAndMerchants / KaM demo in `lib/`, `docs/`, the candidate manifest and TODOS found no existing entry. Panzer General II had released its metadata slot; ROOT confirmed this fresh assignment at 09:22:40 UTC. Higher rows remained owned, held, missing inputs or runtime disk-blocked. Initial free disk was 6,144,385,024 B, available RAM 4,550 MiB; watchdog 94040 and guardian 2813654 were live. The 6 GB floor passed; the recorded 6,268,435,456 B game-startup reserve did not. SimCity remains first future eligible game startup. No workers or remote boxes were created.

## Identity and provenance

The selected candidate is the English **Knights and Merchants Demo V0.92, June 11, 1998**. Its [original readme](https://discmaster.textfiles.com/view/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants/_SETUP.1/readme.txt) credits TopWare Interactive and Joymania Entertainment and describes limited demo functionality ahead of the full release. It specifies DirectX 5.0+, 24 MB RAM, Pentium 90 for 800×600 or Pentium 200 for 1024×768, and an SVGA card with at least 2 MB. Its full-version feature promises are not demo features.

The [executable metadata page](https://discmaster.textfiles.com/view/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants/_SETUP.1/KaM_DEMO_1024.exe) reports PE32, Windows 4.00 GUI, Intel i386. Only the catalog's platform identification was used; no binary was reconstructed or analysed. The [installer configuration document](https://discmaster.textfiles.com/view/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants/_SETUP.LIB/SETUP.INI) independently identifies Win32 and Joymania's demo. Its generic application version `1.0` does not replace the original readme's demo revision.

The carrier is [LEVEL0798R](https://archive.org/details/LEVEL0798R), a Vogel Publishing Romanian magazine cover disc. [DiscMaster](https://discmaster.textfiles.com/browse/39365) labels it “Level 1998 November (Alt)”; [Internet Archive metadata](https://archive.org/metadata/LEVEL0798R) instead titles it “Nr. 11/1998 July 1998,” with date `1998-07`. This inconsistent issue/month metadata remains unresolved. It does not alter the dated internal readme. The mirror is not publisher-operated, and its metadata does not establish current distribution permission.

Exact documentary recovery locator:

`LEVEL0798R` → `LEVEL0798R.iso` → `Demos/Knights & Merchants/` → `_SETUP.1/readme.txt`.

The archive advertises `LEVEL0798R.iso` as 775,362,672 bytes, MD5 `c2a0e23338160a856fa50e9bd4b41c92`, SHA-1 `344c10052fcd1333e163b4e9947707f18f9949cd`. These are remote assertions for the whole carrier, **not locally verified hashes or an instruction to fetch it**. Exact demo archive/member byte hashes remain unknown.

## Independent period publisher-disc corroboration

[GameStar's own August 1998 disc documentation](https://download.gamestar.de/public/33500/33500/08_1998_cd.pdf), printed pages 149 and 152, lists a German demo at `\Demos\Knights\Km_ger91.exe`, Windows 95, Pentium 90, 24 MB RAM and 23 MB disk. This is contemporary documentation of a separate package, not proof of byte identity with English 0.92.

[GameStar disc catalog](https://discmaster.textfiles.com/browse/41078) and its [exact installer listing](https://discmaster.textfiles.com/browse/41078/GS0898.ISO/demos/knights/km_ger91.exe) expose that same path. The listing shows only `1024`, `ICON` and an installer `string.txt`; it is not a complete payload manifest. [Archive metadata](https://archive.org/metadata/GSCDA1998) advertises carrier `1998-08/GS0898.ISO`, 676,675,584 bytes, SHA-1 `ee4142a50fe3c6e32f5e6016f662881e2a795cfe`. No payload availability or hash was verified by fetching it.

## Exposed members and installation map

The English [demo directory](https://discmaster.textfiles.com/browse/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants) exposes eleven children: `_INST32I.EX_`, `_SETUP.1`, `_SETUP.LIB`, `SETUP.INS`, `DISK1.ID`, `SETUP.INI`, `SETUP.ISS`, `_ISDEL.EXE`, `_SETUP.DLL`, `SETUP.EXE`, `SETUP.PKG`. The main payload is catalogued as InstallShield Z, rounded 11.4 MiB.

Its [nested member listing](https://discmaster.textfiles.com/browse/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants/_SETUP.1) exposes 103 children: 10 images, 46 audio, 3 music, 5 text, 2 executables and 37 unknown files. Identical names/content may represent multiple installation destinations; this is not a proven recursive installed-file count.

| Exposed members | Recovery implication |
| --- | --- |
| `KaM_DEMO_800.exe`, `KaM_DEMO_1024.exe`, `readme.txt`, `setup.cfg` | Installer configuration maps these to the installation root. Member timestamps differ, including a catalogued 2000-01-01 on the 800 executable; do not treat all timestamps as a verified build date. |
| `Busy.mid`, `Spirit.mid`, `Spring.mid` | Explicit music: exclude all three, mapped by installer configuration to `data/Sfx/`. Do not retrieve, preview or convert. |
| `sounds.dat` | Also mapped to `data/Sfx/`; contents and absence of embedded music unknown. |
| `mission0.dat`, `mmission0.dat`, `save00.map`, `save29.map` | Configuration maps missions under `data/Mission/`, maps under its `SMaps/` and `MMaps/` directories. |
| Fonts, palettes, `.rx` resources, `.dat`/`.lib` files | Installation groups include `data/Defines`, `data/Misc`, `data/Gfx`, `data/Gfx/Fonts`, `data/Gfx/Res`. Names alone do not prove nonmusic contents. |
| WAV files such as `ATTACK0.wav`, `SELECT0.wav`, `STORM0.wav` | Configuration maps speech under `data/Sfx/speech.eng/` by unit. No recording was acquired or auditioned; no audio allowlist is approved here. |

The [original response document](https://discmaster.textfiles.com/view/39365/LEVEL0798R.iso/Demos/Knights%20%26%20Merchants/SETUP.ISS) records destination `<ProgramFilesDir>\KaMDemo` and program folder `KnightAndMerchants-DEMO`. These are authored installer settings, not an observed successful installation. The detailed configuration has 22 groups and source paths beginning `E:\demo.eng\`; those authoring-drive paths must not be used as guest paths. Installed dependencies, registry changes, minimum safe subset and ability to run without music remain unverified. The disc catalog's 16 MB RAM claim conflicts with the original readme's 24 MB; retain the readme requirement rather than silently lowering it. Catalog-only free-disk guidance is 35 MB for the English package.

## Current publisher and edition boundaries

[TopWare's current product page](https://www.topware.com/us/knights-and-merchants.html) still names Joymania and TopWare and lists PC/Mac. Its Windows 98/XP/Vista/7, DVD and much larger memory requirements describe the currently presented commercial product; they are not evidence of this 1998 demo's requirements or a demo distribution grant. The [publisher's company history](https://www.topware.com/us/company.html) separately lists a 2018 Digital Deluxe edition. Neither is the selected demo.

[KaM Remake's own readme](https://github.com/Kromster80/kam_remake/blob/master/Readme/Readme_eng.html) describes a newly written community engine and requires ownership of the original game. Its “demo” title and freeware engine do not identify or license original 1998 demo assets. The Peasants Rebellion, later timed trials, HD/digital editions and Linux/MorphOS/Mac ports must remain separate artifacts. No claim is made that their terms or assets transfer to version 0.92.

## Distribution blocker and reproducible recovery procedure

The inspected original readme and installer documents provide **no verified demo redistribution grant or complete EULA**. A demo label, historic cover-disc inclusion, mirror accessibility and present retail sale do not establish permission for a stripped hosted emulator corpus. Exact rights for copying, public hosting, modification and subset redistribution remain **unknown**; no licence was accepted.

1. Reopen the linked document and directory pages; reproduce version/date/credits, platform, requirements and carrier metadata without fetching any installer, image or audio. The owned evidence contains the HTML/JSON copies and local SHA-256 manifest.
2. Obtain the actual demo-specific terms from an original document or rights holder, and resolve permission for the intended recovery/distribution. Do not substitute current retail or Remake terms.
3. Before any separately authorized payload work, reconcile the flattened 103-child catalog with the installer configuration's original paths, obtain member hashes, and classify every retained opaque file. `sounds.dat` is an explicit unresolved boundary. Do not infer that excluding three MIDI names makes the rest music-free.
4. Once permission and classification are established, recover only individually selected original nonmusic members from an authorized local library or member service, preserving the documented destination paths. Exclude the three named MIDI members and every other music-bearing member. Do not download the whole disc, `_SETUP.1`, or a self-extracting package first and remove music afterward; those containers already contain music. Avoid converted assets and bulk buttons. No executable recovery command or complete allowlist can responsibly be supplied before these blockers are resolved.
5. Installation and runtime work require a separate task. No licence acceptance, browser/emulator startup, source/registry/index edit or playability validation is authorized by this recipe.

## Evidence and validation

Evidence: `scratch/runs/P4-knights-and-merchants-demo-source-20261227/`; starting HEAD `968d4651fca1bb31190d4539ff56307b4ce7f503`. Direct HTTPS document/catalog reads returned 200; some web-tool opens failed and were not treated as missing payloads. One executable metadata HTML page includes the service's default hex preview; no raw executable request, reconstruction, disassembly or execution occurred. Only documentary checks and own-report patch validation apply; no code changed, no compiler/FULL/tests were run. No remote box: ID, state, expiry and stop receipt are all **null**. `result.json` is written last after publication and ownership release.
