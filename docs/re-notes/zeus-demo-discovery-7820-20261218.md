# Zeus demo discovery (2026-12-18, worker 7820)

Authentic original-demo installer acquired and fully hash-verified; game NOT
extracted, installed, registered, run, or corpus-qualified. Initial discovery
was under 8 MiB; coordinator's 02:25:47 board handoff increased the TOTAL
allowance to 64 MiB for one bounded installer acquisition only.
Run evidence: `scratch/runs/zeus-demo-discovery-20261218T7820/`.

## Recoverable Zeus package

- [Archive item](https://archive.org/details/ZeusMasterOfOlympusDemo), attributed
  to Impressions Games / Sierra On-Line, published 2000, archived 2012-05-14.
- [Direct download](https://archive.org/download/ZeusMasterOfOlympusDemo/zeusdemo.exe):
  **48,752,525 bytes**, archive-published SHA-1
  `ca276377080f38ef4d1220968160ea0ddc0d6611`, MD5
  `a985758764ff875c388bf45866669a0d`.
- [Archive metadata](https://archive.org/metadata/ZeusMasterOfOlympusDemo)
  provides those hashes. Local whole-installer size, MD5, and SHA-1 match;
  locally computed SHA-256 is
  `84c187c4873a87e28d68ab843787fe841f64b4b28669fdd2fef7ab268d945c08`.
  Retained source: `scratch/runs/zeus-demo-discovery-20261218T7820/zeusdemo.exe`.
  Acquisition returned 200, streamed with a 180-second deadline and exact byte
  cap, then fsynced. See `acquire.cjs` and `acquisition.json` in the run.
- [ModDB's independently hosted demo listing](https://www.moddb.com/downloads/zeus-master-of-olympus-demo)
  gives the identical byte size and MD5. Its uploader is a community member,
  not the publisher.
- [GamesDomain mirror](https://ftpmirror1.infania.net/pub/gamesdomain/demos/zeusdemo.exe):
  HEAD returned 200 and the same exact length. Its complete content/hash was
  not fetched or compared. [Sierra Help's demo catalog](https://sierrahelp.com/Misc/Demos.html)
  also links `https://sierrahelp.com/Files/Demos/ZeusDemo.zip`; that ZIP was not
  fetched and must not be assigned the EXE hashes above.

Three bounded Archive.org byte ranges returned 206: `0-65535`,
`48686989-48752524`, and `48678966-48688965`. Total network payload for these
was 141,072 bytes. They expose the original installer ZIP directory, its
`SETUP.INI` application name `ZeusDemo`, and two original publisher text files.
Initially only `Eula.txt` and `ReadMe.txt` were inflated, with 9,000-byte output bounds
and exact directory lengths; their ZIP CRCs are independently checked in the
retained validation script. No guest code was executed. After the expanded
handoff, `data1.cab` was inflated in memory only, exact-length and ZIP-CRC
checked, and its catalog parsed with existing `tools/is5-extract.js` exports.
No cabinet was written to disk and no game assets were extracted.

The original readme identifies the Zeus demo, is dated **November 1, 2000**,
names Sierra On-Line, and links `http://zeus.impressionsgames.com` and the
Sierra store. It specifies an **83 MB install**, Windows 95/98/ME/2000,
32 MB RAM, DirectX 7, and 800x600 16-bit display. Its final section distinguishes
the Hercules demo story from adventures/features requiring the full game.
This embedded publisher evidence is stronger than an archive title alone.

The bundled EULA grants limited installation/use of one copy and reserves
Sierra's ownership. It restricts copying/redistribution and commercial use;
no blanket redistribution grant was found. Treat this as a proprietary demo
for local compatibility research, not freeware or public deployment permission.
Retain the original notices and review the actual EULA for any proposed use.

## Finite game-extraction handoff (NOT executed)

Available disk was 1,657,192,448 bytes initially and 1,650,769,920 bytes at the
later check; the owner floor is strictly above 1,500,000,000 bytes. Other workers
also retain/reserve space. The replacement 64 MiB allowance admitted the
installer; each write and a one-second timer checked the floor after charging
remaining own allowance and 67,239,936 bytes of future peer/root/Git allowance.
Recorded conservative floor minimum: 1,516,617,960 bytes. This is a concurrent
filesystem observation, not a reservation enforced on peers.

The outer ZIP has 21 entries totaling **49,306,279 uncompressed bytes**,
including `data1.cab` (42,236,260 bytes) and `_user1.cab` (5,994,684 bytes).
The actual IS5 `0x01000004` catalog has **291 active game files totaling
86,663,676 expanded bytes** in group `Executable`, including `Zeus Demo.exe`
(2,076,672 bytes), `BINKW32.DLL`, `ijl10.dll`, `mss32.dll`, readme and EULA.
Catalog-only validation and the full list are retained; asset inflation and
installed hashes remain untested. Installer + outer staging + catalog-expanded
game total **184,722,480 bytes** before overhead or peer reservations.
That exceeds the later 150,769,920-byte margin above the floor.

Request a **256 MiB (268,435,456 bytes) exclusive disk allowance** and a fresh
queue handoff. Require free space **greater than 1,768,435,456 bytes plus all
concurrent peer reservations**, for recovery from scratch. At the pre-acquisition
observation this needed more than **117,665,536 additional bytes**, before peers.
The retained installer now occupies about 48.8 MB of that budget: future
admission must charge only remaining own allowance against fresh free space,
rather than charge existing source twice. The budget covers static recovery
and overhead; actual game output still needs validation. Do not delete existing
evidence/media to make room.

1. Reuse the retained verified source. For recovery on another machine,
   download only the direct EXE into a fresh owned run, with a 180-second
   deadline and hard byte cap 48,752,525. Require exact size and both published
   hashes above and the locally verified SHA-256. Stop on mismatch.
2. Use available `7z l -slt` first. Require the known 21 safe relative entries
   and total 49,306,279 before extracting the outer ZIP into owned staging.
3. Use available `unshield l`, or existing `tools/is5-extract.js --list`, on
   `data1.cab`; require the recorded IS5 catalog and 86,663,676-byte expanded
   total. The JS catalog parser succeeded in memory; asset extraction with
   either tool is untested. Require safe paths and <=90 MiB output,
   with all live files/logs still inside the 256 MiB allowance. If listing,
   sizing, or tooling fails, retain evidence and stop; do not run the installer
   or expand the budget implicitly.
4. Extract only after that list/space check, hash the installed tree, retain
   source recovery metadata, and inspect original dependencies. Registration
   and emulator tests require a separately concrete plan/queue handoff. The
   readme's 100 MB Windows swap-file recommendation is not allocated here;
   this handoff covers static recovery only, not a Windows or emulator run.

## Emperor secondary lookup

An authentic Emperor demo existed. Sierra's original advertisement in
[Computer Gaming World 221](https://www.cgwmuseum.org/galleries/issues/cgw_221.pdf#page=135)
directs readers to `emperor.sierra.com` for the demo (web-indexed advertisement;
PDF download/render unavailable in this pass). The contemporary
[2002-09-06 GAME Watch demo report](https://game.watch.impress.co.jp/docs/20020906/demo0906.htm)
links Sierra's original `http://emperor.sierra.com/emperor/downloads.jsp`.
[Sierra Chest](https://sierrachest.com/index.php?a=games&fld=demos&id=88&title=emperor)
and [GameFront](https://www.gamefront.com/games/emperor-rise-of-the-middle-kingdom-1/file/emperor-rise-of-the-middle-kingdom-demo)
retain demo listings, latter named `si_emperor_demo.exe`.

[Direct GamesDomain mirror](https://ftpmirror1.infania.net/pub/gamesdomain/demos/si_emperor_demo.exe)
returned HEAD 200, **133,488,239 bytes** (127.3 MiB). No Emperor payload,
license, or full hash was locally verified. Do not infer identity equivalence
from that length alone. No Emperor acquisition is queued by this task.

Neither title appears in `lib/apps.js`, `test/candidate-corpus/manifest.json`,
or the re-notes index at the initial synchronized HEAD
`49c90a50d8155c0f8e07e3e7738a12c5ee3f32b7`. No registry/deployment/code edits,
emulator, build, Wine reference run, worker, or Boat box were made.
