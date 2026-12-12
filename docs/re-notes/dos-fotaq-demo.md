# Flight of the Amazon Queen, PC demo (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_fotaq_demo`, exe `QUEEN.EXE` (DOS/4GW), root `test/binaries/dos-games/fotaq-demo/game`.
- Source: https://archive.org/download/FlightOfTheAmazonQueen/queen_demo.zip,
  SHA-256 `8d4116c65294828b2fe87682d42f1e8bdadd6459f7d706f8e611eb3cf9334e65`.
- Desktop: `http://127.0.0.1:8080/?app=dos_fotaq_demo`.
- The full game is freeware too (ScummVM's `FOTAQ_Floppy.zip`), but that
  release has only the data and no DOS executable, so it cannot run here.

## Findings

- The demo starts in text mode with "Enter music device: 0 None / 1 Adlib /
  2 SoundBlaster / 3 Roland" and blocks on a key. Press `2`. It looks for
  `c:/queen.sav/queen.cfg`, a path inside a directory, which `dos.config`
  cannot seed, so the desktop user answers the prompt.
- Then the PC Games demo title, the Renegade logo and the intro cutscene.
  Gameplay with the verb bar is on screen by about 100 guest seconds.
  Hovering the chest shows "look at chest", and Joe walks to a clicked point.
- OPL music works (about 5,400 key-ons). The demo plays no digital sound (sb-irqs 0).
- The drawn cursor sits somewhat up and left of the host point (a click at
  200:120 drew the cursor near 165:105). The program sets no INT 33h range,
  so the driver's default 0..639 grid is used with ratio 8/16. Not pursued.
- Changed fps in play: about 5-10. Host MIPS 30-58.
- Evidence: `scratch/runs/20261212T0140Z-dos-fotaq-demo`.
