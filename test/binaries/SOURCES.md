# Test Binary Sources

Test binary provenance is recorded below; most fixtures come from publicly
archived software on archive.org.

## Rome AD 92 / Rome: Pathway to Power original DOS demo (2026-12-20)

Original Maxis promotional slideshow, not playable retail gameplay. Preserve
`dos-games/rome-demo/ROMEDEMO.ZIP` and all 33 unchanged extracted members in
`dos-games/rome-demo/game/` (641479 bytes). Recovery URL:
`https://apajalista.net/tiedostot/Pelit/DOS-pelit/Demoversiot_-_Seikkailu/ROMEDEMO.ZIP`,
306222 bytes, SHA-256
`17d69a8f4820dc676af1a05574f4a14228b3ae2df08db242fe8be129523259b7`.
The demo has no bundled license document; no redistribution grant is
established. Local ignored fixture only, no deployment. Full retail gameplay
requires authorized original media. Identity, original-manual rights,
observed sound selection/Escape behavior, recovery and pending launch-entry
publication: [dos-rome-demo.md](../../docs/re-notes/dos-rome-demo.md).

## Heroes of Might and Magic III demo (2026-12-16)

The owner requested the original 1999 Restoration of Erathia demo on the
desktop, with a link to the paid Complete edition on GOG. The [archived
installer](https://archive.org/details/HeroesOfMightAndMagicIiiTheRestorationOfErathia)
has SHA-1 `8d44f794a3fe80bea524f90b38fed3325ca3d1cb`. Only files mounted
by `heroes3_demo` from `installed-extracted/Program_Files/` ship. The
installer, setup engine and retail game stay outside the deployment.

The demo's own License.txt in Disk1/_user1.cab, section 2, restricts
sharing installed copies and third-party access. No separate distribution
grant was found. The deployment decision is the site owner's.

## Need for Speed Windows demos

Local candidate fixtures (original demo executables, no binary patches):

| App | Archive | SHA-1 |
| --- | --- | --- |
| `nfs2_demo` | [nfs2demo.exe](https://www.classicdosgames.com/files/games/electronicarts/nfs2demo.exe) | `3618d9c4070794e5cee4629a85c5e874e006db84` |
| `nfs2se_glide_demo` | [nfs2sea.zip](https://www.classicdosgames.com/files/games/electronicarts/nfs2sea.zip), extracted to `build/nfs2se-demo` with manifest `build/nfs2se-browser.json` | |
| `nfs3_demo` | [nfs03demo.zip](https://archive.org/download/need-for-speed-demo-coll-windows/nfs03demo.zip) | `c3f247d051cd347e2f0515d71d8e387f00a6f373` |

Reproduce with `node tools/fetch-candidate-corpus.js --id=need-for-speed-2-demo`
and `--id=need-for-speed-3-demo`. The manifest preserves the complete asset trees.
NFS II is the original software/DirectDraw demo, not the Glide Special Edition.
NFS III is the September 1998 final demo. Its `install.win` is reproduced from
the original bundled InstallShield installer's output (English, local install);
the recipe writes its relative data paths, CRLF lines, and DOS EOF byte.
The demos' packaging grants no public redistribution right either way. Publishing
them on the live site as EA's promotional demos is the owner's decision
(2026-09-30); `tools/deploy-berrry.js` ships only the files each browser manifest
names.

## Windows 98 Demo/Shareware Games A-D

October 8, 2026: the original `Age of Wonders2 demo-SW.exe` is pinned at
101,537,511 bytes, SHA-256
`1244f0114965d011d1e28b97e207db15c902d124ebb25af8a6c97748beb73dc0`.
Its unchanged ZIP payload (1,063 files, 197,002,538 bytes) is extracted by
`tools/extract-age-of-wonders2-demo.js` into `Age of Wonders2 demo-SW/extracted/`.
This is separate from Age of Wonders I; no installed state or redistribution
grant is asserted. See `docs/re-notes/age-of-wonders2-demo.md` for hashes,
registered launch, reviewed main menu, and the unqualified gameplay limit.

**`win98-games-a-d/`** — complete A-through-D collection of Windows game
demos and shareware, including both already-installed game trees and standalone
installer executables.

Source: `https://archive.org/details/win-98-games-a-d.-7z`
File: `Win98_Games-A-D.7z`

The archive downloaded on 2026-09-03 was 7,169,873,753 bytes. Its MD5
`7610b389f075be9f4ea8b521157e87d2` and SHA-1
`c53417bcc617790d9671ec385c49ee6f018846c9` match the Internet Archive
metadata. It expands to 9,469 files in 425 directories (7,780,521,509 bytes),
with 71 top-level game entries.

Extraction:

```bash
mkdir -p test/binaries/win98-games-a-d
7z x -o'test/binaries/win98-games-a-d' downloads/Win98_Games-A-D.7z
```

## Entertainment Pack

Source: `https://archive.org/details/BestOfWindowsEntertainmentPack64Bit`
32-bit PE rebuilds of the Best of Windows Entertainment Pack.

| Binary | Game |
|--------|------|
| cruel.exe | Cruel (solitaire variant) |
| freecell.exe | FreeCell |
| golf.exe | Golf (solitaire variant) |
| pegged.exe | Pegged |
| reversi.exe | Reversi |
| ski32.exe | SkiFree |
| snake.exe | Rattler Race |
| sol.exe | Solitaire |
| taipei.exe | Taipei (Mahjong solitaire) |
| tictac.exe | TicTactics |
| winmine.exe | Minesweeper |
| cards.dll | Card drawing library |
| aboutwep.dll | About dialog |

### Missing WEP games (no 32-bit originals)

The full WEP (Volumes 1-4) contained 29 games. The Best of WEP 32-bit port above only covers 11. The remaining 18 were never ported to 32-bit by Microsoft — the originals are 16-bit Windows 3.x (NE format, not PE):

Chess, Chip's Challenge, Dr. Black Jack, Fuji Golf, Go Figure!, IdleWild, JezzBall, JigSawed, Klotski, LifeGenesis, Maxwell's Maniac, Pipe Dream, Rodent's Revenge, Stones, TetraVex, Tetris, Tic Tac Drop, TicTacToe, TriPeaks, Tut's Tomb, WordZap

### The 16-bit originals, in `wep16/`

They are usable. This section said otherwise for as long as there was no NE
loader; there is one now, and all 31 executables below load as 16-bit tasks.

Source: `https://archive.org/details/wep1-4` — `WEP1.zip` .. `WEP4.zip`, which
are *installed* copies: plain `.EXE`, `.DLL` and `.HLP` files, no unpacking
needed. Staged as `wep16/WEP1` .. `wep16/WEP4`, one directory per volume, which
is also how the games find each other's DLLs.

| Volume | Games |
|--------|-------|
| WEP1 | Cruel, Golf, IdleWild, Pegged, Tetris, TicTactics (TIC), TriPeaks (TP), Minesweeper |
| WEP2 | FreeCell, IdleWild, JigSawed, Pipe Dream (PIPE), Rattler Race, Rodent's Revenge, Stones, Tut's Tomb |
| WEP3 | Fuji Golf, IdleWild, Klotski, LifeGenesis, SkiFree (SKI), TetraVex, TriPeaks, WordZap |
| WEP4 | Dr. Black Jack (BLAKJAK), Chess, Chip's Challenge (CHIPS), Go Figure, JezzBall, Maxwell's Maniac, TicTacDrop |

The install floppies are also archived, and are *not* the easier route: they
ship the games as `.EX$`/`.DL$` files packed with the pack's own `WEPBINXZ.EXE`,
which is a DOS program. For reference:
- WEP 1-4 floppies: `https://archive.org/details/microsoft-windows-entertainment-pack-1-3.5-720-k.-7z_202501`
- Individual volumes: `https://archive.org/details/000777-WindowsEntertainmentPack1` (1-4)
- Best of WEP floppy: `https://archive.org/details/wep_best-of`

### Best of WEP floppy, in `candidates/bowep/` (local only)

Archive.org item `wep_best-of`, file `wep_best-of.img` (1,474,560 bytes,
SHA-256 `e9d34d3aa61364167d7bb7f85caa8c26a7804b7ac71f57b1148401f38cfe91fe`,
SHA-1 `50fc84b9d58ad9c2e01bb4ad666e3dbd8deb58c0`), a 1.44 MB FAT image of the
1994 "Best of Microsoft Entertainment Pack" setup disk. Unlike the WEP 1-4
floppies its files are plain SZDD (`COMPRESS.EXE`), not `WEPBINXZ`:

```bash
7z x -ocandidates/bowep/floppy candidates/bowep/wep_best-of.img
# each *.EX_/*.DL_/*.HL_/*.WA_/... through tools/szdd.js, '_' -> the real
# extension (EXE, DLL, HLP, WAV, MID, DAT, VBX, MST, INF), into candidates/bowep/game/
node tools/szdd.js candidates/bowep/floppy/TETRIS.EX_ candidates/bowep/game/TETRIS.EXE
```

Executables on it: BLAKJAK, CHIPS, FREECELL, GOLF, JEZZBALL, PIPE, RODENT, SKI,
TETRAVEX, TETRIS, TP, TRIPEAKS, TUTSTOMB (plus SETUP and `_MSTEST`). `TETRIS.EXE` (SHA-256 `7f240d18e2c52cea58c14cfc83fb4fdc176cfb77c3827e671c705d0146848e2b`)
and `ABOUTTET.DLL` (`8342f654f023e587bc00c13037142b3ddf817327f33e15f4a772f0be53aab756`)
are byte-identical to `wep16/WEP1`, so `wep16_tetris` covers it (GitHub
issue #32, docs/re-notes/wep16-tetris.md).

Two runtimes have to be staged beside them and are not part of the pack —
`VBRUN100.DLL` for the five Visual Basic 1 games and `WIN87EM.DLL` for the four
that link the 80x87 emulator. Both are recorded in `dlls/SOURCES.md`.

**Community 32-bit remakes** (third-party PE executables, staged in `wep32-community/`):
- Source: `https://archive.org/details/wep-32bit`
- File: `wep32.7z` (2.6 MB)
- Extraction: archive ships with a deliberately-broken 7z magic byte (`37 78 ...` instead of `37 7a ...`) so it doesn't auto-extract — the uploader intends you to drag it onto their bundled `un7z.exe`. To extract with standard 7z, patch byte 1 back to `0x7a`:
  ```bash
  printf '\x7a' | dd of=wep32.7z bs=1 seek=1 count=1 conv=notrunc
  7z x wep32.7z
  ```
- Remakes copied into `wep32-community/`: bricks (Klotski), EMPIPE (Pipe Dream), Funtris/Peaks/Pyramid/FourStones (Funpack: Tetris/TriPeaks/Tut's Tomb/Tic Tac Drop), JigSawedME, Pawn (Chess), QuickBlackjack, Rodent2000, Runenlegen (Stones), Tetravex, tworld (Chip's Challenge, needs SDL), Winarc (Pegs/Krypto/LifeGen bundle), CWordZap
- Flash-based games in the archive (JezzBall, Maxwell's Maniac, Fuji Golf) are skipped — they need Flash Player, not a PE runtime.
- **Bricks sound files** (`wep32-community/Bricks/bricks00.wav` … `bricks14.wav`): not in `wep32.7z`, which has only `bricks.exe` + `brk1.dll`. The game plays them with `PlaySound("bricks%02i.wav")` from the exe directory and is silent without them. They come from the author's site (`www.bricks-game.de`, the address in the exe's about strings), via the Wayback Machine:
  ```bash
  curl -L -A Mozilla -o sound.zip "https://web.archive.org/web/20071025093930id_/http://bricks-game.de/winbricks/sound.zip"
  unzip sound.zip -d wep32-community/Bricks/
  ```
  The same site also archived `winbricks/bricks1/bricks1.zip` (a 2016 build with `bricks15/16.wav` and eleven language exes); the 2007 `sound.zip` is the set that matches the 2004 exe in the 7z.

## Plus! 98

**`plus98/`** — Microsoft Plus! 98 add-on pack for Win98.
Source: `https://archive.org/details/MicrosoftPlusforWindows98`
File: `PLUS98.ISO` (298 MB). Everything ships inside `plus98/PLUS98.CAB` — extract with `cabextract -F "MARBLES.*" -F "SPIDER.*" PLUS98.CAB` (no JezzBall — that was Plus! 95, not 98).

| Binary | Game | Notes |
|--------|------|-------|
| SPIDER.EXE | Spider Solitaire | Pure Win32 + ole32. Viable. |
| MARBLES.EXE | Lose Your Marbles | Needs DDRAW/DINPUT/DSOUND — won't run until DirectX support lands. |

**`screensavers/`** — Plus! 98 screensavers (.SCR = PE executables). Extracted from same `PLUS98.CAB`.

| Binary | Screensaver | DLL deps |
|--------|-------------|----------|
| CATHY.SCR | Cathy (comic strip) | KERNEL32, USER32, GDI32, ADVAPI32 |
| CITYSCAP.SCR | Cityscape | + COMCTL32, threads |
| CORBIS.SCR | Corbis Photography | MFC42 |
| DOONBURY.SCR | Doonesbury (comic strip) | KERNEL32, USER32, GDI32, ADVAPI32 |
| FASHION.SCR | Fashion | MFC42 |
| FOXTROT.SCR | FoxTrot (comic strip) | KERNEL32, USER32, GDI32, ADVAPI32 |
| GA_SAVER.SCR | Garfield | + WINMM |
| HORROR.SCR | Horror Channel | MFC42 |
| PEANUTS.SCR | Peanuts (comic strip) | KERNEL32, USER32, GDI32, ADVAPI32 |
| PHODISC.SCR | Photo Discovery | KERNEL32, USER32, GDI32, ADVAPI32 |
| WIN98.SCR | Windows 98 | MFC42 |
| WOTRAVEL.SCR | World Traveler | MFC42 |
| ARCHITEC.SCR | Architecture | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| FALLINGL.SCR | Falling Leaves | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| GEOMETRY.SCR | Geometry | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| JAZZ.SCR | Jazz | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| OASAVER.SCR | Online Art Saver | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| ROCKROLL.SCR | Rock & Roll | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |
| SCIFI.SCR | Sci-Fi | DDRAW, OLEAUT32, VERSION, WINMM, COMCTL32 |

Plus! 98 also ships MFC42.DLL (954 KB, 1998-05-01) and MSVCRT.DLL (280 KB) inside the CAB. EDISK.SCR and PB.SCR are text config files, not PE binaries — skipped.

**D3DIM saver assets:** ARCHITEC/FALLINGL/GEOMETRY/JAZZ/OASAVER/ROCKROLL/SCIFI each look for scene files via `FindFirstFileA(".\\*.scn")` at startup. Without matching .SCN + mesh (.X) + backdrop (.GIF/.BMP) files in the VFS they `MessageBox` "Couldn't find any scene definitions in location \"\" - reinstall?". Extract from the same CAB alongside the .SCR files:

```bash
cd test/binaries/screensavers
cabextract -F '*.SCN' -F '*.X' -F '*.PAL' -F '*.GIF' -F '*.BMP' /path/to/plus98/PLUS98.CAB
```

(Full extraction is ~13 MB — all gitignored by `binaries/*.exe` / `*.bmp` / etc.) Even with assets present all 7 D3DIM savers currently throw `CA::DXException("No valid modes found for this device")` at `0x74414d83`; see `apps/screensavers.md`.

Same abandonware posture as the rest of `test/binaries/` — not officially redistributable but widely mirrored; consistent with the existing pinball-plus95 precedent.

## Win98 Apps

Source: `https://archive.org/details/windows-1999-programs`
File: `Windows 1999 Programs.zip` — PE32 executables from Windows 98/99.

The source ZIP downloaded on 2026-08-13 was 7,139,626 bytes with SHA-1
`97d7f51e9b9bc6a056c03ecda2827948fb225c14`, matching the Internet Archive
metadata. Its `FONTVIEW.EXE` is byte-for-byte identical to
`win98-apps/fontview.exe`:

| File | Size | SHA-256 |
|------|-----:|---------|
| `win98-apps/fontview.exe` | 61,952 | `fd0b6ad7baa5bcb61526cd715d1633ac5aa46a10d2d044e92f9ae4251f562ff9` |

Font Viewer requires MFC 3.0, the Visual C++ 2.0 CRT, and a Windows `.FON`
resource. The local fixture uses `mfc30.dll`, `msvcrt20.dll`, and `vgasys.fon`
from the Windows 98 SE OEM media documented in `dlls/SOURCES.md`. These stock
Windows files are local test fixtures only and must not be included in a public
deployment without redistribution permission.

Extracted apps: wordpad.exe, cdplayer.exe, fontview.exe, hypertrm.exe, kodakimg.exe, kodakprv.exe, mplayer.exe, sndvol32.exe, sndrec32.exe, welcome.exe, tour98.exe, explorer.exe, regedit.exe, taskman.exe, sysmon.exe, rsrcmtr.exe, winipcfg.exe, cleanmgr.exe, notepad98.exe, vol98.exe, telnet.exe, write.exe, mplay32.exe

## XP Apps

Source: `https://archive.org/details/classic-windows-apps.-7z`
File: `Classic Windows Apps.7z`

| Binary | App |
|--------|-----|
| claass.exe | Calculator (XP) |
| sndrec32.exe | Sound Recorder (XP) |
| xp_eos.exe | XP End of Life warning |
| winmine.exe | Minesweeper (XP) |

## Pinball

Two versions are staged locally (gitignored) for cross-comparison:

**`pinball/`** — Windows XP version
Source: `https://archive.org/details/pinball_202110`
File: `Pinball.zip` — 3D Space Cadet Pinball from Windows XP.
Note: data files dated 2004-08-10, but `pinball.exe` dated 2008-04-13 (later hotfix) — not a pristine matched set.

**`pinball-plus95/`** — Microsoft Plus! 95 version (1996, original release)
Source: `https://archive.org/details/SpaceCadet_Plus95`
File: `Space_Cadet.rar` — extracted with `unar` (rar5 compression filter, p7zip/bsdtar can't handle it).
Matched 1996 exe + DAT pair. `PINBALL.DAT` is the same size (928,700 B) as the XP version but bytewise different. `pinball.exe` is 351,744 B (vs XP's 281,088 B).

## Installers

| Binary | Source |
|--------|--------|
| winamp291.exe | `https://archive.org/details/winamp-291` — WinAmp 2.91 (NSIS installer) |
| winamp295.exe | `https://archive.org/details/winamp295` — Winamp 2.95 (NSIS installer) |
| mirc59.exe | `https://archive.org/details/mirc59` — mIRC 5.9 |

## Winamp plug-ins

**`plugins/`** — Winamp plug-ins kept in the local fixture pool.

`in_mp3.dll` and `out_wave.dll` are the known-good playback path used with the
Winamp 2.91 fixture. The additional input/output/general plug-ins below were
copied from a local extraction of `installers/winamp295.exe`. All are
recoverable from the commands below, but the web fixture currently mounts only
`in_mp3.dll`, `out_wave.dll`, and the wVis visualizer candidate below: Winamp's
Visualization preferences page enumerates `C:\Plugins\*.DLL`, and loading
arbitrary non-visualizer plugins currently prevents the pane from completing its
move/show initialization.

| Binary | Notes |
|--------|-------|
| cddbcontrolwinamp.dll | CDDB support |
| cddbuiwinamp.dll | CDDB UI support |
| enc_vorbis.dll | Vorbis encoder |
| gen_ml.dll | Media Library general plug-in |
| in_cdda.dll | CD audio / line-in input |
| in_midi.dll | MIDI input |
| in_mod.dll | Module decoder |
| in_vorbis.dll | Vorbis input |
| in_wm.dll | Windows Media input |
| out_wm.dll | Windows Media output |
| read_file.dll | Winamp support library |

Recover the local plug-in fixture pool from the installers with the emulator's
VFS dump path:

```bash
rm -rf /private/tmp/winamp291-vfs /private/tmp/winamp295-vfs
node test/run.js --exe=test/binaries/installers/winamp291.exe --args=/S --max-batches=8000 --batch-size=5000 --save-vfs=/private/tmp/winamp291-vfs
node test/run.js --exe=test/binaries/installers/winamp295.exe --args=/S --max-batches=8000 --batch-size=5000 --save-vfs=/private/tmp/winamp295-vfs

mkdir -p test/binaries/plugins
cp "/private/tmp/winamp291-vfs/program files/winamp/plugins/in_mp3.dll" test/binaries/plugins/
cp "/private/tmp/winamp291-vfs/program files/winamp/plugins/out_wave.dll" test/binaries/plugins/
cp "/private/tmp/winamp295-vfs/program files/winamp/plugins/"{cddbcontrolwinamp.dll,cddbuiwinamp.dll,enc_vorbis.dll,gen_ml.dll,in_cdda.dll,in_midi.dll,in_mod.dll,in_vorbis.dll,in_wm.dll,out_wm.dll,read_file.dll} test/binaries/plugins/
```

**`plugins/candidates/`** — visualization candidates. `vis_w.dll` is mounted by
the web Winamp fixture as `C:\Plugins\vis_w.dll`; the other candidates remain
unmounted until each one is validated. The current AVS candidate is from Winamp
5.666 and is intentionally unmounted: its `winampVisGetHeader` path sends newer
Winamp IPC `3025` and dereferences the returned service pointer, which is not a
minimal compatibility target for the Winamp 2.91 fixture.

From `https://archive.org/details/vis-w`:

| Binary | Size | SHA1 | Compatibility note |
|--------|------|------|--------------------|
| vis_w.dll | 56,832 | `da56f8a2cba2f31068d9c76e9af304a4cec9c9bc` | Nullsoft wVis 2.0d, dated 2000. Classic `winampVisGetHeader`; imports KERNEL32/USER32/GDI32/COMDLG32 only. Best first web fixture candidate because it avoids DirectDraw while exercising the Winamp visualization pane. |

From `https://www.geisswerks.com/geiss/`:

| Binary | Size | SHA1 | Compatibility note |
|--------|------|------|--------------------|
| vis_geis.dll | 172,032 | `8420a6c1887f70737432dc451a3ee1d1c56960de` | Geiss 4.24c. Popular Winamp 2.x-era fullscreen visualizer; imports `DDRAW.dll!DirectDrawCreate` and uses the classic visualization ABI. Prefs enumeration works under the CLI harness, but starting it needs DirectDraw fullscreen work. |

Additional 2.91-era search results not staged by default:

| Candidate | Source | Compatibility note |
|-----------|--------|--------------------|
| Geiss 4.23 | `https://winampheritage.com/visualization/geiss-4-23/3089` | Dated February 1, 2003 by Ryan Geiss. WinampHeritage download path is `/visualization/3089/geiss_423.exe`; official Geiss 4.24c above is easier to recover and nearly the same target. |
| PixelTrip 1.0 | `https://archive.org/details/pixel-trip-wmp` | Dated 2002/2003. Extracted `PixelTrip.dll` imports `DDRAW.dll!DirectDrawCreateEx` plus MSVFW32 DrawDib APIs, so it is more work than wVis or Geiss. |
| 2.x AVS/NSFS | Historical Winamp 2.71-era full installers and cover discs | Era-correct AVS/NSFS should be preferred over the Winamp 5.666 AVS below, but a small directly recoverable `vis_avs.dll` + `vis_avs.dat` source has not been pinned yet. |

From `https://archive.org/details/winamp5666_full_en-us_redux`
(`winamp5666_full_en-us_redux.exe`, SHA1
`06fe238861ee178ded0efcd323fd0affe009c327`):

| Binary | Size | SHA1 | Compatibility note |
|--------|------|------|--------------------|
| vis_avs.dll | 462,902 | `8084b90489072a9b02c5cafdfc036bea7f1b706a` | Winamp 5-era AVS. Static imports include DDRAW plus MSVFW32/AVIFIL32, but header enumeration currently fails because it queries newer Winamp IPC services. |
| vis_nsfs.dll | 33,792 | `a763ea519713eff86e909d5f6636acdf6cf2fa7f` | DirectDraw-based Nullsoft fullscreen visualizer; small, but imports MSVCR90. |
| vis_milk2.dll | 425,472 | `1b81c81a578952ecccc0f53ddea5ec37acc975c1` | MilkDrop 2. Dynamically loads D3D9/D3DX9; not a minimal-change target. |

From `https://archive.org/details/milk-drop-104e`
(`MilkDrop104e.zip`, SHA1 `ab1d0ce1f3dc5d0728c5d5486902b775e5c905d0`):

| Binary | Size | SHA1 | Compatibility note |
|--------|------|------|--------------------|
| vis_milk.dll | 430,592 | `099cefe04c8cb88f38f7f1f1a9b1923434259792` | MilkDrop 1.04e. Dynamically loads D3D8; not a minimal-change target. |

Recover the mounted wVis fixture and unmounted visualization candidates:

```bash
rm -rf /private/tmp/winamp5666-vis /private/tmp/geiss424c-extract /private/tmp/milkdrop104e-extract
mkdir -p /private/tmp/winamp5666-vis test/binaries/plugins/candidates

curl -L -o /private/tmp/VIS_W.DLL \
  "https://archive.org/download/vis-w/VIS_W.DLL"
cp /private/tmp/VIS_W.DLL test/binaries/plugins/candidates/vis_w.dll

curl -L -A "Mozilla/5.0" -o /private/tmp/geiss4winamp_424c.zip \
  "https://www.geisswerks.com/geiss/file/geiss4winamp_424c.zip"
unzip -q /private/tmp/geiss4winamp_424c.zip -d /private/tmp/geiss424c-extract
cp "/private/tmp/geiss424c-extract/Program Files/Winamp/Plugins/vis_geis.dll" \
  test/binaries/plugins/candidates/

curl -L -o /private/tmp/winamp5666_full_en-us_redux.exe \
  "https://archive.org/download/winamp5666_full_en-us_redux/winamp5666_full_en-us_redux.exe"
7z e -y -o/private/tmp/winamp5666-vis /private/tmp/winamp5666_full_en-us_redux.exe \
  "Plugins/vis_avs.dll" "Plugins/vis_nsfs.dll" "Plugins/vis_milk2.dll"
cp /private/tmp/winamp5666-vis/{vis_avs.dll,vis_nsfs.dll,vis_milk2.dll} test/binaries/plugins/candidates/

curl -L -o /private/tmp/MilkDrop104e.zip \
  "https://archive.org/download/milk-drop-104e/MilkDrop104e.zip"
unzip -q /private/tmp/MilkDrop104e.zip -d /private/tmp/milkdrop104e-extract
cp /private/tmp/milkdrop104e-extract/vis_milk.dll test/binaries/plugins/candidates/

shasum -a 1 test/binaries/plugins/candidates/vis_*.dll
```

## Shareware (`shareware/`)

Downloaded to profile DirectDraw and Direct3D surfaces. Each SFX/installer extracted; game EXE pulled out.

| Binary | Source | Imports | Notes |
|--------|--------|---------|-------|
| `HOVER!/HOVER.EXE` | `https://archive.org/download/hoverwindows95/hover.zip` | WINMM+GDI+USER | Pure Win32, no DX. Early MFC-era thunking. |
| `mcm/mcm_ex/MCM.EXE` (Motocross Madness) | `https://archive.org/details/MotocrossMadnessDemo` | DDRAW, DSOUND, DINPUT, DPLAYX, d3drm | Uses `d3drm.dll` + direct IM via QI (`D3DIM` string present). |
| `aoe/aoe_ex/Empires.exe` (AoE 1 demo) | `https://archive.org/details/AgeofEmpires_1020` | DDRAW, DSOUND, DPLAYX | 2D isometric, no 3D. |
| `aoe2/aoe2_ex/EMPIRES2.EXE` (AoE II AoK demo) | `https://archive.org/details/AgeofEmpiresIITheAgeofKings_1020` | DDRAW, DSOUND, DPLAYX, MSVFW32 | 2D isometric. |
| `abe/ex/AbeDemo.exe` (Oddworld: Abe's Oddysee demo) | `https://archive.org/details/Abes_Oddysee_demo` | DDRAW, DSOUND | 2D prerendered backgrounds + sprites. |
| `rct/English/RCT.exe` (RollerCoaster Tycoon demo) | `https://archive.org/details/RollercoasterTycoonDemo` | **no DDRAW**, DSOUND, DINPUT | Chris Sawyer hand-assembly engine — pure GDI SetDIBitsToDevice path. |
| `mw3/ex/Program_Files/mech3demo.exe` (MechWarrior 3 demo) | `https://archive.org/details/Mechwarrior3Demo` | DDRAW, DSOUND, DINPUT, DPLAYX, MFC42, AVIFIL32 | DX6 IM via QI on DDraw (no d3dim.dll or d3drm link). |
| `shareware/J2swc123.exe` (Jazz Jackrabbit 2 demo) | `https://archive.org/details/JazzJackrabbit2Demo` | — | InstallShield SFX; 7z cannot unpack. Not extracted yet. |
| `dx-sdk/bin/*.exe` + `dx-sdk/foxbear/` (DirectX 5 SDK prebuilt samples) | `https://archive.org/download/ms-dx5-sdk/DirectX5SDK.iso` | DDRAW, D3DIM, DSOUND, DINPUT | Mount ISO (`hdiutil attach`) and copy `/sdk/bin/*.exe` + `/foxbear/`. D3DIM verify gate: tunnel, twist, boids, globe, bellhop, viewer, flip3dtl, wormhole. DDraw-only: ddex1-5, flip2d, palette, stretch, donut, donuts, foxbear. |

MW3 extracted via `unshield x data1.cab`. Other SFX archives extracted with `7z`.

### 2000 top-selling games demo audit

Audited 2026-08-27 after comparing the ten games in the requested reference
image with Archive.org packages and, where available, each package's bundled
license. “Available at no charge” is not treated as permission to redistribute:
only an authentic playable demo whose license permits complete unmodified
noncommercial copies qualifies for corpus distribution.

| Game | Result | Evidence |
|------|--------|----------|
| The Sims | Excluded | Archive item `sim1999demo` is a January 1999 prototype, not a public demo, and supplies no redistribution grant. |
| Who Wants to Be a Millionaire | Excluded | `millionaire-2` is a Flash-projector package with no bundled redistribution license; `who-wants-to-be-a-millionaire-freeserve-demo-1` is a 304 MB cover-disc image, not a separately licensed redistributable package. |
| RollerCoaster Tycoon | Existing local fixture, **not distribution-cleared** | `rct/English/license.txt` says it is not intended for duplication or mass distribution and prohibits distributing the CD-ROM without prior written consent. This audit does not change the existing fixture. |
| Diablo II | Already covered and distributable | `candidates/diablo-2-demo-installer/installed-extracted/license.txt` identifies the build as Shareware and grants the right to install or distribute additional copies on an unlimited number of computers, subject to the rest of the agreement. |
| Icewind Dale | Local-only candidate; excluded from redistribution | `icewind_dale_eng_demo/README.TXT` in Archive item `icewind_dale_eng_demo` says the software may not be copied or distributed electronically or otherwise. The ignored fixture and dedicated smoke test are for private local compatibility work only. |
| Sim Theme Park | Excluded | `redump-id-91256` is a noninteractive rolling-demo disc; `themeparkworldminigame` is a promotional Flash projector. Neither is a playable Win32 game demo with a redistribution grant. |
| Age of Empires II | Already covered and distributable | `aoe2/aoe2_ex/EULA.RTF` permits true and complete copies, with the EULA and notices intact, for noncommercial distribution. |
| Grand Prix 3 | Excluded | The official 118 MB demo is preserved as `GP3_DEMO.ZIP`, but its bundled Hasbro license grants personal/private use and says the product may not be copied or transferred without prior written consent. |
| Command & Conquer: Red Alert 2 | Excluded | No official demo/shareware release was found. The later XWIS multiplayer package is not a demo, and XWIS explicitly states that EA did not release Red Alert 2 as freeware. |
| Deus Ex | Desktop app since 2026-12-14 by the owner's decision (below), despite these terms | `System/license.int` inside Archive item `DeusExDemo` limits use to private/domestic use and prohibits further copies. It permits only a one-time transfer of the entire product when the sender retains no copy. The ignored fixture and dedicated smoke test are for private local compatibility work only. |

Consequently this audit adds no new *distributed* binary fixture: the two
qualifying releases (Diablo II Shareware and the Age of Empires II trial) were
already in the corpus. Icewind Dale and Deus Ex now have pinned recipes and
tests beneath the ignored local candidate pool, but their files must not be
committed, deployed, or rehosted. The remaining packages stay external
research references unless a rights holder supplies broader terms.

## SimCity 2000 Win95 Interactive Demo (`candidates/simcity-2000-demo/`)

Source: `https://archive.org/details/over-1000-games-for-windows`
File: `Over1000GamesForWindows.iso` — 719,095,808 bytes, MD5
`5ca6eb1fd39c4374e76ddad7da56d804`, SHA-1
`1509d3a5605bf5ebfee1f6119568de2c6187e565` (downloaded 2026-09-19). A 2001
shovelware compilation CD; its Win32 content is thin, but it carries ~1,160
16-bit NE binaries and a handful of 32-bit demos.

The demo lives at `STRATEGY/SCITY2K/` on the mounted image: a 16-bit
InstallShield 3 package (`SETUP.EXE`, `_INST32I.EX_`, `DATA.Z`, `SETUP.INS`).
It installs in two stages inside the emulator — the 16-bit `SETUP.EXE` unpacks
the 32-bit engine members into `C:\WINDOWS\TEMP\` and runs `_ins0432._mp`,
which writes `C:\Program Files\Maxis\SimCity 2000 Demo\` (45 data files plus
`simdemo.exe`, 4.3 MB) and the `HKCU\Software\Maxis\SimCity 2000 Win95 Demo`
key. The working tree keeps the *installed* result under
`candidates/simcity-2000-demo/installed/`;
`tools/gen-simcity2000-manifest.js` writes the browser/CLI manifest beside it,
including the registry block, because the game refuses to start without that
key ("Sim City 2000 has not been properly registered with the system") and
resolves every asset directory through its `Paths` values rather than through
its own directory. Registered as the local candidate `simcity2000_demo`; it
reaches gameplay (`node test/run.js --app=simcity2000_demo`).

**Standalone source.** The same package circulated on its own as Maxis's
demo: `https://archive.org/details/sc295dmo` ("Sim City 2000 interactive
demo", 1996), `sc295dmo.zip` MD5 `bc54d11e15498c3b470faa1f78d11fc7`. Its
setup files are byte-identical to the CD's `STRATEGY/SCITY2K/` copy (checked
2026-09-24): `DATA.Z` `ed88a4f7a24782b6bbfd2a278ef98e2a`, `SETUP.EXE`
`530160ba607047f14f2eee3bb1b62b96`, `_INST32I.EX_`
`1c156bc4e7906137528934576b5286c2`, `SETUP.INS`
`394d5c10ff254a421008431d4ef039ac`. So the installed tree is Maxis's
distribution, not something only the compilation carries.

**Terms and the publishing decision.** Neither package states redistribution
terms either way: `README.TXT` is marketing copy with Maxis's support number
and BBS. (The compilation's `LICENSE.TXT` covers the compilation, not Maxis's
game.) The demo itself is built to be handed around to sell the full game: its
own notice (`data/text_usa.dat`) reads "This is a demonstration copy of
SimCity 2000. Many features of the game have been disabled including Loading,
Saving, Scenarios, and Disasters. In addition, after 25 minutes, your city will
be consumed by disasters and after 30 minutes, you will be returned to the
startup menu. The real version of SimCity 2000 ... is available at your local
software store or directly from Maxis". On 2026-09-24 the project owner
decided to publish it on that footing, as a promotional demo, unmodified. The
deploy ships exactly the files its manifest mounts; the installed tree is still
ignored by git.

## Moorhuhn (`candidates/moorhuhn/`)

Source: `https://archive.org/details/moorhuhn_1__2_with_addins`, packages
`MH1_Retail.7z` (SHA-1 `fa7c7fd33cbdfb1d91fb34fb5e0210b16ee308e5`) and
`MH1_exe.7z` (SHA-1 `9e772e0d57210ca6c1744b4ce77dd8732f984976`), recorded in
`test/candidate-corpus/manifest.json` and the directory's
`.candidate-source.json`. The published copy is exactly two files, both dated
2000-05-02: `Moorhuhn.exe` (282,624 bytes, MD5
`fd2fc430dda49dac7b8a4a027cdd2f33`) and `MOORHUHN.DAT` (2,405,699 bytes, MD5
`331b638f478917a3b766758ff18f2565`), the pair the registry's
`.wine-assembly-browser.json` mounts.

**Terms and the publishing decision.** Die Original Moorhuhn Jagd was made by
Art Department/Phenomedia in 1999 as a Johnnie Walker promotion and given away
free; it spread by being copied, which was the point of it. Its files state no
redistribution terms either way. On 2026-09-28 the project owner decided to
publish it on the desktop on that footing, unmodified. Only these two files
ship; Moorhuhn 2, Winter-Edition, 3, Tennis, the puzzles, the Best Of extras and
Gallinelle remain local-only candidates, and the files are still ignored by
git.

## Command & Conquer: Red Alert demo (`win98-games-a-d/CnC-Red Alert Demo-SW/`)

From the Win98 Games A-D archive above. Westwood's 1997 Win95 demo, v1.19:
the CD's `INSTALL\` directory is the game and runs without an installer.
`RA95.EXE` SHA-256
`52d282523555cba978a1d90ec739abb5035fdb32e5bc1f63e8225914599f2580`. The app
`red_alert_95_demo` mounts the files its `.wine-assembly-browser.json` names.

**Terms and the publishing decision.** Westwood gave the demo away free on
magazine CDs and online; its `README.WRI` carries only a copyright line and
states no redistribution terms either way. On 2026-11-24 the project owner
decided to publish it on the desktop on that footing, unmodified. The files
are still ignored by git.

## Hexen II demo (`candidates/hexen-2-demo/`)

Source: archive.org `win-98-games-e-j.-7z`, member
`Win98_Games-E-J.7z/Hexen2 demo-SW-OpenGL.exe` (15,334,912 bytes, SHA-1
`dcb5ab7c…`), a collector's WinZip SFX holding Raven/Activision's 1997 demo
1.11 installer plus an installed tree; details in
`docs/re-notes/hexen2-demo.md` and the directory's `.candidate-source.json`.
The published copy is exactly the 14 files `installed/` lists in
`.wine-assembly-browser.json`, unmodified, among them `data1/pak0.pak`
(SHA-1 `a8cfd8790819c47998141adb97c14d1680cf8738`), `glh2.exe` (SHA-1
`0b0a9fbb307070a11f4926381075f20f8246f07f`) and the bundled
`HEXEN II SUBLICENSE.doc`, which ships beside them.

**Terms and the publishing decision.** That sublicence is Activision's: personal
use of one copy, no copies, distribution or reverse engineering. On
2026-11-13 the project owner decided to publish the demo on the desktop
anyway, as a promotional demo, knowing those terms and that the deploy API
cannot delete an uploaded file. The reverse-engineering clause still binds
this tree: debug Hexen II from traces and runtime behaviour only. The
installer and `sources/` stay local, and the files are still ignored by git.

**Buy the full game.** Hexen II is sold on
[GOG](https://www.gog.com/en/game/hexen_ii) (with the Portal of Praevus
mission pack) and [Steam](https://store.steampowered.com/app/9060/); the
compat page
(`tools/site-compat.json`, slug `hexen-ii`) links both.

## Spelunky Classic v1.1 (`candidates/spelunky-classic/`)

Source: the official page `https://spelunkyworld.com/original.html` links
`http://www.derekyu.com/games/spelunky_1_1.zip`, Derek Yu's own host, fetched
2026-11-24 as `spelunky_1_1.zip` (10,012,564 bytes, SHA-256
`572f0a1976e76ebbd295daae651b8b6f00c6b9cf960d3e1c2cc57128d6437727`, SHA-1
`a37e92bfbebff5a55531f42f023d28693325f1ec`; `spelunky_1_1.zip.sha256` sits
beside it). `extracted/` is its unzip (77 files, 13,837,405 bytes):
`Spelunky.exe` (Game Maker 8 runner with the game appended, SHA-256
`56b913745d3507104ed851b46d1da1670c8474bc8a85dd576c1f0d1fbb907aa5`), its audio
extension `supersound.dll` (SHA-256
`6b58ed998f71dd4b705c357f453607b93b00c157bcb27a826e0c2571655d2007`),
`config.exe`, the `*.cfg` files, `sound/`, `levels/`, `readme.txt` and the
licence `COPYING.txt`. The licence is also kept as fetched from
`https://www.spelunkyworld.com/files/COPYING.txt` (the same v1.1b text with LF
line endings). App id `spelunky_classic`, local-only
(`LOCAL_CANDIDATE_APPS`); the registry mounts the tree through
`extracted/.wine-assembly-browser.json`. Details in
`docs/re-notes/spelunky-classic.md`.

**Terms.** The bundled Spelunky User License v1.1b (Copyright (c) 2008, 2009
Derek Yu and Mossmouth, LLC, dated 2009-12-25) lets anyone "modify and
redistribute the Game and its Source Code" on four conditions: the licence and
copyright notices stay intact; Covered Works are not sold; an appropriate
copyright notice is displayed "somewhere in the beginning" of the work and in
accompanying documentation; and a modified version must not be presented as
unmodified or official. Free public hosting of the unmodified tree fits those
terms if `COPYING.txt` ships with it, nothing about it is paid for, and the
app page shows the Derek Yu / Mossmouth copyright line. The owner put it
on the desktop on 2026-12-14, then postponed it the same day (see "Desktop
publish decisions 2026-12-14" below), and had it prepared for release on
2027-01-01; `COPYING.txt` is in its manifest and ships with it. The files stay ignored by git.

## Spelunky Classic HD 1.1.7 (`candidates/spelunky-classic-hd/`)

Source: yancharkin's release page `https://yancharkin.itch.io/spelunky-classic-hd`,
which points at the GitHub release asset
`https://github.com/yancharkin/SpelunkyClassicHD/releases/download/1.1.7/spelunky_classic_hd-windows.zip`,
fetched 2026-11-24 and kept as `spelunky_classic_hd-1.1.7-windows.zip`
(63,544,008 bytes, SHA-256
`bcf3bfe7fe236e1b59982d1b4ef7dfbfe6a0ccb134503d7b6c7191eb589c2ed0`;
`SHA256SUMS` sits beside it). 1.1.7 is the last 32-bit Windows build; the
1.2.2 x86-64 zip beside it is not used. `extracted-1.1.7/` is its unzip (81
files): `SpelunkyClassicHD.exe` (GameMaker:Studio 1.4 runner, SHA-256
`7b96f134a88702bb876518190ec7fa512076ac0443043381bcc1ec3677f3752e`),
`data.win` (the game, SHA-256
`00dc8b67a6654500bdd963706aa3c7181452588a28f5da62207ee9bd349f8773`),
`options.ini`, `spelunky.ini`, `locale/`, and the `D3DX9_43.dll` the zip
itself ships (byte-identical to Microsoft's June 2010 redist copy below).
One file is added: `D3DCompiler_43.dll` from that redist. The game's licence
is not in the zip; `LICENSE.repo.txt` is the repository's `LICENSE` as
fetched. App id `spelunky_classic_hd`, local-only (`LOCAL_CANDIDATE_APPS`),
mounted through `extracted-1.1.7/.wine-assembly-browser.json`. Details in
`docs/re-notes/spelunky-classic-hd.md`.

**Terms.** The repository is under the same Spelunky User License v1.1b as
Spelunky Classic (Copyright (c) 2008, 2009 Derek Yu and Mossmouth, LLC), and
this remake is a Covered Work under it: non-commercial redistribution is
allowed if the licence and copyright notices stay intact, nothing is sold, a
copyright notice is shown at the start of the work and in its documentation
(the title screen shows "V1.1 COPYRIGHT 2008, 2009 MOSSMOUTH, LLC"), and it is presented
as a mod, not the official game. Free public hosting fits those terms only
with `LICENSE.repo.txt` shipped in the mounted tree (the zip omits it), the
app page naming it as yancharkin's unofficial remake, and the Derek Yu /
Mossmouth copyright line shown. The bundled fonts under `locale/fonts/` carry
their own `license.txt` files, which ship unchanged with them. The two
Microsoft DLLs are covered by the redist terms in the next section.
Publishing remains the project owner's decision; until then the files are
ignored by git and the app stays local-only.

## Cave Story, English (`candidates/cave-story-en/`, local only)

Source: cavestory.org's download page
`https://www.cavestory.org/download/cave-story.php` ("English translation by
Aeon Genesis (pre-patched)") links
`https://www.cavestory.org/downloads/cavestoryen.zip`, fetched 2026-12-14
(1,136,575 bytes, SHA-256
`aa87fa30bee9b4980640c7e104791354e0f1f6411ee0d45a70af70046aa0685f`, SHA-1
`aa9aca14e95914acc9799b651b5f5bd21847edb1`). Reproduce with
`node tools/fetch-candidate-corpus.js --id=cave-story-en`, which pins the
SHA-1 in `test/candidate-corpus/manifest.json`, unzips the stored archive
(442 entries, 4,517,009 bytes) and writes
`.wine-assembly-browser.json` for its `CaveStory/` tree. That tree is Pixel's
1.0.0.6 engine with the Aeon Genesis English scripts and graphics:
`Doukutsu.exe` (1,478,656 bytes, dated 2005-06-27, SHA-256
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`; the
Japanese `cave-story` exe is
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`),
`DoConfig.exe` (SHA-256
`03f3c73a36920e8148a7d683f2f9ef0e5d6a14f32ab6ec59446919228012324f`, never
run), `OrgView.exe` (SHA-256
`07bbca123dcb5ea5a32437ec87d291016de8894c07a27830f713cc8b9cecbf9f`, never
run), a `Config.dat` that selects Courier New, `data/`, the English
`Manual/` and `Readme.txt`. App id `cave_story_en`, local-only
(`LOCAL_CANDIDATE_APPS`). Details in
`docs/re-notes/cave-story-english-20261214.md`.

**Terms.** Cave Story (Doukutsu Monogatari, (C) Studio Pixel 2004) is
freeware; the bundled `Readme.txt` says "This program is freeware" and names
both Studio Pixel and Aeon Genesis. Aeon Genesis distributes its translation
patch for free with no written licence, and cavestory.org hosts the
pre-patched build. Neither grants an explicit redistribution right.
Publishing it (adding it to `DESKTOP_APPS` or to the deploy allow-lists in
`tools/deploy-berrry.js`) is the owner's decision; until then the files stay
ignored by git and the app stays local-only.

## Elasto Mania 1.11a shareware (`candidates/elasto-mania-sw/`, published 2026-12-14)

Source: Moposite (long-running Elma fan site), page
`https://moposite.com/info_games_elma.php`, file
`https://moposite.com/programs/elma111a_share.exe`, fetched 2026-12-14:
1,148,755 bytes (the page's "1122 kB"), SHA-256
`b52e556edb828a2edb1e28a0b6526c15013c970804fd0b00f1d6ced899b43a78`, SHA-1
`87662bc3d60e4200ceaf7aae249d1c343f4b83c9`. The official elastomania.com
does not host the Elma 1 shareware. It is a Wise (WiseMain) installer; it was
never run natively. `node tools/fetch-candidate-corpus.js --id=elasto-mania-sw`
downloads it and `tools/wise-extract.js` inflates its CRC-checked streams
(byte-identical to REWise 0.4.0 `-x`), writing the twelve `%MAINDIR%`
files, each SHA-256 pinned in `test/candidate-corpus/manifest.json`, unchanged
into `Elma/` plus the empty `Rec/` the script creates. Not installed: the
uninstaller, `INSTALL.LOG`, the license screen text (kept in the installer).
`Elma.exe` 348,160 bytes, SHA-256
`6781a4e1af27760086ae3e5b1e8e689824694483c715b51b3e5335c905d44737`;
`Elma.res` 995,516 bytes, SHA-256
`f25c0f8ff5f51e8b7b3ad0284eed275a9213d35cedee1787f1c60906dfb22e2b`; files
dated 2000-10-20. Levels: `File_id.diz` says "18 levels are included"
(internal, in `Elma.res`), plus external `Lev/Tutor1.lev` and
`Lev/Tutor2.lev`; the registered version adds 34 more and the full editor.
App id `elasto_mania_sw` (`DESKTOP_APPS` since 2026-12-14). Notes:
`docs/re-notes/elasto-mania.md`.

**Terms.** `Readme.txt`: "Elasto Mania is distributed as Shareware. You are
welcome to distribute this game freely, give it to your friends or upload it
to the Internet as long as you don't change it in any way. If you like Elasto
Mania and continue to use it, please register the game with me."
`Vendor.doc`: "Elasto Mania is distributed as Shareware. You are welcome to
distribute this game through any distribution channel (you can put it onto
the Internet or a CD ROM for example) as long as you don't change it."
Moposite's Availability section: "The shareware version is freely
distributable, though if you want to distribute it, you must include all the
files in the right-named ZIP file and not touch the file names." The author's
texts permit unchanged redistribution; Moposite's "ZIP" wording is the fan
site's, not the author's (the shareware ships as this installer). The
installer's license screen (Balazs Rozsa) adds "No portion of this software
may be disassembled, reverse engineered, decompiled, modified or altered" and
an as-is disclaimer; it says nothing about redistribution. Publishing (adding
it to `DESKTOP_APPS` or the deploy allow-lists) is the owner's decision.
## Elasto Mania II shareware 1.01 (`candidates/elasto-mania-2-sw/`, local only)

Source: the developer's own site, `https://elastomania.com/` ("You can try
the old Shareware version here"), which links
`https://elastomania.com/files/elastomania_ii_shareware_v101.exe`, fetched
2026-12-14 (3,003,925 bytes, SHA-256
`85837883260ca9ad685593d96523e77a3a8325a874f399543e6084e29a43e608`, SHA-1
`73ea47de8ec37602510952ef02dff0994d10450b`). It is a Wise Installation
Wizard (Wise32 "WiseMain") self-extractor; it was never run natively.
`node tools/fetch-candidate-corpus.js --id=elasto-mania-2-sw` downloads it
(SHA-1 pinned in `test/candidate-corpus/manifest.json`) and unpacks it with
`tools/wise-extract.js` (every stream CRC-32 checked; payload streams 12-18
pinned by index and SHA-256, names as the install script's `%MAINDIR%\...`
records give them) into `installed/MAINDIR/`, unchanged:

| File | Bytes | SHA-256 |
|---|---|---|
| `Elasto_Mania_II_shareware.exe` | 528,384 | `9d86614c018bc24f8e59f78e7188e8dd9b9e605f5b0945f62904d13935d9e3e6` |
| `default.mif` | 13,237,685 | `f7978a68dad70324d190989041c00386dd2a7ca81b5cdeb3c4fb3a3fa5736258` |
| `readme.rtf` | 6,273 | `92202ae0ccd7ca0f71661da84657ba62a0454d4b79bb36d46f711a7a9611aaa4` |
| `elma.ico` | 766 | `c951406c0c7d8473e97f328aa496072db4be981add8a55cebb72ab065702cd7f` |
| `MovingObjects.pdf` | 162,464 | `5a5149217fa60e516751d7ee773631e75f3038e7b8a44c2010a12c70556df693` |
| `PolygonStyles.pdf` | 70,482 | `4d3b54cdccffb5fdc16ee878c057c62558ec5049f31eb5a985950a26c46a0a84` |
| `WhereAreTheFiles.pdf` | 29,687 | `616995725673956a32368515285e9021cd95c66e59c67665a0fa586c21c08629` |

The installer's own streams (wizard bitmap, script, Wise DLLs, `UNWISE.EXE`)
are not written. App id `elasto_mania_2_sw`,
local-only (`LOCAL_CANDIDATE_APPS`). Details in
`docs/re-notes/elasto-mania-2-shareware.md`.

**Terms.** `readme.rtf` ("Shareware version 1.01", "Copyright (c)
2000-2017 Balazs Rozsa."), under "Try before you buy", verbatim:

> Elasto Mania II is distributed as Shareware. You are welcome to distribute
> this game freely, give it to your friends or upload it to the Internet as
> long as you don't change it in any way. If you like Elasto Mania II and
> continue to use it, please register the game with me.

The executable carries the same grant in its own text ("You are welcome to
distribute this game freely, give it to your friends or upload it to the
Internet as long as you do not change it in any way."). The installer's stock
Wise welcome page also shows the generic template warning "WARNING: This
program is protected by copyright law and international treaties.
Unauthorized reproduction or distribution of this program, or any portion of
it, may result in severe civil and criminal penalties, and will be prosecuted
to the maximum extent possible under law." The grant covers the game
unchanged; whether serving the unpacked files (rather than the installer) is
"unchanged" is for the owner to judge. Publishing it (adding it to
`DESKTOP_APPS` or to the deploy allow-lists in `tools/deploy-berrry.js`) is
the owner's decision; until then the files stay ignored by git and the app
stays local-only.

## Desktop publish decisions 2026-12-14

The owner moved the seven games the 2026-12-14 M1 Chrome Threads fps sweep
found ready (>= 30 fps at full game speed,
`scratch/runs/20261214T2040Z-fps-sweep/result.json`) onto the public desktop,
then the same day released only Elasto Mania and postponed the other six:
they are back in `LOCAL_CANDIDATE_APPS` and their payload roots are not in
`tools/deploy-berrry.js` `PUBLISHABLE_OUTSIDE_BINARIES` until the owner
releases them. For the shipped game only the files its registry entry mounts
ship (`test/test-deploy-ready-games-20261214.js`). The files stay ignored by git.

| App id | Payload root | Status | Terms |
|---|---|---|---|
| `captain_claw_demo` | `candidates/captain-claw-demo/installed/` | Postponed by the owner 2026-12-14 | Monolith's promotional demo; publishing it is the owner's decision. |
| `spelunky_classic` | `candidates/spelunky-classic/extracted/` | Postponed by the owner 2026-12-14; release prepared 2027-01-01 | Spelunky User License v1.1b (above): free non-commercial redistribution with `COPYING.txt`, which ships. |
| `elasto_mania_sw` | `candidates/elasto-mania-sw/` | Published 2026-12-14 | The 1.11a shareware (section above): its `Readme.txt` lets anyone distribute it unchanged. It replaced the registered 1.0 (`elasto_mania`, archive.org `elmav10`, no redistribution right) on the desktop by the owner's decision 2026-12-14; the registered build stays a local fixture and never ships. |
| `cave_story` | `candidates/cave-story/` | Postponed by the owner 2026-12-14 | Pixel's freeware (archive.org `CaveStory`, `dou_1006.zip`); publishing it is the owner's decision. |
| `icy_tower` | `candidates/icy-tower/installed/` | Postponed by the owner 2026-12-14 | Free Lunch Design freeware; its installed readme encourages distribution. |
| `deus_ex_demo` | `candidates/deus-ex-demo/installed/` | Postponed by the owner 2026-12-14 | Its `license.int` permits private use only and grants no redistribution right (the Deus Ex row above); publishing it anyway is the owner's decision. |
| `little_fighter_2` | `candidates/little-fighter-2-installer/installed/` | Postponed by the owner 2026-12-14 | Freeware with no explicit redistribution licence (`docs/re-notes/little-fighter-2.md`); publishing it is the owner's decision. |

## DirectX End-User Runtimes, June 2010 (`candidates/directx-jun2010/`)

Source: Microsoft's
`https://download.microsoft.com/download/8/4/A/84A35BF1-DAFE-4AE8-82AF-AD2AE20B6B14/directx_Jun2010_redist.exe`,
fetched 2026-11-24 (100,275,120 bytes, SHA-256
`053f76dcbb28802e23341b6a787e3b0791c0fa5c8d4d011b1044172dbf89c73b`). That is
the file as Microsoft serves it now, re-signed, and matches the hashes
Chocolatey, npackd and Winetricks pin; the SHA-1 `f8f1217f…` quoted in 2010
belongs to the original signing. `redist/` is `7z x` of it; `x86/` is
`cabextract` of `Jun2010_d3dx9_43_x86.cab` and
`Jun2010_D3DCompiler_43_x86.cab`: `d3dx9_43.dll` (SHA-256
`0b28546be22c71834501f7d7185ede5d79742457331c7ee09efc14490dd64f5f`) and
`D3DCompiler_43.dll` (SHA-256
`2f23182ec6f4889397ac4bf03d62536136c5bdba825c7d2c4ef08c827f3a8a1c`).
These go beside the application that needs them through its manifest, never
into the shared `dlls/` directory.

**Terms.** The DirectX SDK redistributable licence lets a developer
distribute these files only as part of, and with, their own application, not
on their own. For public hosting that means the DLLs may be served only
inside a published app's own tree (as Spelunky Classic HD's zip already does
with `D3DX9_43.dll`), never as a standalone download or a shared runtime
directory, and the redist installer itself stays local. The files are
ignored by git.

## Rude Awakening, AGS 2.70 (`candidates/ags-rude-awakening/`)

Source: `https://archive.org/details/rude-awakening` (collection
`adventuregamestudio`; creator Randy Davis, dated 2006-01-06, linking AGS
database game 669), fetched 2026-11-24 as `download/rude-awakening.zip`
(661,196 bytes, SHA-1 `26290041cbf3de19245cebb9b0ff6bfe7d4bd4dc` as the item
lists it, SHA-256
`c3415ab82a4dd32d94fa9fc453304f88e167fa5513f066c2df1734c9e2b0b889`).
`extracted/` is its unzip: `RudeAwakening.exe` (8,038,257 bytes, UPX-packed
AGS 2.70.864 runtime with the game appended, SHA-256
`5c5012f3ddf3aec6fdc7a955a046df383f9ffa0671d61651dee2b03e384a470f`),
`acsetup.cfg` (SHA-256
`77da719284262797dc1e9c5d0ed52468880fbadaf1c1155f965ca403480f002b`),
`winsetup.exe` (SHA-256
`0676fd06ab9f4648bd8e250490f01a096e882bc0fa12a44a020ea07abf56ce57`) and
`Read Me.txt` (SHA-256
`c551e2bc649b603416d10725e484569bddbcb85a1b0987ed4d40ed17f0086f2a`);
`extracted/.wine-assembly-browser.json` is generated by
`tools/gen-tree-manifest.js`. App id `rude_awakening_ags`, local-only.
Notes: `docs/re-notes/rude-awakening-ags.md`.

**Terms.** None stated: the readme names the author and AGS 2.7 and points
to his site for "more of my games"; the item carries no licence field. It is a
free AGS community release. Treat it as local benchmarking material only
until a licence is found.

## SimCity 2001, VB6 p-code (`candidates/vb-simcity2001/`)

Source: `https://archive.org/details/sim2001` (collection `classicpcgames`,
item licence field `freeware`, year 2000, no author named; "Made in Visual
Basic 6.0"), fetched 2026-11-24 as `download/sim2001.zip` (1,475,580 bytes,
SHA-1 `2f128b0fb213094769da0db044db6f2885303471` as the item lists it,
SHA-256 `56266e32238b015ee3d18e6ff9041b525ab1c06dfd21b59becd9d536799f67a8`).
`extracted/` is its unzip (VB6 Package & Deployment setup): `setup.exe`
(`978123c86b1cbc981770fbd8bdfc58ef4030f8d9b3adf06b71b928cc0394c073`),
`SETUP.LST` (`d627a2f8bac14014315c5d4e262871a309ec8dd9c86b0b78705ef6ea316714e4`),
`simcity2001.CAB` (`07fa2a83e7224cae1770077e6068f622bdd3d4f0d4e825340c543d11b63b22fc`)
and `readme.txt` (`3c73c2e3c1900e2b2deadc1a6d7439137c89f142cb519169eed3c9b7f5eb1940`).
`installed/` is the CAB
expanded with 7-Zip on the host instead of running the installer:
`simcity2001.exe` (180,224 bytes, SHA-256
`37267d0d8dab7b889620914ee5ffd4e08047e031c2556c16e4a2a618fc201fe3`; imports
`ProcCallEngine`/`MethCallEngine` and a single `__vba*` function, so it is
p-code) and the runtime the CAB ships, `MSVBVM60.DLL` 6.00.8268 (SHA-256
`e043c59c66ba2dc549bf5ac104c70279ec05931d531de2971458eab91871f7b6`), which
the app entry loads, plus these unused files (SHA-256):
`ASYCFILT.DLL` `de83c9d9203050b40c098e4143ef8f577aa90016c7a64d4f2931b57a4c43e566`,
`COMCAT.DLL` `96d04cdfaf4f4d7b8722b139a15074975d4c244302f78034b7be65df1a92fd03`,
`OLEAUT32.DLL` `0f6b0455d3bf568729781cea10bfa67d3417536b35609a0ce7b4b9d2e4e5fcbf`,
`OLEPRO32.DLL` `789c3c45eda1749bd939f4a96616e1e9ef1b7dcc62a2889f65088954c64d0938`,
`STDOLE2.TLB` `6ea525bface5467c1045c3708f339a4b92a3a273f70656e061c7f7322c56d667`,
`VB6STKIT.DLL` `85546690351f6c2f5e37dd2026ec4b9c7d0440bdd7e87933c624ed71fd0bc33f`,
`SETUP1.EXE` `6a15b76e1526e1fd6ebaecacc59c3e954d0feb0b566c81538ea6dad2edcffe16`,
`ST6UNST.EXE` `7e60c894a8cead6880fd3ed040504d02304a0b961304e40741340e31f5fa973d`. App id `simcity_2001_vb`, local-only. Notes:
`docs/re-notes/simcity-2001-vb.md`.

**Terms.** Only archive.org's `freeware` label; the package names no author
and has no licence text. The Microsoft runtime files carry the VB6
redistribution terms (redistributable only with an application). Local
benchmarking material; not for public hosting.

## Age of Empires trial (`shareware/aoe/aoe_ex/`)

Source: `https://archive.org/details/AgeofEmpires_1020` (the Shareware table
above). `MSAoE.exe` (24,786,864 bytes, SHA-1
`ccd19bd57e7070ffe7c0b20ed9265d680fbe36c7`) is Microsoft's 1997 trial
package; `aoe_ex/` is its extraction: 129 files, `Empires.exe` SHA-1
`8bf5b2f7d480f01974670e22ccaf6f40828d58c9`. The game calls itself the trial
version: Random Map, Death Match and Scenario are locked, the campaign plays.

**Terms.** The bundled `eula.txt` (SHA-1
`31ff6b99eb9ea7be4de6c39b1550f5c2a54169ba`) grants unlimited reproduction and
distribution provided each copy is true and complete with its copyright and
trademark notices, is accompanied by the EULA, and is not distributed for
commercial purposes. The `aoe1` registry entry mounts every file of `aoe_ex/`
(the exe plus all 128 `aoe1Files`, `eula.txt` among them), so a deploy of the
desktop entry (2026-11-15 preparation) ships the complete, unmodified trial
with its EULA; `test/test-deploy-aoe1-assets.js` holds that. `MSAoE.exe`
itself stays local. The EULA's reverse-engineering clause applies as for the
other Microsoft packages here.

## Motocross Madness trial (`shareware/mcm/mcm_ex/`)

Source: `https://archive.org/details/MotocrossMadnessDemo` (the Shareware table
above). `msmcm.exe` (19,928,112 bytes) is Microsoft's 1998 trial package;
`mcm_ex/` is its extraction: 311 files, `MCM.EXE` SHA-1
`c3c516082e44887c47d39c7d3cf3eb6b7cb3cc13`. It has one stunt quarry
(T-rific) and one national track (Sky Lane); Baja and Supercross are locked.

**Terms.** The bundled `EULA.TXT` (SHA-1
`6e74056c1fc04c197c80eb271f5907a4b52cf24d`) permits reproducing and distributing
copies provided each is true and complete with its copyright and trademark
notices, is accompanied by the EULA, and is not distributed for commercial
purposes. The `mcm` registry entry mounts every file of `mcm_ex/`, so a deploy
of the desktop entry (2026-12-19 preparation, owner request) ships the complete,
unmodified trial; `test/test-deploy-mcm-assets.js` holds that. `msmcm.exe`
itself stays local. The EULA's reverse-engineering clause applies as for the
other Microsoft packages here.

## Candidate corpus (`candidates/`)

The optional CLI-only candidate pool is described by
`test/candidate-corpus/manifest.json`. That manifest is the authoritative
provenance record: it pins each recoverable package URL and SHA-1, records the
upstream or Internet Archive item page, and identifies the expected PE32/i386
executable. `tools/fetch-candidate-corpus.js` recreates the ignored local
fixtures beneath `test/binaries/candidates/`.

These candidates are deliberately absent from the main CLI/browser test
matrices. Entries without pinned packages remain manual, and Archive
availability does not grant redistribution rights; proprietary shareware and
freeware are local research fixtures only.

## Top-level binaries

| Binary | Notes |
|--------|-------|
| notepad.exe | Windows Notepad |
| calc.exe | Windows Calculator |
| mspaint.exe | MS Paint (Win98) |
| nt/mspaint.exe | MS Paint (NT) |

## Windows 98 Help viewer reference

The authentic Windows 98 Second Edition Help viewer is an optional, ignored
reference fixture at `test/binaries/help/winhlp32.exe`. It is used by
`test/test-winhelp-reference.js` with the tracked `notepad.hlp` beside it.

- Source: `https://archive.org/details/en_win98se_oem.iso`
- ISO file: `en_win98se_oem.iso`
- Cabinet member: `WIN98/WIN98_47.CAB` → `WINHLP32.EXE`
- Size: 319,488 bytes
- SHA-256: `d18e766a5dec37a21775eb1933b67fd211e82cd4f8f83ca0824d9d443838fb0a`

The binary is not committed. Recover it by extracting the ISO and cabinet,
then copy it to the path above. The reference test skips cleanly when absent.

## Control panel applets

Extracted locally from `scratch/win98se.iso` (Windows 98 SE), which ships them
inside the multi-part `win98/*.CAB` set. Any part lists the whole set's
directory, and cabextract follows the chain as long as every part is in one
directory:

```
7z e scratch/win98se.iso -oscratch/win98cabs 'win98/*.CAB'
cabextract -F 'mmsys.cpl' -d test/binaries/dlls scratch/win98cabs/BASE4.CAB
```

| File | Why |
|------|-----|
| mmsys.cpl | Sound Recorder's Edit > Audio Properties does `LoadLibrary("MMSYS.CPL")` then `GetProcAddress("ShowMMCPLPropertySheet")` (ordinal 5). Without it the app probes, fails and silently gives up. |

## Tracker module fixture

**`devhell1.xm`** — used by the `winamp_mod` app entry, which points Winamp at
`in_mod.dll` (the Mikamp/MikMod module decoder) instead of `in_mp3.dll`.

Source: `https://opengameart.org/content/2-creepy-background-songs` — "2 creepy
background songs" by **sauer2**, released **CC0 1.0** (public domain
dedication), downloaded as `modules_0.zip`. The archive holds two MilkyTracker
XM modules; `devhell1.xm` is the larger (8765 bytes, XM 1.04, 8 channels,
6 patterns, 4 instruments, 6 orders). CC0 imposes no attribution requirement,
so it can be redistributed with the fixture pool without conditions.

```bash
curl -sL -o /tmp/modules_0.zip https://opengameart.org/sites/default/files/modules_0.zip
unzip -o -d /tmp/modules /tmp/modules_0.zip
cp /tmp/modules/devhell1.xm binaries/devhell1.xm
```

## Demoscene

**Heaven Seven (final Windows build)** — Exceed's winning 64K intro from
Mekka & Symposium 2000. The web launcher uses `HEAVEN7W.EXE`; the archive also
contains a DOS build and the original release notes.

- Source: `https://archive.scene.org/pub/parties/2000/mekkasymposium00/in64/h7-final.zip`
- Archive size: 172,380 bytes
- Archive SHA-256: `c3904ff7172d767ca68f08d4f562dc523e025c7cbdb957f85dc95138ae054b10`
- `HEAVEN7W.EXE` size: 65,536 bytes
- `HEAVEN7W.EXE` SHA-256: `3171d7bbe7faf70d5f3a6f6e24292e33a5007316156734a63b42cdf2f8805453`
- Destination: `demoscene/heaven-seven/HEAVEN7W.EXE`

```bash
curl -fL -o /tmp/h7-final.zip \
  https://archive.scene.org/pub/parties/2000/mekkasymposium00/in64/h7-final.zip
unzip -j /tmp/h7-final.zip HEAVEN7W.EXE -d binaries/demoscene/heaven-seven
```

**Cashcow** — Aardbei's Windows 64K intro, placed fourth at DreamHack 1999.
The launcher passes the release's documented `w` switch for windowed 512x384
output. The group archive also contains its original notes and batch files.

- Source: `https://archive.scene.org/pub/demos/groups/aardbei/aardbei_cashcow.zip`
- Archive size: 83,365 bytes
- Archive SHA-256: `696e90198573d13050548760ebcbe0c808e6d55be2ffabd50d525785bc432246`
- `cashcow.exe` size: 81,899 bytes
- `cashcow.exe` SHA-256: `4c77dabf9bce091b16df267bfc230f0d9b063da1b23b77148348b20d4c151ea2`
- Destination: `demoscene/cashcow/CASHCOW.EXE`

```bash
curl -fL -o /tmp/aardbei_cashcow.zip \
  https://archive.scene.org/pub/demos/groups/aardbei/aardbei_cashcow.zip
unzip -j /tmp/aardbei_cashcow.zip cashcow.exe -d binaries/demoscene/cashcow
mv binaries/demoscene/cashcow/cashcow.exe binaries/demoscene/cashcow/CASHCOW.EXE
```

**Bakkslide 7 (Win32 port)** — Hellcore & Omnicolour's 2003 Windows port of
their first-place Takeover 1999 64K intro. Its setup dialog exposes fullscreen,
4:3-window, wide-window, and MMX-transfer choices; the launcher starts its
working 4:3-window MMX-transfer path automatically.

- Source: `https://archive.scene.org/pub/parties/1999/takeover99/in64/bakkslide7_win32.zip`
- Archive size: 95,227 bytes
- Archive SHA-256: `9b1d861588d1be3a20c5243d8cf19c10d7225e31a12dca373ae8d8f43b6ffe48`
- `bakkslide7_win32.exe` size: 95,744 bytes
- `bakkslide7_win32.exe` SHA-256: `4b7303a5e94728d5f1ad8cb6e6d5dddfb105eb33a14bec556a6d1a4758ebf4b9`
- Destination: `demoscene/bakkslide7/BAKKSLIDE7.EXE`

```bash
curl -fL -o /tmp/bakkslide7-win32.zip \
  https://archive.scene.org/pub/parties/1999/takeover99/in64/bakkslide7_win32.zip
unzip -j /tmp/bakkslide7-win32.zip bakkslide7_win32.exe -d binaries/demoscene/bakkslide7
mv binaries/demoscene/bakkslide7/bakkslide7_win32.exe binaries/demoscene/bakkslide7/BAKKSLIDE7.EXE
```

**Please the Cookie Thing (PTCT)** — Aardbei's OpenGL 64K intro from Mekka &
Symposium 2000. The launcher accepts the intro's default resolution chooser
and runs its Win9x-era fixed-function OpenGL path.

- Source: `https://archive.scene.org/pub/demos/groups/aardbei/aardbei_ptct.zip`
- Archive size: 74,381 bytes
- Archive SHA-256: `da7e6749087d134784339227f622a0f0ba9750fbc436a68c83235d96e7176602`
- `PTCT.exe` size: 74,752 bytes
- `PTCT.exe` SHA-256: `89028685eb2968dcc9a9dd6b7941e4fad47a70e505820dc1be350a0d30526cc4`
- Destination: `demoscene/ptct/PTCT.exe`

```bash
curl -fL -o /tmp/aardbei_ptct.zip \
  https://archive.scene.org/pub/demos/groups/aardbei/aardbei_ptct.zip
unzip -j /tmp/aardbei_ptct.zip PTCT.exe -d binaries/demoscene/ptct
```

## Free editions of Visual Basic and Delphi (32-bit)

Vendor-sanctioned free editions, under `candidates/` (gitignored). Fetched 2026-09-22;
SHA-1s match the Internet Archive metadata.

| Dir | Edition | Source item / file | SHA-1 |
|---|---|---|---|
| `vb5-cce/` | VB 5.0 Control Creation Edition (free download, builds OCX only) | `vb5ccein` / `vb5ccein.exe` | `afaf3e9a0234f08e51fd234e10037c62c6b80f34` |
| `vb6-working-model/cd/` | VB 6.0 Working Model (book CD, no EXE compile) | `visual-basic-6-working-model-edition` / `VB6_WME.zip` | `61cd4e43754ebb7137e287604644005ce611680d` |
| `delphi6-personal/cd/` | Delphi 6 Personal, from Czech *Computer* 23/2001 cover CD | `computer200123cd` / `Computer_2001-23_cd.bin` | `94e0d3b6e236fdd3ebaa48221fb87668140b7c68` |
| `delphi7-personal/cd/` | Delphi 7 Personal, from UK *PCW* Jan 2003 cover CD | `personal-computer-world-2003-01` / `PCWJAN03.iso` | `42ff4e29952141c77f6b827cdfc10237bd9d09e0` |

Do **not** use `VB6_WME_TO_FULL.reg` from the same VB6 item — it converts the
Working Model into the retail product. Both Delphi editions require a serial and
authorization key from Borland's (defunct) free registration; neither disc prints one.

The Delphi 6 disc is a raw MODE1/2352 image; convert and extract with:

```bash
node tools/cue-bin-to-iso.js downloads/Computer_2001-23_cd.cue
7z x -o'test/binaries/candidates/delphi6-personal/cd' downloads/Computer_2001-23_cd.iso 'Delphi 6 Personal Edition'
7z x -o'test/binaries/candidates/delphi7-personal/cd' downloads/PCWJAN03.iso software/delphi7personal
unzip -d test/binaries/candidates/vb6-working-model/cd downloads/VB6_WME.zip
```

## Dungeons of Dredmor Steam beta (local only)

Community-uploaded Windows Steam2 depot 98811 revision 8, dated 2011-12-27 by the uploader; not a verified demo or redistribution grant. [Archive item](https://archive.org/details/dungeons-of-dredmor-beta-98811-steam2-builds), [exact 147,086,215-byte package](https://archive.org/download/dungeons-of-dredmor-beta-98811-steam2-builds/98811_8.7z). SHA-1: 7b32f7689a7ab31e48fc253da435968c99455109; SHA-256: 191ac33d78863dbbe7ef62f0f30711ecaef6d3690d15a9a7623de99acecdcd9a. All 6,572 regular files were statically extracted; original EXE and Steam DLL remain unmodified. Fetch with --id=dungeons-of-dredmor; local experimental app dungeons_of_dredmor. Startup/gameplay/audio/FPS untested. [Detailed provenance](../../docs/re-notes/dungeons-of-dredmor.md).

## Dungeons of Dredmor archived Steam release (separate local variant)

Public-game depot98801 revision17 restored from [Archive.org Steam2 torrent](https://archive.org/download/steam2-dump/steam2.torrent), torrent SHA-256 d2ec7dc41b15995ec36d16a35e15bccd4694f7d50e5c0cfa4ef997fc17943fd8. Exact SHA-matched head blob catalog date2012-08-29.18blobs+16DATs verified;6270files/252942500bytes extracted. Original Windows EXE SHA-256 50260373b54d6451683b2f175c9e3ae7f773ea9f0814baaf48e7f42e953ce1fc. Separate candidate dungeons-of-dredmor-release and app dungeons_of_dredmor_release; beta98811 unchanged. Proprietary release, not demo or public deployment. [Full provenance](../../docs/re-notes/dungeons-of-dredmor-release.md).

## Windows Me Traditional Chinese accessories (`winme-cht/`, local only)

Microsoft OS files, gitignored, never published (`tools/deploy-berrry.js`
`NEVER_PUBLISH_PREFIXES`); the apps are `LOCAL_CANDIDATE_APPS` with
`ansiCodePage: 950` (`notepad_cht`, `calc_cht`, `mspaint_cht`, `winmine_cht`,
`freecell_cht`, `sol_cht`). Fetched 2026-10-31 from WinWorld's
[Windows Me page](https://winworldpc.com/product/windows-me), entry
"Microsoft Windows Me (4.90.3000) [Trad. Chinese]".

- Archive: `Microsoft Windows ME (4.90.3000) [Trad. Chinese].7z`, 191,896,253
  bytes, SHA-256 `c616a9e362eabc5ffcd23e8dace08f2229bf1eea13e7dac9bf9a0461e1639382`
  (its SHA-512 matches the one WinWorld lists).
- Inside: `Windows ME traditional chinese.iso`, 201,478,144 bytes, SHA-256
  `132f8bc2f2d4401c044105357e45de9e7e54ea52935d484ab1efe27791689359`, SHA-1
  `aa617c42159a4cdda46669d5a901211833ef1836`.
- Extracted statically (nothing from the image was executed) from
  `win9x/BASE2.CAB` with `7z e BASE2.CAB <names>`; `cabextract` stops early
  on that set ("merged cabinets with differing Set IDs").

| File | Format | SHA-256 |
|---|---|---|
| `notepad.exe` | PE | `40aadfabb9029dc3259710f126ab7ac3a14b483db58e01a297d429cdb3e28a72` |
| `calc.exe` | PE (MSVCRT) | `dc7a60079ab47fd94c545635f7e12ad96fcdbec0acb4f4b928f6c83cb8c255a3` |
| `mspaint.exe` | PE (MFC42, MSVCRT) | `1f59d336f6c33ded2f68a5c01fb54c4e3cb9037352ea320bc11178ac477c48db` |
| `winmine.exe` | NE | `d589dc540a0b4294266e66026d3a86f29b51429a06ae3bc73066bc823b7aaa5f` |
| `freecell.exe` | NE | `09345b34ba711dec1c3c21331c00972b5d3988b933ef7195c401c0fee2b097c5` |
| `sol.exe` | NE | `c3d2d798c75bc22f633782f715f8e225e05e547c172ccc7ac3e91dd49d2ec97e` |
| `cards.dll` | NE | `07ed76ebed79520a92e2a2ad5dfdbb230929322e75ef85b053ff54d5a8be6a02` |
| `freecell.hlp` | WinHelp | `a7fde538156a39631da2b6d4f027c470f5d2f10595189813574a51eb04530f0b` |
| `freecell.chm` / `mspaint.chm` / `winmine.chm` | HTML Help | `5fbce859…59cb` / `4111b78e…c635` / `7746ea78…3fe3` |

The same CAB holds `mingliu.ttc` (8,637,684 bytes, SHA-256
`a3345ee1dd9335555ea3a32311cba5a1c1912a7ca378623f2cb1e82cf2349d94`), which is
what `node tools/fetch-fonts.js --mingliu <path>` takes; the font itself is
never committed or copied here.

## Metrojd, Game Maker 5 and 7 (`candidates/metrojd/`, local only)

Source: `https://archive.org/details/Metrojd` (Daniel Remar's platformer;
the readme names him for design, code and graphics), fetched
2026-11-24 as `download/Metrojd/Metrojd.zip` (4,652,773 bytes, SHA-1
`9b542dbcd1e3ed5f353732e22f523ab5ad5f17fe` as the item lists it, SHA-256
`1705b62c903ac6f037569096142a8f8806b2e53e85d7bd497de36088eed3b829`). Its
unzip: `metrojd_gm7.exe` (3,693,624 bytes, SHA-256
`3f15814a8e3f0b800393516c117b97021baa454367f228c19fdafd7e02ebef56`; the
Game Maker 7 runner with the game appended, the one the app entry loads),
`metrojd.exe` (2,869,091 bytes, SHA-256
`2256ac5195b2811e6b6a43f15bf623b02f75d9974a05f1d56096b0d4095d40ad`; the
Game Maker 5 build, not registered) and `metrojd.txt` (591 bytes, SHA-256
`942e85820dbb9279b8b9af3457502696801f1a407daebaa4844d1b8d79b7de4e`). App id
`metrojd_gm7`, local-only. Notes:
`docs/re-notes/game-maker-benchmark-attempts.md`.

**Terms.** Neither the archive.org item nor the readme states a licence.
Not committed and not published.

## Delphi corpus for the fold-bench arm D check (2026-11-25, local only)

Fetched 2026-11-25 as test inputs for the Delphi System-helper fast path
(branch `fold-bench`, arm D). Each lives in its own
`candidates/<name>/download/` (as fetched) with `extracted/` beside it; none
is committed or published, and nothing was run natively. Compiler/RTL
buckets are `tools/delphi-detect.js` guesses. Run evidence:
`scratch/runs/20261125-delphi-corpus/`.

**Inno Setup installers** (Jordan Russell / Martijn Laan; Inno Setup
License: free of charge, redistribution of the unmodified installer
permitted). Each loader extracts and spawns its Delphi `setup.tmp` wizard.

| Directory | URL | Bytes | SHA-256 | RTL bucket |
|---|---|---|---|---|
| `delphi-inno-isetup-1.3.26/` | `https://files.jrsoftware.org/is/1.3/isetup-1.3.26.exe` | 765,774 | `581fc5d936d2c88717091ce34018c7f8f5a14dc8a1be71d1df658ae8f1bbe46a` | Delphi 2-4 |
| `delphi-inno-isetup-2.0.19/` | `https://files.jrsoftware.org/is/2/isetup-2.0.19.exe` | 1,125,846 | `3ecf561c3100694df4ffe48a5fd2a28c72cb40f4b251bdb8e591ee80d931765a` | Delphi 2-4 |
| `delphi-inno-isetup-3.0.7/` | `https://files.jrsoftware.org/is/3/isetup-3.0.7.exe` | 943,005 | `a572866b311a9646b980c1965f5660b9eb13feb57cd4f99a907876786c632695` | Delphi 2-4 |
| `delphi-inno-isetup-4.2.7/` | `https://files.jrsoftware.org/is/4/isetup-4.2.7.exe` | 1,011,323 | `43f5154b1300c7547f482762c604ae286b345e3974ec294232f609d2f9139d7e` | Delphi 2-4 |
| `delphi-inno-isetup-5.1.14/` | `https://files.jrsoftware.org/is/5/isetup-5.1.14.exe` | 1,411,792 | `0241c4fa5fae606c3db00981764224f622dc8e1d7c90cee05be68294839b0615` | Delphi 2-4 |
| `delphi-inno-innosetup-5.6.1/` | `https://files.jrsoftware.org/is/5/innosetup-5.6.1.exe` | 1,963,136 | `96fd6a5eaab473c61a19affff89618764b940ee3f15837c2944a5595aed5fde6` | Delphi 2-4 |
| `delphi-inno-isetup-5.3.11-unicode/` | `https://files.jrsoftware.org/is/5/isetup-5.3.11-unicode.exe` | 1,990,288 | `c8180d6c4f87ff6c66bbf299bebfd69c808b3e67a793e38d7ba05c5cc4057069` | Delphi 2009+ Unicode, FastMM |
| `delphi-inno-innosetup-6.7.4/` | `https://github.com/jrsoftware/issrc/releases/download/is-6_7_4/innosetup-6.7.4.exe` | 10,604,576 | `a549929319f9120716677c685535ca4671e4b937b5fdc87e2585f32d8eb30e8c` | Delphi 2009+ Unicode (Embarcadero) |

**Game Maker games.** Daniel Remar's freeware from
`https://www.remargames.se/games.php` ("Free Windows games I've made with
Game Maker"; each readme: "This game is entirely free. Bundling this game
with adware ... or selling it for money is illegal." -- no redistribution
grant). Each zip has a GM 5.3A and a GM7 exe; all eight exes link the
Delphi 6-7 System unit and match arm D 5/5.

| Directory | URL | Zip bytes | Zip SHA-256 | Exes (SHA-256) |
|---|---|---|---|---|
| `gm-remar-herocore/` | `https://www.remargames.se/games/herocore.zip` | 7,141,852 | `ae5fa0a1ddf9550bdb824f916e5bd4824e3b79d681d731c4b1c2bd7d232eac5d` | `herocore gm7.exe` `9146fc64eb6704cf99ed5eb1728312a9571a6c472a300415c9261d32fcbd62ec`, `herocore gm5.exe` `be411b8b64cf821470e17e1dc913410b14f1eaab46187c5ab57c8da03d09a8ce` |
| `gm-remar-castle/` | `https://www.remargames.se/games/castle.zip` | 5,997,973 | `dd64cdfc815f4b4bb81407dd0f92869255513ac68ea2589751ed18ccdd83f26e` | `castle gm7.exe` `d518661cd1b9a0ee39c13f1b07bd43cf552f773cd938fa2c72941351d7ca992b`, `castle gm5.exe` `1e693f46501c72d38db098c548dfed3852031b0a9b3e9b9531266ce6eaa822a7` |
| `gm-remar-retrobattle/` | `https://www.remargames.se/games/retrobattle.zip` | 6,528,776 | `95f16a1e7f5830c4f69e8f8781a025e4b5e44e448bbfa4b8a091b7564ec23463` | `retrobattle gm7.exe` `4ff48d1f850ef66959b339ec16628387f2ec65ebf1b337ae30548ed8b870c676`, `retrobattle gm5.exe` `0ef6ae1699366338f9c7f5c92f38898920b779685ef67cbb090132736430a6ec` |
| `gm-remar-hero/` | `https://www.remargames.se/games/hero.zip` | 5,398,318 | `342b3ff6dcbb5fc7fa8927c54f90dedd3c91f6b150372bf1a8a56346bd020046` | `hero gm7.exe` `a37f9c204fc3f2dbc509f27edc5f10d212611e6d47889685b7a6ef7dc57c3751`, `hero gm5.exe` `4b69f4b3fe878f1f280da2222fdccde3990681f2cba9deefafb38925399c57fd` |

Also: `gm-seiklus/` -- Seiklus 1.7 (clysm, freeware), archive.org item
`Seiklus`, `https://archive.org/download/Seiklus/Seiklus17.zip` (2,705,517
bytes, SHA-256 `1f110afea558fdf2dce9673d11fbd9cedf6693949b50e8d652b4697d77259b0a`;
`seiklus/seiklus.exe` 4,042,567 bytes, SHA-256
`8f4acaed7807c1881f7d2f6b4f5a670623c9f8856ee8d0c25387bc3a4f8ce7b9`); the item
states no licence. `gm-robo-logan-quick-draw/` -- Robo-Logan Quick Draw
1.0.1.13, archive.org item `robo-logan_quick-draw`, licence CC0 1.0 (item
metadata), `https://archive.org/download/robo-logan_quick-draw/robo-logan_quick-draw.exe`
(2,495,385 bytes, SHA-256
`d31426f0a7b1a882608f0b42865ab0bede5bc80a495af0fc7b9d7e3f2f49b088`).

**Game Maker corpus 2026-12-14** (local only; apps in `lib/apps.js` after
`seiklus`; results in `docs/re-notes/game-maker-benchmark-attempts.md`).
Downloaded 2026-12-14, each zip kept in `<dir>/download/`, unpacked to
`<dir>/extracted/`. Runner versions from `node tools/gm-version.js` and
`tools/delphi-detect.js`.

Locomalito (`https://locomalito.com/games/<slug>`, zips at
`https://locomalito.com/files/<slug>.zip`). Each game page states the licence
Creative Commons BY-NC-ND 4.0, except L'Abbaye des Morts, CC BY 4.0. Each
readme: "<GAME> IS A FREEWARE GAME. You don't have to pay for playing, but if
you feel it worth it, you can support the project making a donation, writing
about the game, spreading the file or making your own freeware games." Music
by Gryzor87 (8bit Killer: Rushjet1); EFMB is a remake of Dave Hughes' game.

Prepared for the public desktop 2027-01-01, awaiting the owner's approval:
Maldita Castilla, The Curse of Issyos, Gaurodan (2013) and Hydorah. Their
official pages were re-read that day and each links
`https://creativecommons.org/licenses/by-nc-nd/4.0/`. Ship the extracted files
unmodified with `readme.txt`, credit Locomalito and Gryzor87, link the licence
and the official page, and do not charge for them.

| Directory | Zip | Zip bytes | Zip SHA-256 | Runner | Main file (SHA-256) |
|---|---|---|---|---|---|
| `gm-locomalito-8bit-killer/` | `8bit-killer.zip` | 16,322,902 | `f4560202d9b4b19500765f287153e0e474fd353d084a3d36377443fe3ccc6fdd` | GM7.0 (Delphi 6-7) | `8bit_killer.exe` `6b7a50d23445d57216bceb7865770cd9e46d48549e9f440413c201b4b8687a17` |
| `gm-locomalito-viriax/` | `viriax.zip` | 2,746,740 | `4d370bf6753b4d53a4b3cd3a054f0c3d02ce0dd3ab5043aba8f024a9be744521` | GM8.0 (Delphi 2005-2007) | `Viriax.exe` `3530efe99e4ac601a61a5a5d589e32e98989939120adc52b3c5732886831376e` |
| `gm-locomalito-efmb/` | `efmb.zip` | 24,169,372 | `23441a746ee68dc1fd2cd9b2a7c57357cb5edb6ebd208e20d80fc947a92b9abe` | GM8.1 (Delphi 2009+) | `EFMB.exe` `f8da1c4dff4d7eb9882d2cd8e7d3b33bbb270aa9e4f52191fb03e1b12809226d` |
| `gm-locomalito-hydorah/` | `hydorah.zip` | 86,285,790 | `0d1e76dd40e07a7dadb5014a7d02ce08577cbb2d5c51c6828df67dc7a94bc456` | GM8.1 (Delphi 2009+) | `Hydorah.exe` `23ebda873c3d001c00449bedfb201ad68000b9c5c8004c9156ceaafe1345994e` |
| `gm-locomalito-they-came-from-verminest/` | `they-came-from-verminest.zip` | 21,208,289 | `b7b55b8ca4cb42191cc1ec8e05650b7f7aed79131a59e0f47290ef51e89c94ac` | GM8.1 (Delphi 2009+) | `Verminest.exe` `471e33042f24469263de1dceb5d02836a64cd5c3b37b4a772a0f7177a8fa05f2` |
| `gm-locomalito-verminian-trap/` | `verminian-trap.zip` | 4,012,454 | `221c5c68fdc8d03899f8561a6b3833ac61bf3699022956c81501e6523b150dc3` | GMS 1.x, bytecode 13, IDE 1.0.0.1130 | `Verminian Trap.exe` `194c03502d8d0e14eee8ec3db68e06056b7231712d32abaeb183daf5e96dd991`, `data.win` `8ec4646193b28d1b44da292bc7111e6639b03a51c7696298e8abc0e65680a1e8` |
| `gm-locomalito-gaurodan-2013/` | `gaurodan-2013.zip` | 31,288,787 | `2d5e8b58e42dae4c3cd3269db6b533c0fa8840abe733a6751dfbd59b45874c4d` | GMS 1.x, bytecode 14, IDE 1.0.0.1474 | `Gaurodan.exe` `f21a2f2c040d5649223f51c475f78aca59e1c395c4dfda9a5ead9116923103d2`, `data.win` `549ca5acf9443e692e2df5484acf1492ca08f258d4d224d74573936e26750fef` |
| `gm-locomalito-maldita-castilla/` | `maldita-castilla.zip` | 48,480,235 | `3bac1b9f889d79d7335d2c3c7c6d8f24e93ebeb9eccad08ab2464df7da9f9837` | GMS 1.x, bytecode 14, IDE 1.0.0.1522 | `maldita_castilla_arcade_cabinet.exe` `68f4dd7c9c98e66ba7cca0a3f57ff6118c3595d5198c216348023a0bc74db51d`, `data.win` `30821c816eb623af041a5407897f06df5dbfb36786efd0c955f5d26fd53aa579` |
| `gm-locomalito-abbaye-des-morts/` | `abbaye-des-morts.zip` | 3,594,083 | `2711a2d8c71199efd12e6034f16caf6562e4800325c16188be6a9829ef94c823` | GMS 1.x, bytecode 14, IDE 1.0.0.1567 | `Abbaye_des_morts.exe` `a50e7760a512b49c8c439c03d0a2ccce9243f8db61fec602b1528e279dc57369`, `data.win` `5e1de9ce4902360683492a923c205aca48569d5c4052f4e5def796ba0e5df3b9` |
| `gm-locomalito-the-curse-of-issyos/` | `the-curse-of-issyos.zip` | 53,446,527 | `1e6f1dc329383ff1120202c830cdf927422d89fd59c3fabbabf85ab46ceb8a8a` | GMS 1.x, bytecode 15, IDE 1.0.0.466 | `Curse of Issyos.exe` `d9e76be340974079ae1e37b8163b65cc62c6036bbeb0866ad6a88c03961546d9`, `data.win` `84e4ee5bd93a9fa7077253e19ec3b0d6112f867274fe2a1d405eb4cd068b3d8b` |

The GMS1 zips ship the same `D3DX9_43.dll` (SHA-256
`0b28546be22c71834501f7d7185ede5d79742457331c7ee09efc14490dd64f5f`).
Also on the site, not taken: Darkula (2019), Solar Gladiators (2020), Mutants
from the Deep (2021), Toxic Tomb (2024) -- later GameMaker runners; Super
Hydorah and Maldita Castilla EX are commercial.

`gm-remar-iji/` -- Iji 1.7.2 (Daniel Remar, 2008, updated 2022),
`https://www.remargames.se/games/iji.zip` (46,824,928 bytes, SHA-256
`f536a16239993543b3b73c14bb7da26cedf6046e00995835ecfc7db8313fbe8f`;
`iji.exe` 16,282,611 bytes, SHA-256
`7540a01026c72ad2cb515531c3c76a18662526566c1cf8f4b830be444980d9ad`, GM7.0,
Delphi 6-7). Same terms as the other Remar games: "This game is entirely
free. Bundling this game with adware (or any sort of install programs) or
selling it for money is illegal." The zip also carries the `.gmk` source.

**Popular Game Maker games 2026-12-29** (local only, nothing published;
results in `docs/re-notes/game-maker-benchmark-attempts.md`). Same layout:
`<dir>/download/` and `<dir>/extracted/`. The Undertale demo is Toby Fox's own
free demo; no redistribution terms were found, so ask before publishing it. The
Thorson games are freeware from the author's old site. The three Karoshi games
are Jesse Venbrux's original freeware releases, from the Internet Archive items
`Karoshi_game`, `Karoshi_2-0` and `Karoshi_Factory`. The Remar games carry the
Iji terms above. Paid games are not downloaded; they are tested only from a copy
the owner supplies. Hero Core is the `gm-remar-herocore` zip already here, and
Stealth Bastard's free build was not found (its site is gone).

| Directory | Zip bytes | Zip SHA-256 | Runner | Main file (SHA-256) |
|---|---|---|---|---|
| `gm-undertale-demo/` | 25,532,592 | `5ec38c1600152b720fd4d0700e8ea226083d40e0b4c4e13243a215738ccfb837` | GM8.0 | `UndertaleDemo.exe` `f04af107a29237f89d5fae8eae04f9bf44e38df9c9af959e3ea33ae3cc1338c8` |
| `gm-thorson-an-untitled-story/` | 20,301,422 | `4df5461858025c20ce2098b3bb596137128400f155417fab9cd748ae976b610b` | GM7 | `AnUntitledStory.exe` `049ad368ef12634f08af84f9a9e5c5b0c01839943a44471b4e9b631e9ec944a2` |
| `gm-thorson-flail/` | 11,620,640 | `0d02b97691d0328db5bb602a83433b751f9556cea28656203b463af2ed3d9f79` | GM7 | `FLaiL.exe` `1129aa0d1065877a3ef6de60350a43a2da54526ad547d70d69f17525a0f86281` |
| `gm-thorson-jumper/` | 1,182,176 | `54802e8f27ba4ad38447dbacf1d7b36cdbdf4dc89f86a4cb06c7708241242164` | not identified | `jumper v1.1.exe` `72e362a899a3b29f2a9295b1aed99b137c3f5bea6bb29fc507fad63adbb81d3d` |
| `gm-thorson-jumper-two/` | 1,745,018 | `df3d4d4823c81dd400c4fa2a6a9b34cbfdbba12cf97d8171a2b5d7c65a83c2d0` | GM5 | `Jumper Two.exe` `2ff0e6d35ac342b720b2a4043cf3b6703ecb6812411b09c3134b16d07ac8348d` |
| `gm-thorson-jumper-three/` | 8,859,204 | `ec70bc127fb44cee1bd821796060d877394c4433e236a4a345ce9e205e0ea633` | GM7 | `jumperthree.exe` `65670b31feb7730d20cf62b5e2acb5bcaa46a599f8dfb0e627cc4c0f0fe470eb` |
| `gm-venbrux-karoshi/` | 4,211,736 | `0c9cc66b8b3af3abedd55d5d32b69278c2a3d6412b5c53fef31cd8bae0a92094` | GM7 | `Karoshi1.1.exe` `3d20d81bac37368542cdfafa0230bce53e589427d749cc47a7b593296a8ac6ae` |
| `gm-venbrux-karoshi-2/` | 9,145,520 | `6d7899ba7074cadfef552b94a2e4cfd9a6f3c98410a6ad2a3ec78a462edeae50` | GM7 | `Karoshi 2.0.exe` `6399c7adbf17530252f3e7193c901a43c4e984a999317ed30494c1d93cbfd149` |
| `gm-venbrux-karoshi-factory/` | 7,996,165 | `7e2a70e29dc9e76ba02010c85a8e8bf0fcbe747f6d60a8f860a663ea3fb91adc` | GM7 | `Karoshi Factory.exe` `c25364719ce95e72f6ea04e091b6a469aeaf35b400354def90614cf2e95093d7` |
| `gm-remar-garden-gnome-carnage/` | 8,801,260 | `2ee1bb2bfb6276bb642467b63091465a51509974cda1412a35c130bf14e63909` | GM7 | `ggc.exe` `19b7534253930969c8888a8736d4161ecb65eeb04c80d1d80c4a99cb7bbfb12d` |
| `gm-remar-hyper-princess-pitch/` | 37,439,816 | `1c253a8cf940df36bb0d43272991b022001faaff2477474cf76f96e02edd057b` | GM5 and GM7 | `pitch gm5.exe` `87cd122dbccfc50803ad8c49d265c97f78d24bc0d5c754dbc23ab90c81204cb6` |
| `gm-remar-princess-remedy/` | 20,817,236 | `272e16c03f5885368293cb864fcce0c6ef8c4fc0a8aeb177157055bf03a06660` | GM5 and GM7 | `remedy gm7.exe` `69e013adcb01f6f8decc94bebd89bf66fa6de178940640c13ba7e033b9612244` |

**Release preparation 2027-01-01** (owner's decision): `princess_remedy`,
`hyper_princess_pitch` and `seiklus` moved to `DESKTOP_APPS`. Only the files
their registry entries mount ship: the played exe, its DLLs, music and manual,
not the spare exe or the source folder.

- Remar Games' `LEGAL.txt` and manuals: free of charge, no selling, no adware
  bundle, no site with ads.
- Seiklus' `seiklus.txt`: "You can ... copy it for other people, but you can't
  modify it, sell it, or use graphics from it". Its readme credits the songs to
  other composers; clysm says they are believed to be freely distributable.
- `herocore_gm5` stays local: it took 115 s to show its first picture, and it
  stopped in the story intro.

**Tools.** `delphi-heidisql-10.0-portable/` -- HeidiSQL 10.0 32-bit
portable (GPL-2.0), `https://github.com/HeidiSQL/HeidiSQL/releases/download/10.0/HeidiSQL_10.0_32_Portable.zip`
(10,524,311 bytes, SHA-256
`95e161114da3e03783329783c0d48ec581fc51d97e5b80c4708425b7a8988cd8`).
`heidisql.exe` is UPX-packed (7,791,671 bytes, SHA-256
`bad7f78a467478161978f7cb5ef030794462566d750bbb3e786aa8efd4ee7e4b`);
`unpacked/heidisql.exe` is `upx -d` of a copy (14,520,375 bytes, SHA-256
`15c9d13307705502f7d6c63118002460d4beea50d3fd6d02f7f2d300e7a3b6f4`), Delphi
2009+ Unicode RTL. `fpc-doublecmd-1.2.11/` -- Double Commander 1.2.11 i386
(GPL-2.0; Lazarus / FPC 3.2.2, the negative control),
`https://github.com/doublecmd/doublecmd/releases/download/v1.2.11/doublecmd-1.2.11.i386-win32.zip`
(15,645,809 bytes, SHA-256
`e098095364fb1aea95bfd713af1373ab002c667478b3df24d397a49a10bb83a1`;
`doublecmd/doublecmd.exe` SHA-256
`609d9609fd6662b4f702c622bb2576bd67154915d1bb1ea0d3433ef30b01aa03`).

## DOS shareware and freeware for the desktop (`dos-games/<slug>/`, local only)

Fetched 2026-12-11 for the DOS-on-desktop work ([docs/dos-on-desktop.md](../../docs/dos-on-desktop.md)).
Each archive went into its own empty `dos-games/<slug>/` and was unpacked to `game/`.
All are the rights holders' shareware episodes or freeware releases. They are
redistributable as the unmodified archive, but none is committed or published
from here. Each line gives the slug, the archive's SHA-256, its size in bytes,
and the URL.

- `keen1` `a823802afb03ab3878122370de43ff25dd721df3da2538a4d54951787d63be10` 194029 https://archive.org/download/keen1-sw/keen1.zip (Commander Keen 1 shareware, id/Apogee)
- `wolf3d` `76ee5e73e7d6341aefff620989bb5f828e9d295982afd5415b62dee7fe54eb64` 670522 https://archive.org/download/wolf3dsw/wolf3dsw.zip (Wolfenstein 3D shareware, id/Apogee)
- `doom` `cacf0142b31ca1af00796b4a0339e07992ac5f21bc3f81e7532fe1b5e1b486e6` 2450688 https://archive.org/download/doom19s_202607/doom19s.zip (DOOM 1.9 shareware, id; unpacked from its DOOMS installer volumes to `game/DOOMS`)
- `jill1` `facf6e4b448093514319895e4fd2bd0c466a8763f2b8a882339053fa30560889` 305579 https://archive.org/download/jill1-sw/jill.zip (Jill of the Jungle episode 1 shareware, Epic MegaGames)
- `scorch` `74cd3c4374fe9092484e8e5f9a55ecb863bae769c4f7a8714f4aa23239820969` 706934 https://archive.org/download/scorch15/scorch15.zip (Scorched Earth 1.5 shareware, Wendell Hicken)
- `lemmings-demo` `85799eaf5dcfc80ef86900f9aa4567adbc9cc4e60111a96522b84ab2aa3e2d45` 312799 https://archive.org/download/Lemmings_1020/lemmings.zip (Lemmings PC demo, Psygnosis/DMA Design)
- `tyrian2000` `5f75b877b4a00fdfc7ba728fbaf7150b23508b58d714592e64e245a00cc58a2c` 5331435 https://archive.org/download/Tyrian2000/tyrian2000.zip (Tyrian 2000, freeware since 2004)
- `epic-pinball` `862505fdff3422116885fc4743ed09601a528bff1e5638ca43aeb043ad91a183` 698825 https://archive.org/download/Epic-pinball-sw1/pinball.zip (Epic Pinball shareware, Epic MegaGames)
- `omf2097-21` `567bee1b6a71477da6777a8dbdd32bd78833bcdd88242e3df0579c38db889dff` 6844108 https://www.omf2097.com/pub/files/omf/omf21cd.zip (One Must Fall 2097 2.1, freeware since 1999, from the official site; `omf2097.rar` `bc2ce50b8ea282b61e9685e883436e9cb4bcf7bacec0a58f0a685f20289f8a13` 6345106 from the same directory was fetched too, but is not used)
- `keen4` `d7834a9b3265a997951743b58282886966e555bc6bf71d92df4de17b6129c36b` 631332 https://archive.org/download/Keen4e-sw/keen4.zip (Commander Keen 4 EGA shareware 1.4, id/Apogee)
- `duke3d` `e59596f32aad78f1e4e78966148de488f429d4ec6540a4cd2788c75ce43ef0f6` 5723866 https://archive.org/download/duke-3d-sw/duke-3d-sw.zip (Duke Nukem 3D shareware 1.3d, 3D Realms)
- `quake` `920f4609801d0bdbea5b6738cec49da846df4ff8ce0d46c901ea080dd4437833` 9050608 https://archive.org/download/msdos_Quake106_shareware/msdos_Quake106_shareware.zip (Quake shareware 1.06, id; saved as `quake106.zip`)
- `heretic` `6333fc7e4d9c742c04da7469169643949d10d3d624ec270ed9347d6081381d98` 2794400 https://archive.org/download/hereticsw/hereticsw.zip (Heretic shareware 1.2, Raven/id)
- `hexen-demo` `0c36b720a8488b14e5420d0add7345774784d7e0651f1655965fd12040fbfbcf` 5705155 https://archive.org/download/ayers-software-repair-hexen-demo/hexen-demo.zip (Hexen demo, Raven/id)
- `cosmo1` `348a94fc9840a2f3f855f82736862591e45f88853761acbd6c2e39eb5159b9cc` 508711 https://archive.org/download/cosmo1-sw/cosmo1.zip (Cosmo's Cosmic Adventure episode 1 shareware, Apogee)
- `duke2` `bfdbce313b174d9dd56f5a543696fa5ed6132155aa9d12983605d802aaa2d38d` 1099114 https://archive.org/download/duke-nukem2-sw/duke2.zip (Duke Nukem II shareware, Apogee)
- `blakestone` `74c9cc0aeddfc446d4066a7509be7b93fae13fd677f35c3350008fee37ee6f50` 1378690 https://archive.org/download/Bs-aog-sw1/bstone.zip (Blake Stone: Aliens of Gold shareware, JAM/Apogee)
- `rott` `d4c7d8b2289d8edf238d889149ea9aa253bccb776b89950d5c3b7c2ab00cb2cd` 3717169 https://archive.org/download/rott_shareware/ROTT.zip (Rise of the Triad: The HUNT Begins shareware, Apogee)
- `liero` `2bf1da9d5a4859c70bd1396afceef65dac3262a3fe7ece1b502084b474f5fc55` 381820 https://archive.org/download/suomipelit-liero133.zip/liero133.zip (Liero 1.33, freeware, Joosa Riekkinen)
- `duke1` `bb0cb973e4d7184ba4a803c4f3d8c6d6dfeb0a11691b8f840007cffd187e41af` 242163 https://archive.org/download/DukeNukem/DukeNukum-EpisodeOne-SharpnelCityV2.01991apogeeSoftwareLtd.action.zip (Duke Nukem episode 1 "Shrapnel City" shareware 2.0, Apogee)
- `raptor` `7efac1f87da66fb4d2e010a332b662c18773e58e077e83543f441023bfb10202` 1890661 https://archive.org/download/Raptor-sw1/raptor.zip (Raptor: Call of the Shadows shareware, Cygnus/Apogee; its `raptor/` folder moved up to `game/`)
- `hharry` `4de20c383e42815481047fe5e37be7b90a2f3f991f586cd277e6b77bd542c847` 1279176 https://archive.org/download/Halloween-harry-sw1/harry.zip (Halloween Harry 1.2 shareware, SubZero/Apogee)
- `jazz` `a23616b4a3c3e7e98a55f626c0e5c2f6beee217adf54102f47a3a97fa92c9938` 1423624 https://archive.org/download/ayers-software-repair-jazz-jackrabbit/jazz-sw.zip (Jazz Jackrabbit shareware, Epic MegaGames)
- `deathrally` `82880533f192b7bc44d227bd84b673ecb7583ce6be8f958528f6d012c5cbd733` 6934911 https://archive.org/download/msdos_1ral11_shareware/msdos_1ral11_shareware.zip (Death Rally 1.1 shareware, Remedy/Apogee; the full game has also been freeware from Remedy since 2009)
- `descent` `3c5bb4c5a6a50238b2b05eac943953e547cbef3fc3f0cd1f52e2e42b36315377` 2871506 https://archive.org/download/ayers-software-repair-descent/descent-sw.zip (Descent 1.2 shareware, Parallax/Interplay; the floppy installer's ARJ volumes unpacked, with its RESTORE.BAT 4GWBIND step; `DESCENT.EXE` is the output of that step, `4GWBIND 4GWPRO.EXE DESCENT.UBN DESCENT.EXE` run once under the toy VM: SHA-256 `a5a49b10de0abf0658139b5d0334d27ddd75fdbc9d1e96eb5af1cffbc757ab38`, 1042705 bytes)
- `lure` `f3178245a1483da1168c3a11e70b65d33c389f1f5df63d4f3a356886c1890108` 5678861 https://downloads.scummvm.org/frs/extras/Lure%20of%20the%20Temptress/lure-1.1.zip (Lure of the Temptress, Revolution 2003 freeware PC DOS release; LICENSE.txt allows free redistribution)
- `fotaq-demo` `8d4116c65294828b2fe87682d42f1e8bdadd6459f7d706f8e611eb3cf9334e65` 1111027 https://archive.org/download/FlightOfTheAmazonQueen/queen_demo.zip (Flight of the Amazon Queen PC demo, Renegade/Interactive Binary Illusions)
- `fotaq` `2e59de85f708cdb32bf85c85b394ac091c05f7647e856b71f5b3ae73fde761e0` 7109570 ScummVM `FOTAQ_Floppy.zip` (freeware full game; data only, no DOS executable, unused)
- `arena` `aed6d15d9cd29fde12464097fd73e0c9fa290d2a57979e84a1cc8ac0c3fb1fc7` 9196300 https://archive.org/download/arena-106/Arena106Setup.zip (The Elder Scrolls: Arena 1.06, Bethesda 2004 freeware; inner RAR SFX unpacked with `unar`)
- `bass-demo` `23e6f7fb3a363f046688fdb61e14cdb7cf31a82d1ed7c5452f9cb9f49be44414` 746474 https://archive.org/download/BaSSV0109Demo/BaSS_v0267_Demo.ZIP (Beneath a Steel Sky DOS demo, Revolution; also `BaSS_v0109_Demo.zip` `4e5a7cfa91bb9ccd9c3a21245948369293440a1c3923c64ae34e0a3e3ebbcb14` 1185915 from the same item)
- `bass` `d0bac1bd61747a67e885fa44b78c78887bf2b15d3dfa2790c483fad651078818` 7675813 ScummVM `BASS-Floppy-1.3.zip` (freeware full game; data only, no DOS executable, unused)
- `daggerfall-demo` `9ba100b933b34651316834e6782a6fd4372de8a7e462248d6fa3a21176096643` 10107250 https://archive.org/download/TheElderScrollsDaggerfall_1020/dagdemo.ZIP (The Elder Scrolls II: Daggerfall demo, Bethesda)
- `cc-demo` `29d33849cb450a87262426cc59b25baa5e033b94c2e3495ec94f813f3bc09f87` 9367945 https://archive.org/download/CommandConquerDemo/cc1demo1.zip (Command & Conquer DOS demo, Westwood)

## SimCity 3000 original Windows demo (December 18, 2026)

Reuse `scratch/runs/coordinator-sc3000-package-20261218T1814Z/sc3000_demo.zip`;
do not download a duplicate or expand its full host media tree. Recovery URL
if lost: `https://www.classicdosgames.com/files/games/maxis/sc3000_demo.zip`.
Require 123,939,643 bytes, MD5 `b5fe863a81c03ff3ff3247106dbd1d47`, SHA-256
`3d8f1e949a171487b4827d18c723c5ab37b7084cda81cd33f886a7b1496928be`.
Both independent 7z and existing ZIP extraction checked all 1,073 file CRCs;
the retained `files.json` records every file SHA-256. Full tree: 1,123 ZIP
entries/50 directories/170,635,876 expanded bytes. This is an unpacked demo,
with **no installer** and one EXE: `SC3/sc3demo.exe`, 1,139,712 bytes, Maxis
1.0.553, SHA-256
`eafc6ef62a3b2e78ec00f580a8b66f2ae28c85aff0ecfd818afef2ffff61d07f`.
Mount intact at `C:\SC3` and direct-launch with that cwd. CLI PE loading needs
only the exact original EXE and adjacent DLLs staged; use the complete lazy ZIP
mount for guest assets. `--zip-exe` currently expands all 170 MB onto host disk.
Original README/INI/SC3 and DLL family remain unchanged. Preserve notices;
private compatibility use only, no public asset deployment. Mirror identity is
verified; byte equivalence to the period publisher package remains unverified.
See `docs/re-notes/simcity3000-gameplay-8288-20261218.md` for current runtime,
construction, exit limitations and evidence. No global app registration or
performance-ready capsule follows merely from this recovery entry.

## Moto Racer BMG original demo (December 18, 2026)

Reuse `scratch/runs/coordinator-motoracer-intake-20261218T1825Z/MOTORACE.rar`.
Recovery URL if lost: `https://archive.org/download/MOTORACE/MOTORACE.rar`.
Require 20,090,906 bytes, MD5 `b6dc81c3845cc98171085e7e787deede`, SHA-1
`84d38bd53f996700989d02a16c8bc861d278f3ef`, SHA-256
`1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
All 16 outer CRCs pass `lsar`; use `unar` because this box's 7-Zip cannot
decode 14 members. Stage only those 16 original setup members/21,031,020 bytes.
Do not expand the full 27-file/34,304,512-byte DATA.Z payload on the host or
bypass the original installer. Intake `files.json` retains every inner hash.
NE SETUP.EXE: 47,616 bytes, SHA-256
`321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723`.
Mount all original companions at `C:\MOTOSET`, normal-launch SETUP.EXE there,
then follow its own installed icon and verify installed files against intake.
Actual README identifies BMG/Delphine Speed Bay/Dirt Arena demo, not EA's later
Fun Fair/Sea of Sand package. Mirror integrity is verified; publisher wrapper
provenance remains unresolved. Preserve original notices; local compatibility
use only, no public asset deployment. Keep stale SETUP.PKG FallDemo names
unchanged. Normal setup currently blocks at 81%: Win16 USER.111 SendMessage
broadcast to another task hits the explicit cross-task broadcast refusal.
See `docs/re-notes/moto-racer-original-8296-20261218.md`. No installation,
solo racing, normal Quit, global app registration or performance readiness is
claimed.

Moto broadcast follow-up (8320): the actual first foreign recipient is the
SETUP task's HWND 00010001/thread 1, native DIALOG marker FFFF0004 retaining
Win16 FAR DLGPROC 000f:3684; next qualifying HWND 00010009 has FAR WNDPROC
000f:0096. Fresh normal Chrome still stops at preparation 81%. Genuine
loader-created two-task NE controls prove ordinary foreign FAR delivery but
expose missing receiver DLGPROC entry, delayed identity transport and failure
segment cleanup. No production repair or fixed-PASS is claimed. Reuse the
same RAR and 16 original setup members; see
`docs/re-notes/moto-racer-broadcast-8320-20261218.md`. Installation/racing/Quit
and performance readiness remain unverified.

## Jagged Alliance 2 original English demo (December 18, 2026)

Reuse the single verified `scratch/runs/ja2-original-8328-20261218/ja2demo.zip`.
It is a critical donor for recovery of the predecessor's retired partial prefix.
Recovery URL if lost: `https://archive.org/download/JaggedAlliance2_1020/ja2demo.zip`.
Require 62,733,966 bytes, SHA-1 `819475ff74b25e61af8fccc576c5aee050833bc3`,
MD5 `609984299a3b91419f43c2fc403ab57f`, computed SHA-256
`81199cb869caadfd4dce12972365a0bffc13d95d21a2e794856572b2c0fa0675`.
Whole CRC32 `502dc807` and all 15 member CRCs/lengths/safe paths pass.
Archive retained-file identity is verified; no publisher signature is inferred.
The original English README describes a beta-stage tactical demo; DATA.TAG
names Sirtech Canada Ltd. Original license.txt is a 21-byte placeholder,
retained literally; no public redistribution grant or deployment is inferred.
Cabinet `ja2.exe`: 2,433,024 bytes, SHA-256
`1514c873cbfd8242b8f7783c100b80326fb614c1f6f252288da4d6ae604a8f34`,
file/product version **1.0.0.1**, distinct from Sir-Tech's **1.0.0.6** listing.
This is package metadata; installed version remains unobserved. Keep the
original 15-member setup set together, mount at `C:\JA2SET`, normal-launch
actual SETUP.EXE and follow its created icon/path only. Avoid host cabinet or
installed-tree expansion. Normal visible launch currently fails before guest
entry: browser ChunkCache's 16-chunk LRU evicts required chunks of the 60-chunk
compressed data1.cab read. The exact original-range reproducer confirms the
failure; independent ZIP extraction/CRC succeeds. No completed installation,
tactical action/consequence, normal Quit, app registration or performance
readiness is claimed. See `docs/re-notes/jagged-alliance2-original-8328-20261218.md`.

## Braid demo 1.015 (`candidates/braid-demo/`)

Source: `https://archive.org/download/Braid_demo/Braid_demo.zip`, fetched
2026-12-20 (108,053,934 bytes, SHA-1
`0b9f02fdcce9e81a2b6c2d88e8bdbede942afd0f`, matching the archive's listing).
It holds one file, `Braid_demo.exe` (SHA-256
`86cc4f3112208da8bd2af602610cd79571d99f83ca31b25f5278e9a7b6c7d2ed`), an Inno
Setup installer that names itself "Braid Demo (Version 1.015)", kept in
`installer/`. `innoextract -d extracted` gives `extracted/app/`;
`d3dx9_39.dll` beside `braid.exe` comes from the installer's own
`DirectX_Redist/Aug2008_d3dx9_39_x86.cab`. The tree mounts through
`extracted/app/.wine-assembly-browser.json`, which lists every file except
`braid.exe` and `DirectX_Redist/`.

App id `braid_demo`, local-only. The package has no redistribution terms for
the game, so it is not cleared for public hosting. Do not use the archive item
`braid-demo-2009`: its `braid_windows_r1.exe` is "Braid (Version 1.009 from
Greenhouse)", a store build. Details: `docs/re-notes/braid-demo.md`.
