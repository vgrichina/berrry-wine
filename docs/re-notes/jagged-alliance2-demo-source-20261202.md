# Jagged Alliance 2 original Windows demo recovery — 2026-12-02

Status: **source-only PREPARATION; never acquired or triaged in this task**.
Parent request: `T-b8d60e2f-3084-4385-99af-9815be03d658` (Tier C).
This establishes an authentic demo distribution record and one pinned retained
package candidate. It does not establish that the retained bytes equal the
developer's original bytes, or satisfy the parent request's acquisition,
registration and first-triage conditions. No gameplay or performance qualification.

Read `CLAUDE.md`, `TODOS.md` Dashboard requests, `docs/agent-workflow.md`,
`ops/README.md` evidence guidance, `sources.md` local-only demo conventions,
and the board. The task is compatibility engineering for the Windows 98 emulator.
No game disassembly, input tracing or binary modification was performed.
Only this note is owned in Git. Leave `sources.md`, `lib/apps.js` and
`test/candidate-corpus/manifest.json` untouched until original acquisition and
triage. Current Tier A disk blockage is context, not a new refusal/runtime test.

## Distribution authority and legal scope

The [Sir-Tech official download page](https://www.jaggedalliance2.com/download/index2.html#demo-english)
lists an English Windows demo, version **1.0.0.6**, approximately 60 MB, as
`ja2demo.zip`. Its own FTP link is commented out and marked offline; it names
external mirrors. The [retained Wayback page](https://web.archive.org/web/20030602111203/http://www.jaggedalliance2.com/download/index2.html#demo-english)
corroborates that listing. The requested archive timestamp is a navigation URL;
this task did not pin the final nearest-capture timestamp after redirection.
Evidence preserves the demo sections from both responses, not a site archive.

Historical developer URL: `ftp://ftp.sir-tech.com/pub/JA2/demos/ja2demo.zip`.
One explicitly developer-listed mirror:
`ftp://ftp.avault.com/win95/ja2demo.zip`. Neither FTP payload was requested.
The page separately lists a German demo v1.0.0.5 (`ja2_ger.exe`), ten English
segments, and demo updates. These are separate distributions, not interchangeable
identities. Its updater prose covers versions 1.0.0.0–1.0.0.5 while its link is
labeled v1.0.0.6; preserve that inconsistency rather than infer an installed version.

This is a proprietary promotional **demo**, not a retail game or an established
shareware license. The developer's public demo listing establishes its intended
public evaluation distribution; no bundled EULA/README or redistribution grant
was inspected. Keep any future original and installed files local and ignored.
Hosting by an archive does not grant public redistribution. No retail/Gold,
Unfinished Business, Wildfire, v1.13, modern source port, trial downloader,
repack, crack or replacement asset qualifies for this recipe.

## Retained package identity

Use the [Internet Archive item](https://archive.org/details/JaggedAlliance2_1020),
with [machine-readable file metadata](https://archive.org/metadata/JaggedAlliance2_1020).
This is retained-file metadata, not a publisher-signed checksum manifest.

| Field | Recorded value and confidence |
| --- | --- |
| Item | `JaggedAlliance2_1020`, title *Jagged Alliance 2 Demo* |
| Attributions | Sirtech; publisher TopWare Interactive; item year 1999; added 2012-09-04 |
| Exact member | `ja2demo.zip`, Archive `source: original`, format ZIP, filecount 15 |
| Future fetch URL | `https://archive.org/download/JaggedAlliance2_1020/ja2demo.zip` |
| Exact published size | **62,733,966 bytes** |
| Published SHA-1 | `819475ff74b25e61af8fccc576c5aee050833bc3` |
| Published MD5 | `609984299a3b91419f43c2fc403ab57f` |
| Published CRC32 | `502dc807` |
| Published SHA-256 | **Not present** in the consulted file record |
| Computed package hashes | **None**; package not fetched |
| Version | Developer listing says English 1.0.0.6; retained package's actual installed language/version **unverified** |

`source: original` is Archive's file classification, not proof of an untouched
Sir-Tech release. The common filename and plausible size identify a recovery
candidate; the SHA-1 fixes which retained file to request. SHA-1 is not SHA-256,
and computing SHA-256 later will pin the fetched bytes without retroactively
making it a publisher-published hash. Item year 1999 is not a verified build date.

The [Archive server's ZIP directory](https://archive.org/download/JaggedAlliance2_1020/ja2demo.zip/)
was read as text metadata, without retrieving the ZIP or any member. It lists
15 root entries, including `SETUP.EXE` (60,416 bytes), `_INST32I.EX_`,
`_SETUP.DLL`, `_ISDEL.EXE`, `setup.ins`, `layout.bin`, `_sys1.cab`,
`_user1.cab` and `data1.cab` (61,999,121 bytes). This is consistent with a
legacy **InstallShield cabinet installer inside ZIP**; exact installer engine
version awaits byte inspection. The data cabinet is dated 1998-08-21 in this
directory. These are member metadata, not extracted or hashed local files.
`SETUP.EXE` is the installer, not evidence of the installed game's EXE.

Expected installed launch name: **`ja2.exe`**, a provisional lead from the
[JACenter demo instructions](https://jagged-alliance.pl/download39/).
Those describe an already-unpacked English demo, not this pinned installer.
Consequently the exact installed relative path, EXE size, version resource,
SHA-256 and complete asset closure remain **unknown**. Do not register this
lead as an acquired executable. The developer page mentions `JA2 Demo` as a
directory in a patch instruction; that does not prove an absolute install path.

## Other checked records and limitations

- [Official site root](https://www.jaggedalliance2.com/) is a frameset; the web
  text reader showed an empty body, but bounded HTTP text retrieval exposed
  its menu and download frames. The precise download page above was recovered.
  `https://www.sir-tech.com/` and `https://www.talonsoft.com/` were inaccessible
  through the web reader. Guessed `/downloads.htm` and `/downloads.html` on
  the official JA2 host were also inaccessible; they are not recovery URLs.
- [JA2 Basis German demo record](https://www.jaggedalliance.de/ja2/download/demo.shtml)
  names a German v1.0.0.4 ZIP and displays failed download counters. It cannot
  establish the English package version or replace the developer record.
- [OldGames download record](https://www.oldgames.sk/en/game/jagged-alliance-2/download/2440)
  explicitly describes an installed English 1.0.0.5 demo in an OldGames
  compilation. Excluded as a repack; its version is not applied to Archive's ZIP.
- [Stracciatella developers' history](https://ja2-stracciatella.github.io/history/)
  documents the separate English/German demo lineage and links elsewhere.
  This modern port's history is context, not original-byte authority.
- [Apajalista record](https://apajalista.net/id?id=36718) describes
  `JA2DEMO.ARJ`, part 1/13, dated 1998-08-28, but has no downloadable-file size
  or checksum and warns that retained files may differ. No substitute pin.
- [PCGamingWiki](https://www.pcgamingwiki.com/wiki/Jagged_Alliance_2) and its
  [external-link API](https://www.pcgamingwiki.com/w/api.php?action=parse&page=Jagged_Alliance_2&prop=externallinks&format=json)
  supplied the Archive item locator, not acquisition or compatibility evidence.

## Future original fetch and triage recipe

These are remaining steps, **not commands executed by this task**.

1. Recheck actual free disk and reserve room for the 62,733,966-byte ZIP,
   cabinet expansion, installation, logs and build workspace while maintaining
   the owner's 1.5 GB floor. Coordinate ownership and execution slots on the
   board. Do not fetch on the current near-floor allocation.
2. Read the Archive metadata again and compare the exact filename, size and
   SHA-1 above. Fetch only the exact HTTPS ZIP URL into a new ignored task
   directory with finite time/size limits and a partial filename. Record redirects,
   HTTP status and byte count. Require exact size and SHA-1 before accepting;
   an HTML/login/error response or mismatch is a failed fetch, not a new original.
   Compute SHA-256 locally using Node `crypto` or `sha256sum`; label it computed,
   keep the Archive SHA-1 provenance separately, then rename the verified file.
3. List and integrity-test the ZIP before extraction. Reject traversal/absolute
   paths or symlinks. Compare its 15-member directory with the retained listing.
   Preserve the full original installer set together. Do not treat Microsoft
   cabinet tooling as proven support for these InstallShield cabinets.
4. Inspect the original installer's metadata and available bundled text/license
   first. Use a known compatible extractor only after identifying the cabinet
   format, or run the unmodified installer in Wine Assembly in a separately
   authorized bounded scope. Never use host Wine as a reference. If a Windows
   reference is necessary, ask the owner for a real Windows VM run.
5. Establish actual installed language, demo version and launch EXE; inspect
   PE metadata/imports without disassembly. Confirm the original README/EULA
   and demo-only scope, and hash every required installed file. Retain the
   unmodified baseline; do not silently apply the separately listed demo patches.
   A version mismatch must be resolved from original evidence before registration.
6. Only then add source/manifest/app records with computed SHA-256, full original
   recovery recipe, correct guest working directory and complete file closure.
   Run focused first triage on current main under the maintained supervisor and
   execution-slot rules; record startup/menu/gameplay outcomes separately.
   A demo route reaching Demoville remains an expectation until observed.
   Any later performance claim needs its own qualified gameplay snapshot/WARP
   and quiet both-engine measurements. This note supplies none of those gates.

Evidence: `scratch/runs/20261202-jagged-alliance2-demo-source/` (ignored,
total ceiling 100,000 bytes), including consulted metadata/excerpts, owned-file
patch, validation/publication receipts and `result.json` written last. No demo,
member payload, screenshot, source archive, module, engine, game execution,
build, worker, deployment or Boat box was created. Box ID/state/expiry/create/
delete/stop receipt are all null. All runtime and timing values are null.
