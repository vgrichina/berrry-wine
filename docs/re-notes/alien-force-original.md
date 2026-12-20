# Alien Force — original Robert Epps Win16 release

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
