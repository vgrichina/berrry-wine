# Tyrian 2000 (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_tyrian2000` (`lib/apps.js`), exe `tyrian.exe`, root `test/binaries/dos-games/tyrian2000/game`.
- Source: https://archive.org/download/Tyrian2000/tyrian2000.zip, SHA-256
  `5f75b877b4a00fdfc7ba728fbaf7150b23508b58d714592e64e245a00cc58a2c`. Freeware since 2004.
- On the desktop list since the toy VM fixes 9-12 in `docs/dos-on-desktop.md`.

## What runs

- `tyrian.exe` is a launcher that runs `file0001.exe`, a Borland Pascal 16-bit
  protected-mode program on `RTM.EXE` + `DPMI16BI.OVL` (Borland's own DPMI
  host, which runs on the emulated machine at ring 0 and the game at ring 3).
- Startup text: `Mouse Detected. SoundBlaster active, DSP Version 04.00,
  SB port $0000, Interrupt 0`. The port/IRQ line is what the shipped
  `TYRIAN.CFG` (28 bytes, binary, written by `SETUP.EXE`) says, not a probe;
  a `BLASTER=A220 I7 D1` environment does not change it. Music is AdLib/OPL
  (thousands of key-ons per minute) and is audible; SB digital effects are
  not confirmed (2-3 SB IRQs per run). Writing a matching `TYRIAN.CFG` through
  `dos.config` is the way to try, once its layout is known.
- Unhandled and harmless: INT 1Ah AH=04h/12h, INT 2Fh AH=16h/FBh, INT 21h
  AH=2Bh/34h/5Dh, INT 0Fh AH=08h/10h/ADh.

## Headless route to level 1

`node tools/toyvm/dos-app-run.js --app=dos_tyrian2000 --guest-seconds=65 --input=...`
(times are guest seconds):

| t | input | screen |
|---|---|---|
| 1 | - | the startup text above |
| 6 / 10 | - | Eclipse logo / title menu (Start New Game) |
| 12.5, 16.5, 20.5, 24.5 | Enter x4 | Start New Game, 1 Player Full Game, Episode 1, Normal |
| 28 | - | Game Menu (Data / Ship Specs / Upgrade Ship / Options / Start Level) |
| 29-30.8, 31.5 | Down x4, Enter | Start Level -> Next Level map |
| 34 | Enter | level 1 "Tyrian" starts, "Good luck..." |
| 44-58 | Left, Space held, Right | ship moves and fires; enemies and scrolling |

At 10 MIPS the host ran this at about 62 MIPS (x6 of the 10 MIPS target) on a
4-vCPU box; in-level the game repaints 15-30 distinct frames per guest second
in the sampler (its own frame rate is higher; the sampler is not an fps meter).

## Blockers found and fixed (toy VM, not per game)

All in `docs/dos-on-desktop.md`, fixes 9-12:

- It used to stop at `protected transfer stopped: reason 8 ... exception
  delivery not implemented`: DPMI16BI's ring-3 callbacks are HLTs that must
  #GP to ring 0, and its NE segments are created not-present and loaded from
  #NP. Both need deliveries with an error code and a ring change, which the
  module now posts to the host's checked delivery.
- LDT selector 407h was checked against the GDT limit (3FFh) and read as a
  real-mode paragraph, so file reads went to linear 4070h.
- The title music never let the game run: the AdLib driver's PIT waits each
  cost a whole timer period because channel 0 only moved at slice dates.

## µop loop functions, on for this entry (dos-apps, 2026-12-13)

- `lib/apps.js` gives the entry `dos.uop: 'loopfn'`: the toy VM's µop tier
  (`tools/toyvm/uop-live.js`, engine `loopfn`, every optimizer pass, the
  cold-head gate at 30k, top 8 of 16 heads, 2M-dispatch windows). It is the
  arm `docs/toyvm-jit-levers.md` (sixth round) measured, now per app:
  `lib/dos-app.js` `uopSpec` turns `dos.uop` into LiveRun's `uop` option, and
  the page (`lib/dos-app.js`) and `tools/toyvm/dos-app-run.js` both hand it
  over. Every other DOS entry has none (DOOM loses 6% with it).
  `dos-app-run.js --uop=off` runs the L1 arm.
- Box (4 vCPU x86-64, `perf stat`, 3 interleaved reps, the 56-guest-s route
  above at 20 MIPS 486): guest RAM hash, dispatch count (1,120,000,002) and
  every second's changed-frame count identical in all 9 runs. Host CPU over
  guest s 40-56 (play), median: off 2829 ms, entry 1909 ms (-32.5%), the
  sixth round's hook path 1847 ms (-34.7%). instructions:u over the whole run,
  boot and menus included: off 87.28G, entry 79.71G (-8.7%). 9-10 heads,
  214.5M steps in loop functions.
- Evidence: `scratch/runs/20261213-dos-apps/` (`box/ab.jsonl`).
