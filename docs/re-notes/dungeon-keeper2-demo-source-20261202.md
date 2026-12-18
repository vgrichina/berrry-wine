# Dungeon Keeper II demo source check, 2026-12-02

December 18 continuation: the owner explicitly authorized recovery and ordinary
private execution of this exact candidate. See the [full-hash, original-package
and emulator findings](dungeon-keeper2-demo-8120-20261218.md). The acquisition
prerequisites below describe the December 2 task; they do not block that later
authorized work. Mirror identity and publisher authentication remain distinct.

T-b8 / Dashboard `T-b8d60e2f-3084-4385-99af-9815be03d658`.
Evidence: `scratch/runs/20261202-dungeon-keeper2-demo-source/`.

One precisely identified **recovery candidate** is documented below. A legal
original recovery source is **not yet established**: the mirror is reachable,
but its authority to distribute and its exact relationship to the publisher's
original package remain unresolved. No payload was acquired or extracted.

## Local check first

Read `CLAUDE.md`, `docs/agent-workflow.md`, the Dashboard requests in `TODOS.md`,
the game-note index, `sources.md`, and the Dungeon Keeper I demo and December 2
fixture-recovery notes. A filename inventory including ignored local media and
focused searches of `lib/apps.js`, `test/candidate-corpus/manifest.json`, and
`sources.md` found no DKII fixture, registration, or source entry. The existing
`dungeon_keeper_demo` and `KDDATA.EXE` concern Dungeon Keeper I; MDK2 is unrelated.
This is a recovery gap, not an emulator regression. No registry was changed.

## Selected candidate: original-named multiplayer demo installer

Source metadata: [Internet Archive item](https://archive.org/details/DungeonKeeper2Demo),
[JSON metadata](https://archive.org/metadata/DungeonKeeper2Demo),
[exact file URL](https://archive.org/download/DungeonKeeper2Demo/DungeonKeeper2Demo.exe).

| Field | Advertised value / qualification |
| --- | --- |
| Item title | Dungeon Keeper 2 Demo |
| Creator / publisher | Bullfrog Productions / Electronic Arts, supplied by uploader |
| Date | 1999, supplied by uploader; upload/public date 2014-06-20 |
| Package filename | `DungeonKeeper2Demo.exe` |
| Size | **47,272,475 bytes**, metadata and current HEAD agree |
| MD5 | `1584032ce1c5423150d198ae99396d50` |
| SHA-1 | `a3a2af7d8419499780d835e661b864d477fd3ece` |
| CRC32 | `0cac5fee` |
| Numeric demo version / language | Unknown for this exact file |
| SHA-256 / installed EXE identity | Unknown; no package downloaded or installed |

All three listed digests are **published mirror metadata**, not publisher
signatures and not hashes computed by this worker. Archive's `source: original`
is a metadata classification, not proof of authenticity or permission. The
description advertises Internet multiplayer in three realms. It does not
establish a single-player route, present network availability, or gameplay.

The December 2 HEAD request followed a 302 to
`https://dn710307.ca.archive.org/0/items/DungeonKeeper2Demo/DungeonKeeper2Demo.exe`
and received HTTP 200, `Content-Length: 47272475`, `Accept-Ranges: bytes`,
`Last-Modified: Fri, 20 Jun 2014 22:01:01 GMT`. Curl exited 63 because the
advertised entity exceeds the deliberate 12,000-byte cap, even for HEAD; no
payload body was requested. The ETag is not treated as a digest.

## Provenance and legal boundary

The [current EA product page](https://www.ea.com/games/dungeon-keeper/dungeon-keeper-2)
identifies EA's game, but does not establish a license for this mirrored demo.
A guessed publisher directory `https://ftp.ea.com/pub/bullfrog/dk2/` timed out
after 20 seconds; it is not an established historical demo URL. Bounded Wayback
CDX queries for Bullfrog demo pages and EA DK2 paths also timed out. Blue's News
October 1999 archive access yielded a challenge page, not period release text.
No challenge bypass or registration was attempted.

The modern [Data Dungeon catalog](https://archive.thedatadungeon.com/dungeon_keeper_2_1999.html)
dates a Windows demo distribution to 1999-10-27 and rounds its size to 45.08 MiB.
This is a catalog lead, not a contemporaneous publisher release or an exact
byte-identity proof. The modern POCG restoration stub was not accepted as period
evidence. The observed mirrors do not supply a verified EA demo EULA or an
explicit redistribution grant. Dungeon Keeper I's restrictive readme is not
silently applied to II, and availability is not permission.

For disambiguation only, the [ModDB 1.14 entry](https://www.moddb.com/games/dungeon-keeper-2/downloads/dungeon-keeper-2-demo-1-14)
advertises `dungeonkeeper2demo.zip`, 47,209,049 bytes, MD5
`f26f722a2e6723a8d8e89a2a52a2073b`. Its version label is not assigned to the
selected EXE. The [ModDB multiplayer entry](https://www.moddb.com/games/dungeon-keeper-2/downloads/dungeon-keeper-2-multiplayer-demo)
advertises `Dungeon_Keeper_2_Demo.rar`, 41,849,112 bytes, MD5
`06a0c6d5d2e824a7c5cd08f0fdf4fbf8`. Neither alternate package was fetched;
neither is interchangeable with the selected installer on current evidence.

## Concrete next recovery step

Repeat this small metadata check before any future acquisition:

```bash
curl --fail --location --max-time 25 --max-filesize 18000 \
  https://archive.org/metadata/DungeonKeeper2Demo \
  --output scratch/runs/20261202-dungeon-keeper2-demo-source/next-metadata.json
```

Before a later, separately scoped payload recovery, obtain a preserved
publisher/period download link and the applicable demo license, and establish
whether those authorize recovery from this mirror. Then recover only the exact
EXE URL above to ignored storage with enough disk space; verify size, published
MD5/SHA-1 and compute a new SHA-256 explicitly labeled as newly computed.
Do not substitute a retail copy, repack, ZIP or RAR. No full-download command
was executed or asserted lawful by this note. EULA, original package name,
numeric version, language, publisher digest, installed files, and exact
publisher-to-mirror byte identity remain unresolved.

## Verification and scope

Focused checks compare retained metadata with the HEAD size and expected
published digests, verify local absence and evidence limits, and check this
document's diff. This is a doc-only change: no build, runtime, timing, binary
inspection, payload/extraction, Wine reference run, boxes, workers, public
deployment, corpus promotion or gameplay claim. No automatic-review rejection
occurred. Box ID/state/expiry/create/delete/stop receipt are all null.

The run retains request outcomes, small metadata/headers, Git identities,
the owned document patch, and checks. `result.json` is written last after the
doc-only commit and immediate strict pull/push; evidence stays below 80 KB.
