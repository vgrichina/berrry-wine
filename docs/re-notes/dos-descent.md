# Descent 1.2 shareware (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_descent`, exe `DESCENT.EXE` (DOS/4GW Professional, VGA mode 13h), root `test/binaries/dos-games/descent/game`.
- Source: https://archive.org/download/ayers-software-repair-descent/descent-sw.zip, SHA-256 `3c5bb4c5a6a50238b2b05eac943953e547cbef3fc3f0cd1f52e2e42b36315377`.
- `DESCENT.EXE` is not in the archive. Its `RESTORE.BAT` binds it:
  `4GWBIND 4GWPRO.EXE DESCENT.UBN DESCENT.EXE`. That was run once under the
  toy VM (`--exe=4GWBIND.EXE --args=... --save-files=DIR`) and the output
  copied into `game/`: SHA-256 `a5a49b10…ab38`, 1042705 bytes (full hash in
  `test/binaries/SOURCES.md`). `SETUP.UBN` was not bound.
- Desktop: `http://127.0.0.1:8080/?app=dos_descent`.

## Findings

- No toy VM change was needed.
- **No sound.** There is no `DESCENT.CFG`, so the HMI drivers
  (`HMIDRV.386`) stay unconfigured; making one needs the bound `SETUP.EXE`.
  Not done.
- The "Loading data" files it reports as missed (`*.pof`, `*.pcx`,
  `BITMAPS.TBL`, …) are probed on disk first and then come out of
  `DESCENT.HOG`. They are not a problem.
- The pilot-name prompt reads scan codes from its own keyboard handler.
  `type:` text events did not reach it; `key:a` etc. did.
- Route: wait for the name prompt (about 20 guest s), type a name with `key:`
  events and Enter, Enter for "Keyboard only", Enter for New Game, Enter for
  Rookie, then **one** Esc to skip the briefing (a second Esc opens "Abort
  game?" in the level). Arrows turn, Ctrl fires.

## Numbers (10 guest MIPS)

In the level: 7-12 changed fps while turning (the 3D renderer at 10 MIPS).
Host 17-28 MIPS.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_descent --guest-seconds=60 --seconds=300 \
  --input="21:key:a,21.5:key:c,22:key:e,24:key:Enter,28:key:Enter,32:key:Enter,36:key:Enter,46:key:Escape,50:down:ArrowUp,52:up:ArrowUp,52.5:down:ControlLeft,55:up:ControlLeft,55.5:down:ArrowLeft,58:png:descent.png,59:up:ArrowLeft"
```

Evidence: `scratch/runs/20261211T2100Z-dos-descent/` (`app-run.log`, `descent-b.png`).
