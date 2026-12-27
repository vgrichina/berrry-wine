# Panzer General II: original Windows demo source scout (2026-12-27)

Outcome: **period Windows demo identified; licence and selective nonmusic recovery blocked**. This is a metadata-only source investigation for Wine Assembly's 1995–2002 Windows compatibility corpus. No game archive, executable, audio, video or image was acquired; no installer, game, browser or emulator ran. There is no runtime or playability claim.

## Identity and provenance

The strongest recovered primary documents are original demo instructions and magazine-disc catalog text, preserved as HTML by DiscMaster. These are period material hosted by an archive, not a current SSI download service.

- [Computer Gaming World August 1997 disc directory](https://discmaster.textfiles.com/browse/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo) exposes the expanded InstallShield distribution at `Computer Gaming World Number 157 (August 1997).ISO/demos/pg2demo/`.
- [Original DEMOHELP.TXT](https://discmaster.textfiles.com/view/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo/first.z/DEMOHELP.TXT), dated 1997-05-15, describes a half-turn preview: command German units, capture flagged cities, scroll, inspect, move and fire; the end-turn interface permits restarting the demo. This establishes playable-preview intent, not successful execution here.
- [Original PC Games.EXE September 1997 catalog entry](https://discmaster.textfiles.com/view/21661/PC%20Games%20EXE%20%28CD-ROM%20Sampler%20Disc%29%28September%201997%29.ISO/pg2demo/pg2demo.pcg), dated 1997-06-26, identifies Strategic Simulations, Inc., names Panzer General II as the sequel, and supplies Windows requirements. Its description of four campaigns concerns the advertised game; do not infer that the half-turn demo contains those campaigns.
- [Executable metadata page](https://discmaster.textfiles.com/view/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo/first.z/PGIIDEMO.EXE) identifies `PGIIDEMO.EXE` as PE32, Windows 4.00 GUI, Intel i386. The archive reports 579.5 KiB and date 1997-05-15. Only the HTML page was read, including its identification/header preview; no executable bytes were downloaded as a file, and no disassembly was performed.

This evidence supports a 1997 SSI Windows preview, potentially an early revision; exact version number and original release day remain unknown. Text is English; a formal language/version identifier is unknown. A period disc label is not independently authenticated optical-disc provenance, nor a publisher cryptographic attestation.

The candidate is not the first Panzer General DOS demo, a retail/GOG installation, an official retail patch, Open General, Panzer Marshal or a later community package. In particular, [Gilestiel's current community distribution page](https://gilestiel.eu/pg2/) describes separately assembled basic/campaign/full sets, a launcher and updated data; it is not evidence that these bytes are the original demo. Do not substitute any of those sets. Regional use of similar titles also makes the original executable, half-turn help and exact disc path better identifiers than title alone.

## Requirements documented for this disc entry

The original `pg2demo.pcg` lists Pentium 90, 16 MB RAM, Windows 95 with DirectX 3.0a, SVGA-compatible video, Sound Blaster-compatible sound and a 2× CD-ROM drive. These are this catalog entry's requirements, not measured emulator requirements. Required disk space, NT support, dependency import list, installed registry changes, CD necessity after installation, and whether the preview operates without music or its movie are unknown. Do not replace these requirements with later retail DirectX 5 requirements.

## Available packaging and members

All nine retained HTML pages returned HTTP 200 on 2026-12-27. Availability here means accessible listing/document pages and exposed original-member links; payload transfer, integrity and end-to-end installation were deliberately not tested.

[PC Games.EXE's `pg2demo.exe` listing](https://discmaster.textfiles.com/browse/21661/PC%20Games%20EXE%20%28CD-ROM%20Sampler%20Disc%29%28September%201997%29.ISO/pg2demo/pg2demo.exe) exposes the same *names/count* as the expanded CGW installer. Byte equality is unverified. CGW's outer directory has `_inst32i.ex_`, `_setup.lib`, `first.z`, `disk1.id`, `setup.ini`, `_isdel.exe`, `_setup.dll`, `setup.exe`, `uninst.exe`, `setup.ins`, `setup.pkg`. The payload `first.z` is reported as InstallShield Z, 57 files, 38.3 MiB. Rounded sizes are archive display values; no locally verified payload SHA-256 exists.

The [57-member payload listing](https://discmaster.textfiles.com/browse/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo/first.z) exposes:

- `PGIIDEMO.EXE`, `MSS32.DLL`, `SMACKW32.DLL`, `PANZER2.ILK`, `PANZER2.PDB`.
- `DEMOHELP.TXT`, `DEMO.SCT`, `666.RPT`, `EQUIP97.TXT`, `GUI97.TXT`, `MISC.TXT`.
- `DEMO.SCN`, `DUNKIRK.MAP`, `EQUIP97.EQP`, `PANZER2.DAT` (4.9 MiB), `GERMAN2.PCM` (11.4 MiB), `1.BNK`, `666.BNK`.
- Thirty-eight `.MEL` names: `1`; `1001`–`1017`; `1023`, `1027`; `2001`–`2010`; `2015`, `2017`, `2020`, `2021`; `3001`–`3004`.
- `PGSIZZ.SMK`, identified as Smacker video, 1m38s, 18.7 MiB. Its content and soundtrack were not viewed or fetched.

The [original SETUP.PKG text](https://discmaster.textfiles.com/view/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo/setup.pkg) corroborates these names, but does not establish installed subdirectories or registry behavior. [`_setup.lib`'s listing](https://discmaster.textfiles.com/browse/40640/Computer%20Gaming%20World%20Number%20157%20%28August%201997%29.ISO/demos/pg2demo/_setup.lib) exposes `_isres.dll`, `CTL3D32.DLL`, `CTL3D32S.DLL`; their necessity to the installed game is unknown.

## Selective recovery recipe and precise stop conditions

1. Reopen the linked CGW directory, original help, catalog entry and payload listing. Match the exact disc path, 1997-05-15 executable date, half-turn instructions and 57 members. The retained `sources.json` provides literal URLs and local HTML evidence. These steps can be repeated without downloading any payload or accepting any licence.
2. Resolve demo-specific permission before acquisition/redistribution. None of the consulted original help, catalog text, setup package list or installer-member listings supplies a demo licence or an explicit right to redistribute extracted/modified subsets. A publicly exposed link or `Price: N/A` is not that permission. The software is not established as freeware/public domain. Current authorized publisher distribution, demo EULA text and permission for a partial redistribution remain **unknown**. Obtain the original applicable terms or rights-holder confirmation; no licence was accepted here.
3. Before any nonmusic payload request, classify `GERMAN2.PCM`, every `.MEL`/`.BNK`, `PANZER2.DAT` and embedded executable resources using authoritative documentation or an authorized local inventory. Extensions and DiscMaster's generic format guesses do not establish that these exclude music. Do not fetch these opaque members to complete this metadata-only task. No complete music-free allowlist is established.
4. If both prerequisites are later satisfied under a separate authorized task, the smallest *transfer mechanism exposed* is individual original-member retrieval below the CGW `first.z/` listing, rather than a whole ISO, `pg2demo.exe` or `first.z`. Each member's page exposes its original `/file/40640/.../first.z/<NAME>` link. Preserve exact member names and separately hash acquired files. This is a conditional source-location recipe, not an instruction to fetch them now. Total minimal bytes and the complete required selection remain unknown.
5. Exclude `PGSIZZ.SMK` from a nonmusic acquisition; no claim that its omission works is earned. Debug `.ILK`/`.PDB` look dispensable but their omission is untested. Original installation is represented by `setup.exe` plus its adjacent InstallShield files; no documented minimal direct-copy installation, directory mapping or dependency/registry recipe has been verified. Do not bypass installation or borrow retail/community files to fill gaps.

The concrete blockers are thus **missing demo distribution terms, unclassified possible music-bearing members, and unknown minimal installed layout/dependencies**. Metadata access is reproducible; a legitimate complete selective nonmusic install recipe cannot yet be certified. No runtime task is authorized by this report.

## Local evidence and scope

`scratch/runs/P4-panzer-general2-demo-source-20261227/` contains the small HTML-only evidence, URL ledger, admission record, checks, Git recovery patch/publication log and final `result.json`. No linked media resources were fetched automatically. The evidence includes a metadata page with an executable header preview, not a saved executable. Source search found no prior matching `lib/apps.js` or Markdown note before this report; no registry, shared index, TODO, source or test was edited.

Current PRIORITIES and recent board were checked before ownership: P0 reviewed work was published/held, higher runtime tasks remained behind unchanged startup/resource/raw-input/reference or protected-scope prerequisites. Scouting admitted above the 6,000,000,000-byte floor with 4,126 MiB available RAM; watchdog and guardian were live, and this fresh model occupied one of three observed slots under cap four. SimCity remains first future eligible game startup. No build, worker, emulator lease, remote box or performance work occurred; box ID/state/expiry/stop receipt are all null.
