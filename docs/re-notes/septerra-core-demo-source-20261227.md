# Septerra Core demo source scout — 2026-12-27

Authentic Windows demo candidate identified; **selective nonmusic runtime recovery remains blocked** by unidentified contents of `sound.db` and unverified demo-specific redistribution terms. No payload was acquired or run. This is source/documentation evidence only, with no playability, installation success or runtime acceptance claim. SimCity remains the first future eligible game startup.

## Scope and duplicate check

Read `CLAUDE.md`, `TODOS.md` PRIORITIES and `docs/agent-workflow.md`. Case-insensitive searches of `lib/`, `docs/`, `TODOS.md` and the candidate fetcher found no pre-existing Septerra entry or investigation. No registry, shared index, source, test or priority file was changed. Evidence: `scratch/runs/P4-septerra-core-demo-source-20261227/`. Base at start: `69fc5798c8ca8f01f23121cdab7552cfaec7cc07`.

## Identity and publisher provenance

- The [surviving TopWare English demo page](https://www.septerracore.com/com/download_gb.htm) offers an international English demo and separately directs US users to Monolith Productions. Its single-file international package is `scdemo_V09812GD.exe` (labelled 88 MB), a self-extracting RAR. Its alternative split distribution is `scdemo_v09812GD_rar.exe`, `.r00`, `.r01`, `.r02` (20 MB each), `.r03` (11 MB). These are different packaging identities; do not silently substitute them for the US ZIP. Only the HTML page was retrieved; FTP destinations were not contacted.
- The [TopWare introduction](https://www.septerracore.com/com/einleitung.htm) credits Valkyrie Studios as creator. The [original US demo readme](https://discmaster.textfiles.com/view/11926/ftp.lith.com.zip/ftp.lith.com/pub/septerra/SCDemoUS.zip/Septerra%20Core%20Demo/readme.txt), distributed under the archived publisher FTP path, names Monolith's ordering site, TopWare's game site and Valkyrie's developer site. It describes the first chapter with Maya, Grubb and Runner and additional later-game abilities. This identifies a playable promotional demo rather than retail media or a movie-only preview.
- The publisher FTP mirror exposes `ftp.lith.com/pub/septerra/SCDemoUS.zip`: [ZIP directory](https://discmaster.textfiles.com/browse/11926/ftp.lith.com.zip/ftp.lith.com/pub/septerra/SCDemoUS.zip). Its archive parent is [ftp.lith.com 2018](https://discmaster.textfiles.com/browse/11926), linked to [Internet Archive item ftp.lith.com](https://archive.org/details/ftp.lith.com). This is an archival provenance claim, not a live Monolith download service or publisher signature verification. `https://www.lith.com/` currently redirects to Warner Bros. Games.
- Independent period distribution context: [GameStar October 1999 coverdisc metadata](https://discmaster.textfiles.com/browse/23156) links [IA item czgamestar10cd](https://archive.org/details/czgamestar10cd). Exact path: `Gamestar_10_1999-10_cd1.bin/dema/SCDemoUS.zip/Septerra Core Demo/`. [Disc member listing](https://discmaster.textfiles.com/browse/23156/Gamestar_10_1999-10_cd1.bin/dema/SCDemoUS.zip/Septerra%20Core%20Demo) matches the publisher-mirror members. Disc dates are catalogue metadata, not a proved original release date.

The US ZIP is listed as 1999-08-23 at the FTP mirror and 1999-08-26 on the disc; internal files are dated 1999-07-28. This places the candidate in the 1995–2002 corpus without relying on a modern reissue. **Exact US executable version is UNKNOWN.** Softpedia's `0.9812D` label is not primary version evidence. The international filename contains `09812GD`; the US asset manifest's Terrabuilder version `0.9769` is a tool/data-format label, not a verified game version.

## Windows platform and requirements

[DiscMaster's executable identification page](https://discmaster.textfiles.com/view/11926/ftp.lith.com.zip/ftp.lith.com/pub/septerra/SCDemoUS.zip/Septerra%20Core%20Demo/SCDEMO.EXE?details) reports `PE32 executable (GUI) Intel 80386, for MS Windows, 4 sections`. This is third-party file identification, not local binary inspection. The original game's [publisher-distributed manual, PDF page 9 / printed page 7](https://cdn.akamai.steamstatic.com/steam/apps/253940/manuals/SC_Manual_EN.pdf#page=9) specifies Windows 95/98, Pentium 200, 32 MB RAM, 4x CD-ROM, mouse/keyboard and a DirectX-compatible sound card. Recommended: Pentium 233+, 32 MB+, 8x CD-ROM and 150 MB disk. Its 5 MB minimum disk figure is for the CD-based retail product, not this extracted demo. This is a Windows-era candidate, not DOS, Win16 or a later native Linux/Mac build.

The demo's own readme specifies approximately **105 MB free disk** and ZIP extraction followed by `scdemo.exe`; it does not supply a full OS/CPU/RAM table or a DirectX version. QuickTime 4 is required only for its movies; without QuickTime the demo skips movies. No installer, CD mount, retail purchase or QuickTime installation is documented as necessary for that ZIP route. The demo-specific OS minimum remains unconfirmed by its own readme; the [MBnet catalogue transcription](https://apajalista.net/id?id=38727) additionally lists Windows 95, P200, 32 MB and DirectX, but is corroboration rather than original demo requirements documentation. Do not adopt Softpedia's modern XP-only requirement as the original target.

## Exact exposed members

All paths below are under `Septerra Core Demo/`. Sizes are **catalogue-reported uncompressed bytes**, not locally measured payloads; [Apajalista's member table](https://apajalista.net/id?id=38727) supplies exact sizes, while the two archival directory listings above corroborate names.

| Member | Bytes | Recovery boundary |
|---|---:|---|
| `readme.txt` | 16,062 | Original demo documentation, exposed as text |
| `readme.rtf` | 22,616 | Alternative documentation |
| `SCDEMO.EXE` | 639,034 | Original executable; not fetched |
| `septerra.mft` | 205 | Exposed text asset manifest |
| `septerra.idx` | 27,488 | Asset index; not fetched |
| `septerra.db` | 270,495 | Contents not inspected |
| `text.db` | 106,352 | Contents not inspected |
| `anim.db` | 24,622,336 | Contents not inspected |
| `level.db` | 23,550,490 | Contents not inspected |
| `sound.db` | 23,929,935 | Music/voice/effects separation UNKNOWN |
| `m2.db` | 23,088,245 | Identified as QuickTime movie; exclude |
| `m3.db` | 5,769,822 | Identified as QuickTime movie; exclude |

[Original `septerra.mft`](https://discmaster.textfiles.com/view/11926/ftp.lith.com.zip/ftp.lith.com/pub/septerra/SCDemoUS.zip/Septerra%20Core%20Demo/septerra.mft) marks the index and five database files LOCAL and `m2.db`/`m3.db` OPTION. This supports omitting the two movies as a candidate route. It does **not** prove which LOCAL files contain music or whether omitting `sound.db` works. Muting later would not establish nonmusic acquisition.

## Distribution, licence and concrete recovery recipe

The primary TopWare page demonstrates an intentionally offered demo, and the original readme describes its use. Neither readme (text or rendered RTF) contains a separate licence section or redistribution grant. The retail manual contains a proprietary TopWare EULA; its applicability to this separately distributed US demo is UNKNOWN. Do not infer freeware, public domain, a public hosting right, an unrestricted right to modify the package, or licence acceptance from archival availability. No terms were accepted here. No retail/reissue substitute is proposed.

For a future separately authorized recovery, use these finite steps:

1. Reopen the linked publisher page, FTP-mirror ZIP directory, original readme and manifest. They are small metadata/document requests. Verify the US identity and publisher chain before choosing a payload. Do not follow any emulator/open-in links.
2. Resolve the specific demo terms and document which members are free of music. Until that is established, stop at documentation; **there is no verified nonmusic runnable allowlist in this report**. In particular, do not download the full ZIP or `sound.db` as a shortcut. Unknown database names are not proof of safe contents.
3. If those blockers are resolved, select individual verified nonmusic members using each member page's original-file link. The shortest exposed route is the already extracted `Septerra Core Demo/` directory on DiscMaster, not a full 678.6 MiB disc image or 1.4 GiB FTP archive. The alternate disc path is exact above. Preserve relative names and original bytes; record per-member size and SHA-256 upon authorized acquisition. No member checksums are currently verified locally.
4. The official US install directions are ZIP extraction and `SCDEMO.EXE` from the extracted directory. The candidate reduced route omits optional `m2.db`, `m3.db` and QuickTime, but it has not been installed or tested here. Do not apply retail patches or substitute international executables. Any future emulator API or input investigation would be compatibility engineering for this original Windows guest.

For source matching only, Apajalista reports ZIP size **91,893,437 bytes**, SHA-256 `82e4db296e92f6b377e0af9027e08b1406c7d9bd73090094189799e822f7b63e`, BLAKE3 `7b742c43ca445273db78f067b07a1e911270eeb6e0ecbccb2d4031bc3ddc16ee`. Its [BLAKE3 search](https://discmaster.textfiles.com/search?b3sum=7b742c43ca445273db78f067b07a1e911270eeb6e0ecbccb2d4031bc3ddc16ee) resolves to both the FTP and GameStar copies. These are externally reported identifiers, not a download/hash verification by this worker. Apajalista warns that matching replacements need not be original MBnet files.

## Evidence and validation

Retained only small HTML/text documentation and metadata, source receipts, report patch and Git publication evidence in the ignored run. The two identification-page receipts are truncated before their incidental hex previews; no executable or archive file was downloaded. Some web-tool opens returned inaccessible despite direct HTML GET returning HTTP 200; both observations are recorded. No screenshots, music, recordings, movies, game archives, executable downloads, game/browser/emulator startup, leases, remote boxes, compiler or tests were needed. Documentation checks validate links/member facts and the recovery boundary, not runtime behavior. Box ID/state/expiry/stop receipt: **null/null/null/null**.
