# Hyperball original source authentication, bounded8928 — 2026-12-19

**AUTHENTICATION BLOCKED before installation or execution.** The supplied
period BBS lead yielded one complete archive, but original publisher, version,
author README, licence and installer-payload closure remain unverified. No
compatibility defect, gameplay, score consequence or normal Quit was observed.

Evidence: `scratch/runs/hyperball-original-8928-20261219/`.

## Source and verified outer package

After strict pull, inspected main was
`31ae8111f0affd6adfab14f2069f23ea5cdb5772`. Case-insensitive searches of
`lib/apps.js`, `TODOS.md`, `docs/re-notes/README.md`, the candidate manifest,
and note filenames found no Hyperball/hypersw entry before this note.
Foreign WIP, active MIDI8904/LaserAge8920 files and recovery assets were preserved.

The [BBS catalog](https://bbsfiles.retropc.se/filegate/gamesnet/stuff/index5.html)
lists `hypersw.zip`, dated 24-Feb-1999, at 2733 KB, describing a Win95/98/NT
DirectX Arkanoid-style game. That is mirror catalog corroboration, **not publisher
authentication**. Its explicit archive link is
`http://bbsfiles.retropc.se/filegate/gamesnet/stuff/hypersw.zip`.
The final response was HTTP 200. One archive body was retrieved with a streaming
8 MiB cap and 60-second request bound; no retry or range acquisition occurred.

Actual archive: **2,799,539 bytes**, SHA-256
`e9d5d88b7fe5968204908192c259dbafff25edbb51e6d201a40e9c11da96d6cc`.

| Original member | Bytes | CRC-32 | SHA-256 |
|---|---:|---|---|
| FILE_ID.DIZ | 498 | 6948aedc | c0755bfca040c6be5b9c64be32356594378587ffcd73096fa6a7d33f493f701f |
| hypersw.exe | 2,819,250 | 56cfa9eb | 585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555 |

Both members carry 15-Feb-1999 ZIP timestamps. `unzip -t` passed both CRCs.
The retained Node24 verifier independently checked CRC, size and member SHA,
central/local directory agreement, contiguous member coverage and exact ZIP EOF.
Thus **outer ZIP closure PASS**; **nested installer-payload closure UNKNOWN**.
`FILE_ID.DIZ` repeats the game description and OS targets but supplies no
publisher, version or licence.

## Precise blocker and requested original media

`file` identifies `hypersw.exe` as an MS-DOS/NE Windows 3.10 executable.
Ordinary 7-Zip container listing and an explicit ZIP listing both failed to
open it. These are package-format observations; they do not prove an emulator
API failure or that the installer cannot run. No guest code/data inspection,
disassembly, memory dump, patch, installer execution or extracted-game launch
occurred. No original author documents were recovered, and no licence permission
was inferred from the BBS description.

Continuing requires **the exact original Hyperball Win95/98 shareware laptop
media**: the original `hypersw.zip`/`hypersw.exe`, any companion author README
and licence, and period publisher/version provenance. If the documents are
visible only through the installer, provide a real Windows VM capture of its
ordinary licence/README and default installation route, plus the resulting
original file manifest. Match these hashes, or explain the original variant.
No newer same-name release, repack, port, unlocked edition or alternate-source
search was substituted. No Wine reference behavior was used.

## Closeout

Zero original admissions, emulator/browser processes, lock acquisitions,
external boxes or compatibility edits. Build/module/map/facts verification is
**UNRUN**, because authentication stopped before runtime; no existing module
was relabeled as tested. No local registration, public assets or deployment.
No gameplay snapshot or eligible measured window exists.

The existing perf-suite validator passed the task's preparation record:
**UNREADY**, one preparation, zero measurement recipes. No CPU/FPS claim.
Package integrity checks used Node **24.22.1**. Evidence includes the bounded
acquisition helper and HTTP receipts, original ZIP, exact members, complete
outer manifest, format/listing failures and validation receipt. Git stores
this note only; evidence and original media remain ignored in the run folder.
