# Commander Keen 1: Marooned on Mars (shareware v1.31) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_keen1` (`lib/apps.js`), exe `KEEN1.EXE`, root `test/binaries/dos-games/keen1/game`.
- Source: https://archive.org/download/keen1-sw/keen1.zip, SHA-256 `a823802afb03ab3878122370de43ff25dd721df3da2538a4d54951787d63be10` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_keen1`.

## Findings

- EGA mode 0Dh; sound is PC speaker only (no AdLib in Keen 1).
- Hooks INT 9, reads port 60h itself, then chains to the BIOS handler. That chain was the blocker: the BIOS IRQ1 code read port 60h a second time, which consumed the 48h after an E0h prefix. Keen never saw arrow make codes and did not move on the map. Fixed in `dos.js` `keyboardIrqPath` (a re-read inside the IRQ returns the same byte, as the 8042 does), with a duplicate-INT 16h-key guard in `biosKeyboardScan`.
- Missing file `CTLPANEL.CK1` is normal; the game creates it to save its configuration.
- One unhandled call: INT 10h AH=10h (palette) x1, during startup. It shows no visible effect.
- Entering a level: walk onto the level marker and press Ctrl. The first level is the dome just right of the start position. The level then plays: walking and jumping (Ctrl) both work.

## Numbers

Map: 9-16 changed fps. In-level scrolling: up to 24. Host speed: 28-40 MIPS (x3-4 of realtime) on a quiet laptop.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_keen1 --guest-seconds=26 \
  --input="3:png:title.png,4:key:Enter,7:key:Enter,9:png:map.png,10:down:ArrowDown,10.6:up:ArrowDown,10.8:down:ArrowRight,14:up:ArrowRight,14.2:down:ArrowUp,14.5:up:ArrowUp,14.6:down:ArrowRight,15.5:up:ArrowRight,16:key:ControlLeft,22:down:ArrowRight,23:up:ArrowRight,23.2:key:ControlLeft,23.5:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-keen1-dosdesk/` (2026-12-11).
