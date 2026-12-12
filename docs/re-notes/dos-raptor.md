# Raptor: Call of the Shadows, shareware episode 1 (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_raptor`, exe `RAP.EXE` (DOS/4GW Professional bound in, VGA mode 13h), root `test/binaries/dos-games/raptor/game`.
- Source: https://archive.org/download/Raptor-sw1/raptor.zip, SHA-256 `7efac1f87da66fb4d2e010a332b662c18773e58e077e83543f441023bfb10202` (Cygnus/Apogee shareware episode; the zip's `raptor/` folder was moved up to `game/`).
- Desktop: `http://127.0.0.1:8080/?app=dos_raptor`.

## Findings

- No toy VM change was needed. The shipped `SETUP.INI` already selects Sound
  Blaster (CardType 5, 220/7/1) for music and effects; the toy VM's SB and
  OPL both play (OPL key-ons and SB IRQs throughout).
- It looks for `C:\RAP.ETX` at startup and carries on without it.
- Menus: the **first** Enter after a menu appears is swallowed; a second
  one acts. Arrow keys cycle the hangar's targets (the label at the bottom
  names the current one): ArrowRight once from the start = FLY MISSION.
  A mouse click at the hangar door did nothing in the one run that tried it.
- Route: Space past the intro, Enter twice (new pilot), type a name and a
  callsign each followed by Enter, Enter for the difficulty, then in the hangar
  ArrowRight + Enter = Fly Mission, three Enters through the sector screen and
  the NAVCOM briefing ("BRAVO SECTOR WAVE 1"), then flight. Arrows move, left
  Ctrl fires.

## Numbers (10 guest MIPS)

In flight: 31-34 changed fps (steady about 32-33). Host 8-13 MIPS at load
60-150.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_raptor --guest-seconds=60 --seconds=300 \
  --input="20:key:Space,26:key:Enter,27.5:key:Enter,30:type:ACE,31:key:Enter,32:type:ACE,33:key:Enter,36:key:Enter,39:key:ArrowRight,40:key:Enter,43:key:Enter,46:key:Enter,50:key:Enter,55:down:ArrowLeft,57:up:ArrowLeft,57.5:down:ControlLeft,59:png:raptor.png,60:up:ControlLeft"
```

Evidence: `scratch/runs/20261211T2015Z-dos-raptor/` (`app-run.log`, `raptor-play.png`).
