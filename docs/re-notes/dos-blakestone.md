# Blake Stone: Aliens of Gold (shareware 2.1) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_blakestone`, exe `BS_AOG.EXE` (real mode, Wolf3D engine), root `test/binaries/dos-games/blakestone/game`.
- Source: https://archive.org/download/Bs-aog-sw1/bstone.zip, SHA-256 `74c9cc0aeddfc446d4066a7509be7b93fae13fd677f35c3350008fee37ee6f50`.
- Desktop: `http://127.0.0.1:8080/?app=dos_blakestone`.

## Findings

- No toy VM change and no config were needed. Music is AdLib.
- On first run the main menu's cursor sits on INSTRUCTIONS, not NEW MISSION.
  Enter there opens the 32-page "Quick Reference", and Escape from the menu
  asks "Quit to DOS?". Press Up twice before Enter.

## Mouse (2026-12-12, dos-mouselock)

- Wolf3D's mouse code: INT 33h AX=0Bh mickeys in play, AX=03h buttons, one AX=04h, no range (`--int-census=33`); entry `mouse: 'lock'`.
- No `CONFIG.BS1` ships; at the default sensitivity a mickey turns 1/16 degree (5760 a turn). A sweep of eight 720-mickey steps came back to the first frame only at the eighth. `mouseScale: 3.6`: four 400 px sweeps of the 640-px window return to the start frame exactly.
- The left button fires (the weapon recoils). Evidence `scratch/runs/20261212T0520Z-dos-mouselock/` (`v-dos_blakestone-*.png`, `blake-s*.png`).

## Numbers (10 guest MIPS)

Mission 1 floor 1: 10-14 changed fps. Host 68-126 MIPS.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_blakestone --guest-seconds=55 \
  --input="8:key:Enter,12:key:Enter,16:key:Enter,20:key:Enter,23:key:ArrowUp,24:key:ArrowUp,26:key:Enter,29:key:Enter,32:key:Enter,36:key:Enter,41:key:Enter,46:down:ArrowUp,49:up:ArrowUp,54.5:png:blake.png"
```

Enter at 26/29/32 is New Mission / mission 1 / difficulty, then the briefing
pages. Floor 1 is in play from about 45 s.

Evidence: `scratch/runs/20261211T1850Z-dos-blakestone-dosdesk/` (run4).
