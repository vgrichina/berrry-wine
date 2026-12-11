# Epic Pinball (shareware, Android table) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_epic_pinball` (`lib/apps.js`), exe `PINBALL.EXE`, root `test/binaries/dos-games/epic-pinball/game`.
- Source: https://archive.org/download/Epic-pinball-sw1/pinball.zip, SHA-256 `862505fdff3422116885fc4743ed09601a528bff1e5638ca43aeb043ad91a183` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_epic_pinball`.

## Findings

- VGA mode 13h, with Sound Blaster digital audio (540 SB IRQs in 30 s, peak 0.716). It worked without any toy VM fix.
- The `epN.exe` / `idN.dat` files it reports missing belong to tables that are not in the shareware release; that is expected.
- Route: Enter (1 player), Enter (table: Android), Enter (play game). The table intro scrolls for about 10 s, then shows "PRESS SPACE TO BEGIN". Space launches; the Shift keys are the flippers.

## Numbers

Table: 55-65 changed fps (the game's own 60-70 Hz scroll). Host speed: 34-39 MIPS (x3.4-3.9).

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_epic_pinball --guest-seconds=30 \
  --input="2:png:title.png,3:key:Enter,5:png:menu.png,6:key:Enter,9:key:Enter,20:key:Space,22:down:Space,23.5:up:Space,25:png:gameplay-1.png,26:key:ShiftLeft,26.4:key:ShiftRight,28:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-epic_pinball-dosdesk/` (2026-12-11).
