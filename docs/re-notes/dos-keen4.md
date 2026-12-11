# Commander Keen 4: Secret of the Oracle (EGA shareware v1.4) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared (heavily loaded) laptop. "Changed fps" counts distinct frames sampled at 70 Hz.

- App id: `dos_keen4` (`lib/apps.js`), exe `KEEN4E.EXE`, root `test/binaries/dos-games/keen4/game`.
- Source: https://archive.org/download/Keen4e-sw/keen4.zip, SHA-256 `d7834a9b3265a997951743b58282886966e555bc6bf71d92df4de17b6129c36b` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_keen4`.

## Findings

- No toy VM change was needed: Keen 4 runs on the fixes Keen 1 needed (INT 9 chaining, port 60h re-read).
- EGA mode 0Dh. AdLib music and effects (OPL key-ons from the title onwards); no Sound Blaster digital.
- Missing `CONFIG.CK4` / `SAVEGAM?.CK4` is normal: the game writes them.
- One unhandled call: INT 10h AH=10h x1 at startup (palette), no visible effect, as in Keen 1.
- Path: text-mode intro screen (8 s) -> Space -> title -> Space/Enter through the story -> Enter on the main menu starts a new game on the Shadowlands world map; arrows walk Keen.

## Numbers

Title 6-7 changed fps, story scroll 35, world map walking 9-27. Host 10.7 MIPS (x1.07 of
10) with the laptop at load ~20.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_keen4 --guest-seconds=30 \
  --input="8:key:Space,12:key:Space,14:png:title.png,16:key:Enter,20:key:Enter,22:key:Enter,26:down:ArrowRight,29:up:ArrowRight,29.5:png:map.png"
```

Evidence: `scratch/runs/20261211T1800Z-dos-keen4-dosdesk/` (2026-12-11).
