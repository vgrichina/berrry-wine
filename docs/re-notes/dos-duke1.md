# Duke Nukem, episode 1 "Shrapnel City" (shareware 2.0) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_duke1`, exe `DN1.EXE` (real mode, EGA mode 0Dh), root `test/binaries/dos-games/duke1/game`.
- Source: https://archive.org/download/DukeNukem/DukeNukum-EpisodeOne-SharpnelCityV2.01991apogeeSoftwareLtd.action.zip, SHA-256 `bb0cb973e4d7184ba4a803c4f3d8c6d6dfeb0a11691b8f840007cffd187e41af` (Apogee shareware episode, v2.0; the zip is the installed episode, not the installer).
- Desktop: `http://127.0.0.1:8080/?app=dos_duke1`.

## Findings

- No toy VM change was needed. PC speaker sound only (the game has no other
  card); the speaker plays.
- Files it looks for and creates itself: `KEYS.DN1`, `HIGHS.DN1`,
  `USERDEMO.DN1`, `SPEED.DN1`.
- Route: the opening screens, Enter for the main menu, `S` to start, a few
  Enters through Dr. Proton's story and the intro level, then the first level.
  Arrows move, left Ctrl jumps, left Alt fires.

## Numbers (10 guest MIPS)

In play: 16 changed fps steady (the game's own rate). Host 14-18 MIPS at load 20-60.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_duke1 --guest-seconds=37 \
  --input="8:key:Enter,12:key:s,20:key:Enter,22:key:Enter,24:key:Enter,26:key:Enter,28:key:Enter,31:down:ArrowRight,33:up:ArrowRight,33.5:key:ControlLeft,34:key:AltLeft,36:png:duke1.png"
```

Evidence: `scratch/runs/20261211T2010Z-dos-duke1/` (run2).
