# Alien Force — original Robert Epps Win16 release

P0 landing review, 2026-12-20: this existing change group now has a passing
Node 24.18.1 locked full build and focused tests on the canonical normal and
compatibility modules. See the [current validation and limits](native-winhelp-hc30-10380-20261220.md#p0-landing-review-2026-12-20).
Earlier uncommitted/below-floor statements below describe the historical runs.

10460 follow-up: the released three-file offline WIP below was explicitly
adopted for the [WinRisk HC30 phrase repair](winrisk-original.md). The original
Alien Force HLP was rechecked only as an offline RAM parser regression: one
topic, all 1,233 bytes, exact `86eae7f3...` identity below unchanged. A new
standalone `test/test-hlp-hc30-phrases.js` preserves that optional pinned input
alongside self-contained phrase controls. No native/game qualification was
repeated. Full build/publication remain pending disk headroom; changes are
uncommitted.

## 2026-12-20: HC30 offline Help text parser implementation (10368 WIP)

**Implementation is uncommitted; full build and publication remain pending.**
Base: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Owned changes:
`lib/hlp-parser.js`, `test/test-hlp-parser.js`, and this note. This only repairs
the maintained offline JS reader used by `tools/hlp-fulltext.js` and
`tools/hlp-parse-topic.js`; the production WAT Help viewer and game support
have not been changed or qualified. The older source-only section below is
historical; the original ZIP and complete Help text were now inspected in RAM.

The original period [A013/AFORCE.ZIP](https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/AFORCE.ZIP)
was fetched with verified HTTPS and decoded with Node's `inflateRawSync` in
memory, without writing ZIP/game/HLP files. ZIP size: 14,998 bytes; SHA-256:
`7057ae1742dc3a84730e52144d425a91baffdf990eedc499b30ab6fd7aa04b8d`.
All three inflated member lengths and CRC32s passed:

| Member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| AFORCE.EXE | 34816 | e2d9377b | a45421dbde05a5f7bf95ceb7fabf1206cde5f820af1b4709d6e5f769957f08de |
| AFORCE.HLP | 2880 | 2fb92ce7 | a2c2919177d8cd1807478606e3bed4f8f9f66076c9a7c805750247563e26b6a4 |
| READ.ME | 1583 | 0f99dfb4 | 6279fc8aa9c09e5711eb79a5eab6bf829b473d40d00c13cfaf60759c93a1cd1f |

10360 reported these members equal to IA15143; its result.json is **absent**,
and its actual comparison is in the launcher/session transcript. This worker
reverified the period ZIP, not the other ZIP variants. RGB's method-6 ZIP
decoder remains out of scope. The executable was hashed, never disassembled
or executed. All investigation is Win98 emulator compatibility engineering.

The baseline parser actually returned `false`, error
`Unsupported literal TOPIC format`, for the original HLP. It has SYSTEM minor
15, flags 10, and no phrase dictionary. Its 1,459-byte TOPIC stream contains
records at physical positions 12, 45, 143, 960, and 1426. The first is a
33-byte topic header; the next three are type-1 text records with DataLen2
45, 766, and 422. Their PrevBlock/NextBlock fields are relative distances.
The final empty 33-byte topic header points exactly to stream EOF.

The fix implements HC30's 2 KB uncompressed physical blocks independently of
flags, physical positions across block headers, relative forward/backward
links (initial PrevBlock=0), type-1 literal text, and bounded terminal-sentinel
handling. SYSTEM uses a direct STRINGZ title instead of tagged records.
HC31/HCW geometry, compression and explicit unsupported-format failures stay
separate; no printable-string scanner, title-specific rule or fallback is used.
The [HELPDECO format description](https://github.com/pmachapman/helpdeco/blob/master/helpfile.txt)
(SYSTEM, TOPIC, WALKING TOPICS) and
[upstream decoder](https://github.com/pmachapman/helpdeco/blob/master/src/helpdeco.c)
(SysLoad, TopicRead and relative TopicPos advancement) were consulted, together
with the [Wine decoder source](https://github.com/wine-mirror/wine/blob/master/programs/winhlp32/hlpfile.c)
(SystemCommands/BrowsePage). No Wine program was run or used as ground truth.

The repaired parser reads **one topic, all 1,233 declared text bytes**, with
empty stored title and Help title; it does not invent titles from visible
strings. JSON.stringify(topics), encoded as UTF-8, has SHA-256
`86eae7f312fb507539e91a7e9f36956b526f8ba8d4b5f12f1476de2e840a306c`.
NUL string boundaries become newlines, as with the existing offline reader;
this is complete literal topic text, not a reconstruction of font/layout or
an execution of macros. The full decoded text appears in this session's tool
output and can be recovered by refetching the pinned tiny ZIP, inflating the
HLP member in RAM and passing it to `new HlpParser(bytes).parse()`.

**Author-text/terms outcome:** the complete Help credits Robert Epps and
version 1.0, explains movement, stopping, reversing, one missile at a time,
100 points per enemy and a level-clear bonus of 500 times the cleared level.
It describes harder enemies and level selection, invites bug reports and
suggestions, and supplies period online/postal contacts. Neither this complete
Help text nor READ.ME contains an explicit licence, redistribution or
reverse-engineering grant. Catalogue freeware labels do not establish an
author grant; permissions remain unknown. No guest disassembly followed.

Node 24.18.1 focused tests pass: authored HC30 flags 0/4/8/10, minor 15/16,
multiple topics, cross-block text, skipped short block tails, all three
sentinel endings, malformed links/lengths/types/headers, high literal bytes,
macro-as-data, both existing offline consumers, existing HC31 compressed and
uncompressed cases, all available protected Help files and original QBob.
The authored regression failed on the baseline. Corrected same-realm in-memory
mutation checks separately failed when physical geometry, backward distances,
forward distances, type-1 handling or sentinel handling were removed.
`tools/test-tiers.js unit` discovers `test/test-hlp-parser.js`; diff check passes.

The initial actual free capacity was **1,486,692,352 bytes**, below the
**1,500,000,000-byte floor**, so the required Node24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
was not launched. No capacity polling, cache retirement, game run, module copy,
commit or publication was performed. Before committing these explicit owned
paths, run that full build with safe headroom and repeat the focused tests;
then strict-SSH pull `--no-rebase --no-edit origin main` and push are required.
No run directory/result.json was allocated below the floor; evidence remains
in the session transcript and this dated source note. Requested evidence ID:
`alien-force-winhelp-format-10368-20261220`. No box was created (box ID, state,
expiry and stop receipt are null). Foreign WIP, compiler facts and media remain
untouched. No gameplay or natural-Quit result is claimed.

## 2026-12-20: original-source research; runtime untested

Run: `scratch/runs/alien-force-original-10352-20261220/`. Guest binary,
API and input investigation is solely Windows 98 emulator compatibility;
no Wine reference, guest patch, bypass, worker or remote box was used.

**No support/playability claim.** No Alien Force entry was found in
`lib/apps.js`, the re-notes index, `TODOS.md`, binary sources or candidate
manifest. A recursive scan of all 43,019 files under `test/binaries`, including
ignored paths, found no `aforce`, `alien[-_ ]?force`, `alnforce` or `epps`
path match. This does not exclude an unidentified, differently named copy.
Unregistered status does not establish an emulator failure.

### Source identity and licence boundary

- [RGB Classic Games](https://www.classicdosgames.com/game/Alien_Force.html)
  identifies Alien Force v1.0, Robert Epps, 1990, Windows 3.0/Win16 and labels
  it freeware from its initial release. Its download is
  `https://www.classicdosgames.com/files/games/robertepps/aforce.zip`.
  An ordinary verified-TLS HEAD request returned HTTP 200, 15,699 bytes,
  `application/zip`, Last-Modified `Sun, 03 Feb 2008 07:09:20 GMT`.
  The site's [file catalogue](https://www.classicdosgames.com/files.html)
  advertises MD5 `97db943da955914bf9a1e644caaf3aeb`.
- [Internet Archive AlienForce_1020 metadata](https://archive.org/metadata/AlienForce_1020)
  identifies Robert Epps and labels the game freeware. It advertises a different
  `AFORCE.zip`: 15,143 bytes, MD5 `6397f4bac1ea020cb04d42504508e3c1`,
  SHA-1 `ae7e38e1fd1a25083733daf3eb112781c87b0421`.
  Its public HTML member catalogue lists `AFORCE.EXE` (34,816 bytes),
  `AFORCE.HLP` (2,880), `READ.ME` (1,583), `FILE_ID.DIZ` (30).
- [Internet Archive win3_alienforce metadata](https://archive.org/metadata/win3_alienforce)
  advertises `alienforce.zip`: 13,858 bytes, MD5
  `a133e4acbe5cbde32eb2ea09c47abea0`, SHA-1
  `c97a5e39ff7b00356d53f7309f388c095078059b`.
  Its HTML catalogue lists only `Aforce.exe` (34,816) and `Aforce.hlp` (2,880).
  Equal member sizes do not prove equal bytes.
- A [period distribution catalogue](https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/)
  lists `AFORCE.ZIP`, dated 1990-11-10; `FILES.BBS` describes a Windows 3.0
  maze shooter. This is a corroborating source lead, not verified media or
  evidence of permission to redistribute.

The original [READ.ME](https://archive.org/download/AlienForce_1020/AFORCE.zip/READ.ME)
was read as a hosted text document and retained exactly: SHA-256
`6279fc8aa9c09e5711eb79a5eab6bf829b473d40d00c13cfaf60759c93a1cd1f`.
It identifies Epps and explains installation and play, but contains **no licence
or redistribution terms**. The freeware labels above are catalogue assertions;
actual author terms remain unverified. RGB's news about permission for Epps's
Slam! must not be transferred to this game. No live author source was verified.

No ZIP, EXE or HLP was acquired, so local ZIP/member SHA-256 values are unknown.
The different archives must remain separate candidates until compared. No
remake, other Alien title or GPL licence is substituted for the original.

### Authentic route and next verification

READ.ME says to copy `AFORCE.EXE` and `AFORCE.HLP` into a directory and create
a Program Manager item; it specifies no installer. At launch the player's ship
starts at bottom right and enemies occupy the top row. Arrows move, S (or
NumLock keypad 5) stops, R reverses, and Space fires one missile at a time.
A destroyed enemy awards 100 points; clearing all enemies advances the level.
These are author instructions, not observed emulator results.

Once capacity and actual terms permit acquisition, retain the exact ZIP;
check its advertised digest, enumerate members and CRCs, hash every original
member, and read its own terms/help before registration. The run's
`research-sources.cjs` recovers the small text/catalogue evidence only; it
intentionally never fetches game ZIP/EXE/HLP payloads. The URLs above are the
media recovery leads, not a byte-verified media recovery guarantee.

Use the maintained normal CLI/supervisor and canonical module, with complete
original-file mounting and no skip/patch. Observe a first-level movement and
shot followed by a specific enemy/score consequence, then use the game's
observed Quit command and verify guest exit separately from host termination.
Menu IDs, API imports, NE structure and Quit handling have not been inspected;
do not guess them. A window/menu or process exit alone would not meet this goal.

The single capacity check returned **1,499,185,152 bytes free**, below the
owner's **1,500,000,000-byte floor**. Acquisition, extraction, emulator runs
and builds were therefore withheld, with no polling/retry or cleanup task.
No emulator defect was demonstrated and no implementation or regression test
was justified. First-level movement/fire/enemy consequence and natural Quit
are all **UNTESTED**. Foreign registry WIP and WinSoko paths were preserved.
