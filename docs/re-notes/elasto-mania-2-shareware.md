# Elasto Mania II shareware 1.01

The official, redistributable Elasto Mania build: the developer's site
(`https://elastomania.com/`, "You can try the old Shareware version here")
serves `files/elastomania_ii_shareware_v101.exe` (2017, Balazs Rozsa). The
registered Elasto Mania 1.0 in `candidates/elasto-mania/`
([elasto-mania.md](elasto-mania.md)) has no redistribution right; this one
says "You are welcome to distribute this game freely ... as long as you don't
change it in any way" (full terms and hashes: `test/binaries/SOURCES.md`).

App id `elasto_mania_2_sw` (`LOCAL_CANDIDATE_APPS`; not on the desktop, the
owner decides). Fetch: `node tools/fetch-candidate-corpus.js --id=elasto-mania-2-sw`.

## Installer (2026-12-14)

Wise Installation Wizard (Wise32, `WiseMain`), 3,003,925 bytes, same family
as the Elma 1.11a shareware installer. 7z cannot open it;
`tools/wise-extract.js` (elma1-sw, a4eef9b95) unpacks it without running it.
The PE ends at file offset 0x3a00; the overlay's first CRC-checked
raw-deflate stream is at 0x3ab0, and 21 streams follow back to back to end
of file, each trailed by its CRC-32. Stream 0 is the wizard bitmap, 1 the
compiled script, 2-10 and 19-20 the installer's own DLLs/dialog data, 11
`UNWISE.EXE`, 12-18 the game. The names come from the script's install-file
records, which end `... start end dosdate dostime size zero[20] crc32
"%MAINDIR%\name"`; their start/end offsets are relative to stream 5, not
stream 0, so they were matched to streams by CRC-32 + size, then pinned by
index and SHA-256 in the corpus manifest. Payload:
`Elasto_Mania_II_shareware.exe` (528,384), `default.mif` (13,237,685, all
game data), `readme.rtf`, `elma.ico`, three editor PDFs.

## Imports and setup

DDRAW (`DirectDrawCreate`, windowed: `SetCooperativeLevel(hwnd, DDSCL_NORMAL)`,
no `SetDisplayMode`), DINPUT (`DirectInputCreateA` v0x300), DSOUND, WINMM,
SHFOLDER. `tools/unimplemented-imports.js` flags only `mmioSeek`, which is a
false positive (`$handle_mmioSeek` exists in `src/09a3-handlers-audio.wat`).
No `DirectSoundCreate` call in the first 400 batches (title + menu), so sound
was not exercised.

`SHGetFolderPathA(CSIDL_COMMON_APPDATA / CSIDL_COMMON_DOCUMENTS)`: on first run
the game writes its tutorial levels to
`C:\WINDOWS\All Users\Documents\ElastoMania\elma_ii_shareware_101\lev\*.lev`
and progress to
`C:\WINDOWS\All Users\Application Data\ElastoMania\elma_ii_shareware_101\wrt\state.dat`
(the app's `persistFiles`).

The main window is `CreateWindowEx` 1032x796 at (20,20): a 640x480 or
1024x768 desktop crops it, so the app sets `minDesktop` 1280x1024 and the CLI
runs below use `--screen=1280x1024`.

## How far it runs headless (2026-12-14)

Evidence: `scratch/runs/20261214-elma2-sw/` (`result.json`). Clock
`--batch-size=200000 --tick-ms-per-batch=16`, no crash, no unimplemented API.

- batch ~300: title screen "Elasto Mania II / shareware version 1.01" (`s400.png`).
- Enter (batch 450, held 15 batches): main menu Play / Play External File /
  Replay / Options / Player management / Stats / Editor (`e570.png`).
  Further Enter presses do nothing here: menus are driven by the underlined
  accelerator letters (or the mouse).
- `P` (batch 600): PACK A / PACK B (`p700.png`). `A` (680): Pack A level grid,
  level 1 open, others locked (`l760.png`).
- `1` (780): the game loads level 1 for ~1,500 batches (~300 M guest blocks)
  without presenting, reading `default.mif` in 4 KB pieces and decoding
  pictures; the frame stays frozen meanwhile (`m860.png`...). It is progress,
  not a hang (file position advances every batch; `run7.log`). Then "Default
  Controls" (`g2400.png`). Snapshot here: `controls.wasnap` (batch 2400).
- Enter (2420): level 1 riding view with timers and minimap (`r2520.png`).
  Holding Up 2550-2780 drives the bike along the terrain and the scene
  scrolls, with the bike in a wheelie and the run timer advancing
  (`r2650.png`, `r2750.png`, `r2850.png`); by 3000 the ride has ended in a
  fall: "Player1, you failed to finish" with Play again / Replay / Save
  replay (`r3000.png`).

So: title, menus, level start and riding with crash/result all work
headless. Open: the level-1 load costs ~300 M guest blocks of decompression
(~10 s wall headless on a loaded laptop); browser fps and sound are
unmeasured (the browser was held by another agent).
