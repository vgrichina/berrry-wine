# Lemmings (Psygnosis/DMA Design PC demo) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_lemmings` (`lib/apps.js`), exe `VGAL.EXE`, root `test/binaries/dos-games/lemmings-demo/game`.
- Source: https://archive.org/download/Lemmings_1020/lemmings.zip, SHA-256 `85799eaf5dcfc80ef86900f9aa4567adbc9cc4e60111a96522b84ab2aa3e2d45` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_lemmings`.

## Findings

- `VGAL.EXE /v` selects VGA; the menu is in mode 10h/0Dh. Music is AdLib.
- Blocker, fixed: the menu reads keys with blocking INT 16h AH=00h. With no key waiting, the toy VM answered AX=0. Lemmings took that as a key and discarded it, so later keys were ignored. Blocking reads now wait for a real key (`keyRetry`).
- The mouse works through INT 33h: the game sets the range to 8..328 x 8..200 and installs a callback. `--mouse` prints that state.
- Route: `1` picks the 1-player key choice. Click the level preview to start, and click again to dismiss the briefing.

## Numbers

Level: 15-17 changed fps (the game's own tick). Host speed: 32 MIPS on a quiet laptop.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_lemmings --guest-seconds=27 --mouse \
  --input="2:png:title.png,3:key:1,10:png:menu.png,16:click:160:100,21:click:160:100,26:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-lemmings-dosdesk/` (2026-12-11).
