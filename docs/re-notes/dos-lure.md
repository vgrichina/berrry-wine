# Lure of the Temptress (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_lure`, exe `Lure.exe` (real mode, VGA mode 13h), root `test/binaries/dos-games/lure/game`.
- Source: https://downloads.scummvm.org/frs/extras/Lure%20of%20the%20Temptress/lure-1.1.zip,
  SHA-256 `f3178245a1483da1168c3a11e70b65d33c389f1f5df63d4f3a356886c1890108`.
  This is Revolution's 2003 freeware release; it carries the original PC DOS
  executable as well as the data, and `LICENSE.txt` allows free redistribution.
- Desktop: `http://127.0.0.1:8080/?app=dos_lure`.

## Findings

- No configuration is needed. It detects AdLib by itself and plays OPL music
  (about 300 key-ons in the first minute, audio peak 0.066).
- The Virgin logo comes first, then the title at about 25 guest seconds.
  Escape at 30 skips the intro, and Diermot's cell is on screen by 45.
- Mouse: the program programs a 0..639 × 0..198 range. Clicks walk Diermot:
  `41:click:230:170` sends him right, `48:click:100:170` sends him to the door.
- Changed fps in play: about 12-14. Host MIPS 20-29 on the loaded laptop.
- Headless route: `--app=dos_lure --guest-seconds=60 --input=30:key:Escape,41:click:230:170,48:click:100:170`.
- Evidence: `scratch/runs/20261212T0120Z-dos-lure`.
