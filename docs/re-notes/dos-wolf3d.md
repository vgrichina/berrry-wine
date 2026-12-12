# Wolfenstein 3D (shareware v1.4, episode 1) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_wolf3d` (`lib/apps.js`), exe `WOLF3D.EXE`, root `test/binaries/dos-games/wolf3d/game`.
- Source: https://archive.org/download/wolf3dsw/wolf3dsw.zip, SHA-256 `76ee5e73e7d6341aefff620989bb5f828e9d295982afd5415b62dee7fe54eb64` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_wolf3d`.

## Findings

- VGA mode 13h raycaster. Music is AdLib (about 1000 OPL key-ons in 36 s); there are 3 Sound Blaster IRQs during detection.
- No toy VM fix was needed. A menu key looks "lost" only because the menu fades in and takes input from about guest 15 s onward, so presses before that do nothing. This is not an input bug. Use the `n` hotkey (New Game) at 16 and 17.5 s, then Enter three times (episode, difficulty, start).
- Missing `CONFIG.WL1` is normal (it is created on exit).

## Mouse (2026-12-12, dos-mouselock)

- In play it reads INT 33h AX=0Bh mickeys (~950 calls in 15 guest s) and AX=03h for the buttons; one AX=04h to the centre at the menu, no range (`--int-census=33`). So the entry is `mouse: 'lock'`.
- No `CONFIG.WL1` ships, so the defaults hold (mouse sensitivity 5): a mickey turns 1/16 degree, 5760 a turn. `mouseScale: 3.6`: four sweeps of 400 px of the 640-px window return to the starting frame exactly (each 90 degrees).
- `PollControls` caps turning at 100 units (5 degrees) a tic. Big motion events, a few per frame, trip it: four 400 px sweeps sent as 10 events each turned visibly short, as 30 events each they did not. A browser sends 60+ events a second, so only a flick over ~350 degrees a second loses turn, as on DOS.
- The left button fires (ammo 8 -> 7). Evidence `scratch/runs/20261212T0520Z-dos-mouselock/` (`v-dos_wolf3d-*.png`, `wolf-*.png`).

## Numbers

Gameplay: 24-31 changed fps while moving (bursts up to 68). Host speed: 26-40 MIPS on a quiet laptop; 9 MIPS with the laptop at load 20.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_wolf3d --guest-seconds=36 \
  --input="4:png:title.png,6:key:Space,9:key:Space,14:png:menu.png,16:key:n,17.5:key:n,19:key:Enter,22:key:Enter,25:key:Enter,27:down:ArrowUp,29:up:ArrowUp,29.2:down:ArrowLeft,29.8:up:ArrowLeft,30:down:ArrowUp,31:up:ArrowUp,31.5:key:ControlLeft,32:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-wolf3d-dosdesk/` (2026-12-11).
