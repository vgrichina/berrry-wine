# Hexen: Beyond Heretic, 4-level demo (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_hexen_demo`, exe `HEXEN.EXE` (DOS/4GW 1.97), root `test/binaries/dos-games/hexen-demo/game`.
- Source: https://archive.org/download/ayers-software-repair-hexen-demo/hexen-demo.zip, SHA-256 `0c36b720a8488b14e5420d0add7345774784d7e0651f1655965fd12040fbfbcf`.
- Desktop: `http://127.0.0.1:8080/?app=dos_hexen_demo`.

## Findings

- Before the title, the demo prints "4 Level Demo Version / Press any key to
  continue" and reads a key with INT 21h AH=08h. DOS/4GW has hooked INT 15h
  by then, so a key reaches the BIOS buffer only through IRQ 1 and the INT
  15h hook. The toy VM stopped the session in the blocking read, so the IRQ
  never ran and every key was ignored. Fixed generically: IRQ 1 is delivered
  into the wait (`dos.js` `waitForKey`/`keyOnItsWay`, `dos-loop.js`; fix 13
  in dos-on-desktop.md). `--trace-int` in `dos-app-run.js` showed it: the
  last interrupt was `int 21h ax=800 ... (blocked on key)`.
- `HEXEN.CFG` is seeded with Heretic's sound lines (music 3 = OPL, sfx 3 =
  SB at 220h/IRQ 7/DMA 1). SB effects and OPL music both play.
- Unhandled, no visible effect: INT 15h AH=BFh x3, INT 21h AH=38h, INT 2Fh AH=16h, INT 33h AH=53h.

## Mouse (2026-12-12, dos-mouselock)

- DOOM's mouse code: INT 33h AX=0Bh and AX=03h once a tic, no range (`--int-census=33`). Entry `mouse: 'lock'`, `mouseScale: 5` (8192 mickeys a turn at the default `mouse_sensitivity` 5; the seeded `HEXEN.CFG` leaves it). Four 400 px sweeps of the 640-px window land 8 degrees short of the starting view, as 4 x 88 predicts.
- The left button attacks (the weapon swings). Evidence `scratch/runs/20261212T0520Z-dos-mouselock/` (`v-dos_hexen_demo-*.png`).

## Numbers (10 guest MIPS)

Winnowing Hall: 6-10 changed fps. Host 35-40 MIPS at load ~20.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_hexen_demo --guest-seconds=40 \
  --input="3:key:Space,12:key:Enter,20:key:Enter,22:key:Enter,24:key:Enter,26:key:Enter,32:down:ArrowUp,35:up:ArrowUp,39.5:png:hexen.png"
```

Evidence: `scratch/runs/20261211T1850Z-dos-hexen-demo-dosdesk/` (run5/run6/app).
