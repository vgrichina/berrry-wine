# One Must Fall 2097 2.1 (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_omf2097` (`lib/apps.js`), exe `OMF.EXE`, root `test/binaries/dos-games/omf2097-21/game`.
- Source: https://www.omf2097.com/pub/files/omf/omf21cd.zip, SHA-256
  `567bee1b6a71477da6777a8dbdd32bd78833bcdd88242e3df0579c38db889dff`. This is Diversions
  Entertainment's freeware release (1999), from the official site.
- Not on the desktop list: it does not reach a fight.

## Findings

- `OMF.EXE` is a real-mode launcher. On the first run it opens the sound setup.
  The game itself is `FILE0001.EXE` under `DOS4GW.EXE`.
- Blocker, fixed: the setup's arrow keys did nothing. It reads keys with INT 21h AH=07/08,
  where an extended key is two reads: 00h, then the scan code. The toy VM
  returned the scan code's ASCII byte (00h) and dropped the scan code. Fixed in
  `dos.js` `dosConChar` (`dosExtScan`). AH=0Bh reports the pending scan code, and
  AH=0Ch clears it.
- With the fix, the setup can be navigated: Sound Blaster 16, then port 220h,
  IRQ 7 (two Downs), DMA 1 (one Down), quality, and then the launcher menu with
  "Regular Game".
- Blocker, fixed 2026-12-11: the "stall after Regular Game". It was the toy
  VM's trace cache, not DOS/4GW. See "Launch chain" below. Fixed in
  `dos.js` (`hostWrites`) and `dos-loop.js` (`dropHostWrites`), pinned by
  `test/test-toyvm-exec-stale-code.js`. With the fix the desktop route reaches
  DOS/4GW, the intro and the title animation (evidence
  `scratch/runs/20261211T1301Z-dos-omf2097-stall/`).
- Not reached yet: the main menu and a fight. They were not tried, because the
  host was at load 160 (0.7 MIPS, about 13 wall seconds per guest second).
- `SETUP.INI` and `MDRVINFO.INT` are reported missing before the setup writes them. That is normal.

## Reaching the launcher headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_omf2097 --guest-seconds=24
```

Then add `--input` with the arrow and Enter presses above.

## Launch chain (what "Regular Game" runs)

1. `OMF.EXE` (real mode, 4 KB) EXECs `setup.exe -megaload`. On the first run
   that is the sound-card menu, then the launcher menu. "Regular Game" sets
   mode 3 and exits with code 0.
2. `OMF.EXE` then EXECs `FILE0001.EXE` with an empty tail. It is a 16-bit Watcom
   loader. It opens `soundcrd.inf`, and runs `setup.exe` itself if the file
   is missing. It hooks INT 08h and a free vector in 60h-66h (the MASI sound
   driver hook), then EXECs `C:\dos4gw.exe` with the tail
   `master.dat  MASI <n>` and `DOS4G=QUIET`. `MASTER.DAT` is the
   LE game ("Epic Challenge Arena", Watcom C/C++32).
3. The game reads `fightr10.af`, `setup.cfg`, `setup.ini`, `english.dat`,
   `main.bk`, `sounds.dat`, `intro.bk` and other files, and plays the intro.

`FILE0001.EXE` can be run directly once `SOUNDCRD.INF` exists:
`run-dos.js FILE0001.EXE --file-root=DIR` (DIR is a copy of the game with
`SOUNDCRD.INF`, `SETUP.INI` and `MDRV001R.MUS` from a setup run). Do not use
symlinks there: the file root does not follow them. Without `SOUNDCRD.INF` it
runs setup first.

## The stall: stale traces after a second EXEC

Both children of `OMF.EXE` load at PSP 2D4h, entry segment 2E4h. SETUP.EXE ran
there first. FILE0001.EXE made one INT 21h (AH=30h from `2e4:1edb`) and then
ran away. It ended at `7100:c1a8` with 2.3 GB of arena churned through 2,296
recycles, and the slice census still named SETUP's `2e4:491d` (its `stricmp`).
The toy VM caches traces per (cs, entry ip). It drops them only on a GUEST
store into compiled code. Writing an EXEC'd image is a host write, so the
second child executed the first child's traces wherever their entry points
coincided. The direct run never showed this, because there FILE0001 sits at
110h and SETUP at 1896h.

The fix: `Machine.guestWrite` and the EXEC loader record every host-written
range. The session drops compiled programs under those ranges after each
service, and before each slice, using the same narrow `invalidateRange` that a
self-modify break uses (in 8 KB pieces, so a 64 KB read never flushes the whole
cache). This also covers a file read into a buffer that held code.

## Not the cause (ruled out)

- DOS/4GW and the 8259 ISR: FILE0001 never reached the DOS4GW EXEC.
- Memory: FILE0001's `AH=4Ah BX=FFFF` probe is refused, as on real DOS. It
  shrinks to 1780h paragraphs and EXECs DOS4GW at PSP 1A5Bh.
- `run-dos.js --keys` cannot drive the launcher menu. Setup flushes the key
  queue after the sound-card choice (AH=0Bh/07h), and the menu does not read
  queued keys. Use `--checkpoint=100m --checkpoint-keys=enter`, or the desktop
  driver.

## Reaching the title headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_omf2097 --log --guest-seconds=30 \
  --input=4:key:Enter,9:key:Enter,29.9:png:title.png
```

The first Enter picks "No Sound Card"; the second, "Regular Game". `--log`
prints the EXEC chain with guest times.
