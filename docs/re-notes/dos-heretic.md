# Heretic (shareware 1.2) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_heretic` (`lib/apps.js`), exe `HERETIC.EXE` (DOOM engine, DOS/4GW), root `test/binaries/dos-games/heretic/game`.
- Source: https://archive.org/download/hereticsw/hereticsw.zip, SHA-256 `6333fc7e4d9c742c04da7469169643949d10d3d624ec270ed9347d6081381d98` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_heretic`.

## Findings

- No toy VM change was needed: it runs on the fixes DOOM needed (8259 ISR reads, DMX timer).
- `HERETIC.CFG` is seeded with the lines SETUP writes for a Sound Blaster at 220h/IRQ 7/DMA 1 (music device 3 = OPL, sfx 3 = SB), as DOOM's `DEFAULT.CFG` is. Keys are not in the seed: like DOOM, a missing key line keeps the built-in default.
- "Missed" `heretic.wad`, `texture1.lmp`, `texture2.lmp`, `pnames.lmp` are normal probes; the shareware WAD is `HERETIC1.WAD`.
- Unhandled, no visible effect: INT 15h AH=BFh x3, INT 21h AH=38h, INT 2Fh AH=16h, INT 10h AH=6Fh/5Fh (video-card probes), INT 33h AH=53h.

## Numbers

At 10 guest MIPS: E1M1 9-13 changed fps, with SB effects and OPL music (703 SB IRQs, 1478 key-ons in 40 s). Host 21.8 MIPS at load ~200.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_heretic --mips=10 --guest-seconds=40 \
  --input="18:key:Escape,19:key:Enter,21:key:Enter,23:key:Enter,25:key:Enter,31:down:ArrowUp,34:up:ArrowUp,34.5:key:ControlLeft,39.5:png:e1m1.png"
```

Escape opens the menu, Enter x3 is New Game / City of the Damned / skill; E1M1 starts at about 25 s.

Evidence: `scratch/runs/20261211T1810Z-dos-heretic-dosdesk/`.
