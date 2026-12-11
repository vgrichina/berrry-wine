# Scorched Earth 1.5 (shareware) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_scorch` (`lib/apps.js`), exe `SCORCH.EXE`, root `test/binaries/dos-games/scorch/game`.
- Source: https://archive.org/download/scorch15/scorch15.zip, SHA-256 `74cd3c4374fe9092484e8e5f9a55ecb863bae769c4f7a8714f4aa23239820969` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_scorch`.

## Findings

- Runs in mode X 360x480 (the canvas forces 4:3) and reaches a round: two players, aiming, firing, craters. Sound is PC speaker.
- Speed blocker, fixed: the main loop rewrites a few code bytes between a handful of values. That made its paragraph "volatile", and it was recompiled about 400,000 times in a few guest seconds. The volatile compile memo reuses a compile whose covered bytes still match: 403,486 of 403,490 reused, the frame hash unchanged, and wall time down from 9.1 s to 4.9 s.
- Still the slowest title (14-23 MIPS quiet, about 3 MIPS with the laptop at load 25). The menus poll INT 33h and INT 21h in a tight loop, and each poll is a host handback.
- Ruled out: an "erratic Enter" in the player-name dialog. Enter in the name field moves focus to Done (Done shows a cyan hotkey letter), and a second Enter presses it. A name typed while Done has focus is dropped, as on real DOS. So the route is: type the name, Enter, Enter.
- The mouse reads relative mickeys and sets no range, so absolute clicks land offset. Drive the game with keyboard hotkeys (`s` starts; Space fires; arrows aim).

## Numbers

Menus: 70 changed fps (palette animation). Round: static between shots, and a shot animates at about 34. Host speed: 14-23 MIPS on a quiet laptop.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_scorch --guest-seconds=38 \
  --input="5:png:title.png,9:key:s,12:type:al,14:key:Enter,16:key:Enter,20:type:bo,22:key:Enter,24:key:Enter,30:png:round.png,33:key:Space,37.8:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-scorch-dosdesk/` (2026-12-11).
