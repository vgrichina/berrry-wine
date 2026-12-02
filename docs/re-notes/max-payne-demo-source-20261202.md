# Max Payne original demo source — PREPARATION only

2026-12-02; task `T-b8d60e2f-3084-4385-99af-9815be03d658`;
run `20261202-max-payne-demo-source`. Source metadata for Windows 98 emulator
compatibility engineering. No package acquired, installed, registered or run;
no gameplay, compatibility or performance result. The parent Tier C task
remains incomplete.

## Existing corpus check

Read `CLAUDE.md`, Dashboard requests, workflow/evidence guidance, the game-note
index and recent messageboard before taking ownership. Searches of Markdown
game notes, `sources.md`, `test/binaries/SOURCES.md`, `lib/apps.js`, and
`test/candidate-corpus/manifest.json` found no Max Payne equivalent. Recursive
filenames in `test/binaries/` contained no `max.?payne` or `paynedemo` match.
No identifiable matching local fixture was found; differently named archives
and historical/laptop copies are not excluded. Recheck before acquisition.

## Selected original release and provenance

The [official 3D Realms demo mirror page, captured February 5, 2002](https://web.archive.org/web/20020205111458id_/http://www.3drealms.com:80/max/downloads.html)
identifies the **Max Payne full demo v1.05** separately from the demo update
patch and retail update patch. It directs users to FilePlanet entry **64316**,
Blue's News and other period mirrors. This is the selected original Windows
demo of the Remedy/3D Realms game, rather than a modern port or retail package.
The [current recovery host's catalog](https://www.classicdosgames.com/game/Max_Payne.html)
credits Remedy and 3D Realms, and Gathering of Developers/Take-Two as publisher.
The official page's public demo mirror list establishes intentional demo
distribution; the actual package license has not been inspected and no public
redistribution permission is inferred.

| Field | Evidence and limits |
| --- | --- |
| Original distribution page | `http://www.3drealms.com/max/downloads.html`, preserved by the exact capture above. Its full-demo links are distinct from `maxpaynedemo1-05patch.exe` and `maxpayne1-05patch.exe`. |
| Original package URL | `ftp://ftp.bluesnews.com/maxpayne/demo/MaxPayneDemo1-05.exe`, linked by the [period Blue's News mirror page captured February 1, 2002](https://web.archive.org/web/20020201191720id_/http://www.bluesnews.com:80/files/maxpayne/demo/maxpaynedemo1-05.shtml), itself listed by 3D Realms. This is an official-listed mirror's original URL; a publisher-hosted full-package URL was not established. FTP availability was not tested. |
| Historical exact size | **137,198,704 bytes**, published on that archived Blue's News page. |
| Concrete recovery candidate | [RGB Classic Games package URL](https://www.classicdosgames.com/files/games/remedy/MaxPayneDemo1-05.exe), linked by its game catalog. HEAD returned **HTTP 200**, `Content-Length: 137198704`, `Content-Type: application/x-msdownload` on December 2, 2026. No GET of the package. |
| Mirror timestamp | HEAD `Last-Modified: Sat, 22 May 2010 17:42:46 GMT`; storage metadata, not original release/build time. The ETag is not adopted as a checksum. |
| Published checksum | RGB's [file database](https://www.classicdosgames.com/files.html) lists **MD5 `0a8cc6e413c6d60196b449fc327ed155`** for `MaxPayneDemo1-05.exe` and the same exact size. Host-published metadata, not a publisher signature, not computed here and not proof of equivalence to the original FTP bytes. The row was read through web-indexed page content; the large file database was not retained in full. |
| Release date | RGB catalog date **January 25, 2002**; [a contemporary announcement](https://www.shacknews.com/article/18271/max-payne-updated-demo) also announces an updated 1.05 demo that day. This is release/catalog metadata, not an inspected PE build timestamp. |
| SHA-256 / installed identity | **Unknown.** No published SHA-256 found in inspected metadata; no payload hashes computed. Installed EXE name, version resource, hashes, dependency manifest and setup format remain unverified. |

The catalog also lists the older full demo `MaxPayneDemo.exe` as v1.02,
137,163,202 bytes, dated September 5, 2001. It is not the selected v1.05
package. Neither the 4,763,786-byte demo patch nor the retail patch is a
standalone full demo. Exclude retail media, repacks, modern fixes/remasters,
RTX/other mods, mobile ports and Max Payne 2. Package filename and MIME type
alone do not establish executable contents or installer format.

## Future acquire / verify / install / triage recipe

1. Recheck source notes, the local fixture tree and laptop sync first. Check
   actual disk above the owner's 1,500,000,000-byte floor, reserving the
   137,198,704-byte package plus unknown expanded/setup workspace and logs.
   This metadata scout's admission does not establish acquisition headroom.
2. In an authorized acquisition task, preserve the official and period mirror
   links above, then retrieve the exact RGB candidate with finite timeout and
   byte cap. Record final URL, redirects, response headers, actual byte count,
   computed SHA-256 and MD5. Compare actual size with 137,198,704 and MD5 with
   RGB's published value. Stop identity acceptance on mismatch; keep published
   and computed hashes in separate fields. A matching MD5 is a consistency
   check, not a publisher signature. Prefer recoverable original bytes if their
   provenance can be established; do not silently substitute another release.
3. Before execution, inspect package magic, list its contents with an applicable
   archive tool, validate archive integrity if supported, and inspect bundled
   license/readme/version information. Confirm full demo v1.05 rather than
   patch/retail/modified content. Record container and extracted member sizes
   and SHA-256 separately. No installer switches or extractor are prescribed
   here because the format has not been inspected.
4. If extraction yields a complete original game tree, preserve its relative
   layout; otherwise identify the actual installer technology and follow the
   repository's supported setup path or request an owner-supplied real Windows
   VM install. Determine the real installed launcher/engine, working directory,
   DLL/data dependencies, PE architecture/imports and version resources.
   Produce an installed member manifest with sizes/SHA-256 and recovery steps.
   The wrapper's checksum must never be used as an installed EXE checksum.
5. Only after identity and installation are verified, record accurate sources
   and register the fixture in separately authorized implementation work. Read
   CLI/build guidance, use the build lock and weighted emulator slots, and run
   one bounded first triage on current main. Preserve the exact build, ordinary
   input route and first API/CPU/rendering blocker, with unknown outcomes kept
   explicit. Any game binary inspection would serve only to learn what this
   Windows 98 emulator must implement. Use an owner-provided real Windows VM
   if reference behavior is necessary; never Wine as ground truth.

## Evidence and limits

Small metadata receipts, local checks, the owned documentation patch and
validation/publication records live in
`scratch/runs/20261202-max-payne-demo-source/`, total capped at **75,000 bytes**;
`result.json` is written last. Initial free disk: **1,520,836,608 bytes**.
The legacy live site could not be fetched; two initial archived HTML reads
exceeded their 18 KB limit. A subsequent bounded 28 KB read contains the
official page through its closing HTML; the period mirror receipt preserves
selected relevant lines from a bounded partial read. Wayback CDX digests are
capture metadata, not package hashes. No automatic-review rejection occurred.

Validation covers documentation, retained source metadata and HTTP HEAD only.
No build, game, disassembly, package body, module/media copy, worker or Boat
box was used. Box ID/state/expiry/create/delete times/stop receipt are all null.
No candidate ID is invented: this is an unregistered source scout, not a
dashboard capture or completed corpus addition.
