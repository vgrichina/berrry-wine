# Command & Conquer DOS demo (Westwood, 1995)

- Root `test/binaries/dos-games/cc-demo/game`, exe `C&C.EXE` (a stub that
  runs `GAME.DAT`, a DOS/4GW Professional "BW"-format exe with the VMM on:
  `vm.vmc`, swap `00000002.SWP`). Source in `test/binaries/SOURCES.md`
  (`cc-demo`).
- Runs paged at about 1-3 host MIPS on the laptop, so a minute of guest time
  is several minutes of wall time headless.

## "Run SETUP program first."

The game needs `CONQUER.INI`. `SETUP.EXE` (the same DOS/4GW program as
`RUNGAME.EXE`) cannot write it here: it exits at ~0.9 guest s with
"Impossible de charger les fichiers de la langue choisie sur le CD" after
missing `C:\_SETUP.ETX` and `6.FNT` (it expects the CD layout); `_SETUP.EXE`
asks to be run from Windows. So the file is seeded, with the keys the game
reads:

```
[Sound]
Card=0  IRQ=7  DMA=1  Port=544  BitsPerSample=8  Channels=1  Reverse=0  Speed=22050
[Language]
Language=0
[Intro]
PlayIntro=No
```

(one key per line, CRLF). `Card` is an HMI device id; the ids in
`HMIDRV.386` are at name+28h (sbdrv E000h, sbstdrv E001h, sbpro8m E00Fh,
sb168s E016h, sb1616m E017h, sb1616s E018h, gus8m E023h). Every non-zero
value tried (57344, 57368, 1-6) prints "Unable to initialize the sound
driver." with no SB port I/O and without opening `HMIDRV.386`/`HMIDET.386`,
so the loader fails before the driver; not traced. `Card=0` is silent.

With that seed: main menu ("Start New Game / Load Mission / Order Info /
Replay Introduction / Exit Game", DEMO 1.0A) at ~24 guest s; a click on Start
New Game at (160,40) opens the demo briefing ("Welcome to the Command &
Conquer demo ... PRESS ANY KEY TO CONTINUE"). Despite the text it takes a
mouse click, not a key: the game installs no keyboard handler (real-mode
vector 9 stays the BIOS's, DOS/4GW's gate 9 is unchanged) and never calls
INT 16h there, so keys queue unread. A click at (160,150) starts mission 1:
the MCV, infantry and $2000 credits on the beach, by mouse. Registered as
`dos_cc_demo`.

Evidence: `scratch/runs/20261212T0700Z-dos-stuck/`.

## Host cost on the compiled paged path (2026-12-12, dos-paged)

DOS/4GW's VMM code compiles now (dos-on-desktop.md fix 30): 337 host CPU ms
per guest second at 10 MIPS on the headless box (JS blocks: 5051), 564 at 20,
863 at 25. M1 Chrome at 20: 494 + 13 ms (49% spare), so 20 is the setting.
The bench's changed-frame counter reads 0 for this title (its page flips are
not seen), so whether more MIPS draws more is not measured.

## Pace against MIPS (2026-12-13, dos-vcpi)

`dos-app-run.js --frame-log` at 25 and 40 MIPS, clicks at 25 and 31 guest s
into mission 1: 449 common frames, and from 30 to 55 s the 40-MIPS run is a
constant 0.27-0.30 s ahead (a load offset), with the same 17-20 changed
frames per guest s. Gameplay is timer-paced, so more MIPS does not speed
the game up; the setting only needs enough headroom. Evidence:
`scratch/runs/20261213-dos-vcpi/pace/cc-play-*`.
