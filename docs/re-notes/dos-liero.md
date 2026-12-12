# Liero 1.33 (DOS freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_liero`, exe `LIERO.EXE` (real mode), root `test/binaries/dos-games/liero/game`.
- Source: https://archive.org/download/suomipelit-liero133.zip/liero133.zip, SHA-256 `2bf1da9d5a4859c70bd1396afceef65dac3262a3fe7ece1b502084b474f5fc55` (freeware, Joosa Riekkinen).
- Desktop: `http://127.0.0.1:8080/?app=dos_liero`.

## Findings

- No toy VM change was needed.
- Liero finds its Sound Blaster only through `BLASTER=`; without it it prints
  "BLASTER environment variable error / Using no sound". The entry sets
  `env: ['BLASTER=A220 I7 D1 T3']` (the toy VM's card); SB effects play.
  The toy VM deliberately sets no global `BLASTER=` (dos.js installEnvironment).
- The title waits for a key; guest time stands still until one arrives, so
  script times are relative to the first key.
- Two players share the keyboard. Weapon select: each player moves to
  "DONE!" (6 rows down from "Randomize": player 1 `F`, player 2 `ArrowDown`)
  and presses FIRE (player 1 left Ctrl, player 2 right Ctrl).
- Default keys (LIEROENG.TXT): P1 D/G move, R/F aim, left Ctrl fire, left
  Shift change weapon, left Alt jump; P2 arrows, right Ctrl fire, right Alt
  change, right Shift jump. `liero.opt`/`LIERO.DAT` are created on exit; their
  absence means defaults.
- The play field only changes when something moves, so the changed-frame
  count is 0 while both worms stand still; it is not a hang.

## Numbers (10 guest MIPS)

Menu and weapon select 70 changed fps (palette cycling); in play 20-35 while
worms move and fire. Host 25-45 MIPS at load 20-60.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_liero --guest-seconds=33 \
  --input="1:key:Enter,7:key:Enter,11:key:f,11.5:key:ArrowDown,12:key:f,12.5:key:ArrowDown,13:key:f,13.5:key:ArrowDown,14:key:f,14.5:key:ArrowDown,15:key:f,15.5:key:ArrowDown,16:key:f,16.5:key:ArrowDown,18:key:ControlLeft,19:key:ControlRight,23:down:g,25:up:g,31:down:ControlRight,32:up:ControlRight,32.1:png:liero.png"
```

Evidence: `scratch/runs/20261211T2000Z-dos-liero/` (run5: player 2 fires,
"Reloading..."; run3/run4 player 1 digs).
