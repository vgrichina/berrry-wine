# Seven Kingdoms: original Windows demo source scout (2026-12-27)

Outcome: **authentic publisher demo identified; complete selective nonmusic recovery and redistribution remain blocked.** Metadata/document inspection only. No package, executable, music, recording or media was downloaded; no installation, licence acceptance or runtime occurred. No playability claim.

## Scope and admission

Read `CLAUDE.md`, `docs/agent-workflow.md` and the current first 59 lines of `TODOS.md`. No Seven Kingdoms / 7king / 7k demo / 7kaa entry appeared in `lib/apps.js` or Markdown notes under `docs/`. Recent board records showed P0 published/remaining work held, P1/P3 runtime disk-blocked, missing MDK2 inputs and protected/laptop scopes unchanged. Industry Giant had released its slot; this was the fourth metadata-only assignment. The initial local sample had 6,134,427,648 B free on `/home`, 3,962 MiB available RAM; watchdog PID 94040 and finite guardian PID 2813654 were live. No guard was changed. The 6 GB floor passes; the larger recorded game-startup admission does not. SimCity stays first future eligible game startup. No workers or boxes were created.

## Candidate and primary evidence

Use the **original Seven Kingdoms demo**, by Trevor Chan / Enlight Software, distributed by Interactive Magic. An [original demo readme dated 16 October 1997](https://archive.thedatadungeon.com/seven_kingdoms_1997/builds/1997-10-16_microsoft_windows_demo/readme.txt) explicitly names those parties, Windows 95 and DirectX 5.0. Its [adjacent directory listing](https://archive.thedatadungeon.com/seven_kingdoms_1997/builds/1997-10-16_microsoft_windows_demo/) exposes `7kdemo.exe` (rounded 16M). The [archive-supplied checksum](https://archive.thedatadungeon.com/seven_kingdoms_1997/builds/1997-10-16_microsoft_windows_demo/7kdemo.exe.sha256) is `c81a142f75912fa021345a42ff34208706878df64135ba09d66a485706545c36`. This is a remote assertion, not a local payload verification or a checksum for the later candidate below.

Prefer the more fully exposed **later 1997 demo on the Liberation Day publisher disc** for future recovery research:

- [Disc metadata](https://discmaster.textfiles.com/browse/14025) links [Internet Archive item LiberationDay](https://archive.org/details/LiberationDay), labels it 1998 / Interactive, and exposes `Liberation Day.bin`. Its [original disc readme](https://discmaster.textfiles.com/view/14025/Liberation%20Day.bin/README.TXT) identifies Interactive Magic as copyright holder. This is publisher-disc provenance, not a claim that the current mirror is publisher-operated or authorized.
- [Exact demo location](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K): `Liberation Day.bin:/DEMOS/7K/7KDEMO.EXE`, catalogued as a PKZip archive, rounded 17.2 MiB, dated 19 January 1998 on the disc.
- [Nested original README.DOC](https://discmaster.textfiles.com/view/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/README.DOC) calls it Seven Kingdoms Demo, dated 26 November 1997, with the same author/distributor, Windows 95 and DirectX 5.0. It specifies 800×600×256 colors and discusses installer/desktop resolution issues. CPU, RAM, free disk, exact demo version number and full EULA are **unknown** from these documents. The documented installer action is to run `7KDEMO` in Windows; installed paths and registry changes were not verified.

The [nested member listing](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE) dates `7K.EXE` to 11 December 1997. Keep this distinct from the October package: a readme date, member timestamp and enclosing disc timestamp are different facts, not interchangeable build identifiers. Exact outer byte length, hash and executable PE/platform metadata for this later package remain unknown locally.

## Exposed packaging and music boundary

The later package lists these root members: `README.DOC`, `SETUP.ISS`, `_INST32I.EX_`, `_SETUP.LIB`, `_ISDEL.EXE`, `_SETUP.DLL`, `7K.EXE`, `SETUP.EXE`, `UNINST.EXE`, `SETUP.INS`, `SETUP.PKG`. The eight directories are `IMAGE` (34 members), `INSTALL` (1), `MUSIC` (1), `RESOURCE` (72), `SCENARIO` (6), `SOUND` (5), `SPRITE` (52), `TUTORIAL` (1). The root listing's 19 children include directories; it is not the recursive file count.

| Metadata page | Exposed contents / implication |
| --- | --- |
| [MUSIC](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/MUSIC) | `DEMO.WAV`, rounded 5.2 MiB, catalogued 4m7s. Exclude; do not retrieve or preview. |
| [SOUND](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/SOUND) | `FIRE.WAV`, `QUAKE.WAV`, `RAIN.WAV`, `THUNDER.WAV`, `WIND.WAV`. Names/durations suggest effects; contents were not auditioned or verified. |
| [INSTALL](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/INSTALL) | `MSVCRT40.DLL`. Installer payload availability does not establish a redistribution grant. |
| [RESOURCE](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/RESOURCE) | Includes `A_WAVE1.RES`, `A_WAVE2.RES`, `STD.SET` and many other opaque resources. A suffix/name is insufficient to certify absence of embedded music. |
| [SCENARIO](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/SCENARIO) / [TUTORIAL](https://discmaster.textfiles.com/browse/14025/Liberation%20Day.bin/DEMOS/7K/7KDEMO.EXE/TUTORIAL) | `DEMO.SCT/.SCN/.SCP`, `DEMO2.SCT/.SCN/.SCP`; `STANDARD.TUT`. |

## Recovery recipe and stop conditions

1. Reopen the linked disc metadata, exact demo folder, nested listing and original readme. These are HTML/document pages; no disc image or installer is needed to reproduce this investigation. Retrieve only the readme document if a local documentary copy is needed.
2. Pin `LiberationDay` → `Liberation Day.bin` → `DEMOS/7K/7KDEMO.EXE` → `README.DOC` and the 11 December `7K.EXE` member date. Do not silently substitute the October checksum/package, Ancient Adversaries demo, Seven Kingdoms II or a full retail edition.
3. Before any future payload acquisition, resolve permission for the intended use and obtain a complete member manifest plus a reliable classification of opaque containers. The original readme restricts commercial distribution/reproduction in Europe without prior written Interactive Magic authorization. It does not establish unrestricted worldwide redistribution, modified-subset distribution or the terms of a hosted emulator corpus. No legal grant is inferred from mirror availability.
4. If separately authorized and classified later, use individual **original member** recovery from the nested catalog or an authorized local disc library, preserving relative paths. Exclude `MUSIC/DEMO.WAV` and any other identified music-bearing member. Do not obtain the whole installer/disc and delete music afterward: that acquires music first. Do not use converted assets or bulk-download buttons. No complete safe allowlist, minimum byte total or proven install-without-music procedure is presently established; stop here until those gaps are resolved.
5. Only after that separate authorization/verification could the original installer procedure be assessed. Direct launch of an extracted `7K.EXE`, optionality of the music file, installer completeness and emulator API requirements remain unknown. No runtime work is authorized by this report.

The [current 7kfans project](https://7kfans.com/) describes community maintenance and offers Ancient Adversaries 2.15.7. That later distribution is a separate artifact; its availability or licence does not establish terms or identity for these 1997 demo bytes. Retail Liberation Day is only the carrier used to identify the demo; none of its retail game data is proposed for acquisition.

## Evidence and validation

Small ignored HTML/text evidence, source URLs, local SHA-256 manifest, checks, exact Git baseline and owned report patch: `scratch/runs/P4-seven-kingdoms-demo-source-20261227/`. Web search/open was used; DiscMaster web-tool opens failed, while direct HTTPS document-page reads returned HTTP 200. No payload endpoint was requested. Report/member/JSON checks only; no code changed, so no compiler/FULL or runtime tests. Box ID/state/expiry/stop receipt: **null**. Result is written last after publication.
