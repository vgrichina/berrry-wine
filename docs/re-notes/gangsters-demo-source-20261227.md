# Gangsters: Organized Crime demo source scout — 2026-12-27

**Result: authentic Windows demo documentation located; selective nonmusic acquisition remains blocked.** Original demo documentation establishes a 1998 playable demo, version 1.0, for the Windows 95/98 era. Public metadata advertises a standalone installer and exposes a separate cover-disc installation tree. Neither payload was downloaded, compared or executed. The installer’s music contents, exact installed manifest and permission for partial redistribution remain unestablished. This is a source report, with no registration, playability, runtime or performance acceptance.

## Existing coverage and scope

Read `CLAUDE.md`, `docs/agent-workflow.md` and the current `TODOS.md` PRIORITIES before scouting. Searches of `lib/` and `docs/` for Gangsters and both Organized/Organised Crime found only the title in [the November corpus-gap audit](../win9x-compatibility-corpus-gaps-20261118.md), at lines 9 and 94. That entry reports no identified corpus/media match; it contains no demo recovery recipe. No matching registration or game-specific investigation note was found. This task adds only this report and ignored evidence. P1 SimCity remains the first future eligible game startup.

## Identity, platform and original documentation

Primary source: [original demo readme exposed from the Level January 1999 disc](<https://discmaster.textfiles.com/view/36617/Level_1999-01_cd.bin/Demos/Gangsters/data1.cab/Other_(English)/readme.txt>). It identifies a playable demo v1.0 dated November 28, 1998. Its legal section names Eidos Interactive Ltd.; the text identifies the game as Gangsters: Organized Crime. The [installer configuration](https://discmaster.textfiles.com/view/36617/Level_1999-01_cd.bin/Demos/Gangsters/SETUP.INI) names `GangstersDemo`. These are original documents presented by a preservation service, not a publisher-operated current download.

The readme specifies a Pentium 166, 32 MB RAM, 2 MB SVGA, DirectX 6.0 (not included), 4x CD-ROM and a Windows 95/98 and DirectX-compatible sound card. It recommends a Pentium 200 and 8x CD-ROM. A technical warning calls for 50 MB free on the swap-file drive plus saved-game space; that is not an installation-size measurement. Its CD-required warning is retained literally as a documentation caveat; actual demo disc dependence is unknown.

The documented target is Windows 95/98, not DOS, Windows 3.1 or a modern remake. The generic InstallShield [os.dat](https://discmaster.textfiles.com/view/36617/Level_1999-01_cd.bin/Demos/Gangsters/os.dat) lists several platforms and does not prove game support for those platforms. PE architecture/version resources were not inspected. No exact commercial release day is asserted. This is the first Gangsters game, not Gangsters 2: Vendetta.

## Publisher provenance and present availability

- The original installer includes an [Eidos home-page shortcut](<https://discmaster.textfiles.com/view/36617/Level_1999-01_cd.bin/Demos/Gangsters/_user1.cab/USERSETUP_LANGINDOSIND/Eidos%20Interactive%20Home%20Page.URL>) pointing to `http://www.eidosinteractive.com/`. Together with the original readme’s licensor, this supports Eidos provenance.
- The contemporary [PC Watch December 1998 demo index](https://pc.watch.impress.co.jp/docs/article/game/9812.htm), under December 24, links Eidos’s Gangsters demo page and reports 52 MB. This corroborates public demo distribution by late December; it does not authenticate today’s preserved executable byte-for-byte.
- The historical publisher URL `http://www.eidosinteractive.com/gangsters/demo.html` is not a recovered demo source today. A direct HTTPS metadata/document request returned HTTP 301 to `https://www.eidosmontreal.com/`; the redirect was not followed by that request. No archived publisher-page capture was verified.
- [Archive.org’s item page](https://archive.org/details/GangstersOrganizedCrime) and [metadata API](https://archive.org/metadata/GangstersOrganizedCrime), both accessible during this scout, label the item Gangsters: Organized Crime Demo, creator Hothouse Creations, publisher Eidos Interactive, year 1998. This attribution is preservation metadata, not a publisher upload or a verified licence grant. It advertises one Windows executable, `gangsters.exe`, 53,866,042 bytes, SHA-1 `ebc56d3b8865754ce1919ee9e69f94c102e59ffb`, MD5 `6dcd61b2d129b117ad5ab40f6a6a1027`. These are remote metadata values, not locally computed payload hashes. No SHA-256, successful payload transfer, internal member list or identity with the cover-disc edition is established.

The advertised standalone installer is smaller in acquisition scope than a complete compilation disc, but its contents were not inspected and it is **not an approved nonmusic download route**. Its recorded locator is `https://archive.org/download/GangstersOrganizedCrime/gangsters.exe`; do not fetch it under this task.

## Exposed archive/member names

[Level January 1999 directory metadata](https://discmaster.textfiles.com/browse/36617/Level_1999-01_cd.bin/Demos/Gangsters) exposes `Level_1999-01_cd.bin` → `Demos/Gangsters/`. This is a magazine cover disc, not a verified Eidos-branded publisher disc. Its original installer subtree contains:

```text
_INST32I.EX_   _ISDEL.EXE   _SETUP.DLL   SETUP.EXE
_sys1.cab     _user1.cab   data1.cab   setup.ins
DATA.TAG      lang.dat     os.dat      SETUP.INI   setup.lid
layout.bin    1.bmp        setup.bmp   small.bmp   pspbrwse.jbf
```

The [data1.cab listing](https://discmaster.textfiles.com/browse/36617/Level_1999-01_cd.bin/Demos/Gangsters/data1.cab) exposes three component roots:

| Component | Exposed members or subdirectories |
| --- | --- |
| `Other` | `Data/`, `Graphics/`, `Help/`, `Sound/`, `Tutorials/`, `Security.key` |
| `Other_(English)` | `Data/`, `Graphics/`, `Help/`, `NonVideo/`, `Samples/`, `Saved_Games/`, `Tutorials/`, `Video/`, `readme.txt`, `GangstersDemo.exe` |
| `Program_DLLs` | `DSETUP.DLL`, `SMACKW32.DLL` |

An independent [PowerPlay March 1999 listing](https://discmaster.textfiles.com/browse/21980/PowerPlay0399.bin/Demos/Gangsters.exe/Demos/Gangsters) exposes `PowerPlay0399.bin` → `Demos/Gangsters.exe` → `Demos/Gangsters/`, with similarly named installer components. It dates its cabinet to December 17, 1998 and labels it 55.3 MiB. Similar names and sizes do not prove equality with Level or Archive.org. No disc image or self-extracting wrapper is needed merely to revisit these listings.

## Distribution terms and the nonmusic blocker

The original readme grants private domestic use, limited backup/transfer rights, reserves other rights, restricts copying and alteration, and limits onward transfer to the entire product without retained copies. Installation or acceptance clicks are described as assent. No such action occurred. There is no verified freeware, open-source or general partial-redistribution grant. Public demo availability does not establish permission to publish a trimmed game on the emulator site. Application of law or separate permissions is outside this factual scout.

Music classification is also unresolved:

- [`Other/Sound/`](https://discmaster.textfiles.com/browse/36617/Level_1999-01_cd.bin/Demos/Gangsters/data1.cab/Other/Sound) lists `Test.wav`, several `.raw` files and opaque `Sound.dat` (3.9 MiB). Names suggest effects for some members but prove no complete music exclusion.
- [`Other_(English)/Samples/`](<https://discmaster.textfiles.com/browse/36617/Level_1999-01_cd.bin/Demos/Gangsters/data1.cab/Other_(English)/Samples>) includes a `Male/` directory with 83 files plus six WAV entries. They were not played or downloaded.
- [`Other_(English)/Video/`](<https://discmaster.textfiles.com/browse/36617/Level_1999-01_cd.bin/Demos/Gangsters/data1.cab/Other_(English)/Video>) exposes `City800.smk`; any embedded audio is unknown. Other opaque members have not received a complete inventory/classification.

Accordingly there is no verified complete, legitimate, music-free installed payload or demonstrated minimum installation route. Do not fetch a mixed cabinet/installer and assume deleting audio afterward satisfies selective nonmusic acquisition.

## Reproducible recovery procedure and stopping point

1. Reopen the linked readme, installer configuration, Archive.org metadata and the three cabinet component listings. Recover document-page evidence only; do not use directory-wide download links or embedded media players. Reconfirm current metadata, terms and availability rather than treating this report as a permanent availability guarantee.
2. Keep the two source families separate: the Archive.org standalone installer and the exposed Level cabinet. Matching them requires future authorised verification; the remote SHA-1 above cannot validate the cabinet’s installed files.
3. Before payload acquisition, resolve permission for the intended private compatibility work and any later distribution. Preserve original notices; do not accept/install automatically. If actual Windows reference behaviour is later required, request a real Windows VM run from the owner.
4. For a separately authorised selective route, enumerate exact member metadata under `Other` and `Other_(English)` first. Propose a per-file allowlist of verified program/data/document members. Exclude all `Sound/`, `Samples/`, `Video/`, audio/music formats and unclassified containers pending proof. Do not infer that every `.dat` is music-free. Do not download the full BIN, wrapper or CAB to accomplish this.
5. Only after classification and authority are resolved, individual original-member recovery could avoid unrelated disc contents. Record each exact source member, size and locally computed SHA-256; recover unchanged bytes and copyright notices. InstallShield component-to-installed-path mapping, English/common precedence, registry needs and required optional assets remain unknown, so no extraction command or runnable file manifest is claimed here.
6. **Current stopping point:** no payload request is authorised by this metadata task, and neither blanket redistribution rights nor a complete nonmusic allowlist was established. Close as a documented source/licence and selective-recovery blocker, not as an emulator failure. No runtime follow-up was started.

## Evidence and validation

Ignored evidence: `scratch/runs/P4-gangsters-demo-source-20261227/`. It retains timestamped HTTP status/URL/text responses for the original document views, component/member listings and Archive.org metadata, plus selected web-tool responses including access failures. No game archive, executable, music, recording, image asset or disc image was fetched. Document pages may contain unfetched thumbnail/media URLs.

Initial Git source was `69fc5798c8ca8f01f23121cdab7552cfaec7cc07`; the relevant `lib/apps.js` binary diff was empty. Owned report patch, document checks, exact publication receipts and final evidence hashes are retained in the run. Only documentation changed, so no compiler/FULL, game tests, emulator lease, browser, remote box or worker was needed. Box ID/state/expiry/stop receipt are all null. `result.json` is written last after publication and release.

## WineHQ source follow-up,30 December2026

[Bug11446 source screening](gangsters-winehq-screen-20261230.md) records a historical DirectDraw menu/intro lead on Wine0.9.51 and a1.5.5 retest, plus a2016 demo-source pointer. Current bug state, exact-demo rating and byte identity remain unknown; inconsistent archive-index dates do not establish a modern reproduction. No payload or runtime was acquired, and this source-only intake remains closed with its selective-media blockers unchanged.
