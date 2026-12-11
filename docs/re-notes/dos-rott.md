# Rise of the Triad: The HUNT Begins (shareware 1.3) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_rott`, exe `ROTT.EXE` (DOS/4GW), root `test/binaries/dos-games/rott/game`.
- Source: https://archive.org/download/rott_shareware/ROTT.zip, SHA-256 `d4c7d8b2289d8edf238d889149ea9aa253bccb776b89950d5c3b7c2ab00cb2cd`.
- Desktop: `http://127.0.0.1:8080/?app=dos_rott`.

## Findings

- No toy VM change was needed.
- The shipped `SOUND.ROT` has `MusicMode 0` / `FXMode 0` (off). The entry
  seeds the lines SNDSETUP writes for a Sound Blaster (mode 2) and leaves the
  shipped file out of the file list. The card is `SBType 6` (SB16) at
  220h/IRQ 7/DMA 1/5. SB effects and OPL music both play.
- Unhandled, no visible effect: INT 15h AH=BFh x3, INT 21h AH=38h and
  AH=2Dh, INT 2Fh AH=16h.
- The level load ("The HUNT Begins" screen) takes about 20 guest seconds at
  10 MIPS with sound on.

## Numbers (10 guest MIPS)

E1A1: 5-12 changed fps while moving. Host 29-32 MIPS at load ~20.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_rott --guest-seconds=58 \
  --input="8:key:Enter,12:key:Enter,16:key:Enter,20:key:Enter,40:key:Enter,45:down:ArrowUp,48:up:ArrowUp,49:key:ControlLeft,57.5:png:rott.png"
```

Enter x4: New Game, player, difficulty. The level is in play from about 44 s.

Evidence: `scratch/runs/20261211T1850Z-dos-rott-dosdesk/` (run3, app).
