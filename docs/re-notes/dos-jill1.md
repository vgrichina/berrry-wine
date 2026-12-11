# Jill of the Jungle, episode 1 (shareware) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_jill1` (`lib/apps.js`), exe `JJFILE1.EXE`, root `test/binaries/dos-games/jill1/game`.
- Source: https://archive.org/download/jill1-sw/jill.zip, SHA-256 `facf6e4b448093514319895e4fd2bd0c466a8763f2b8a882339053fa30560889` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_jill1`.

## Findings

- `JILL.BAT` runs `JJFILE0.EXE`, a VGA episode picker, which writes `JJFILEB.BAT` = `jjfile1.EXE %1 %2 %3` and exits. The registry entry launches `JJFILE1.EXE` directly, since the toy VM has no COMMAND.COM to chain batch files. To check the picker, run `dos-app-run.js --app=dos_jill1 --exe=JJFILE0.EXE --save-files=DIR`.
- At startup the game detects hardware and then waits on the title screen for a key, polling INT 16h (213,000 polls in 3 s). With no key pressed it sits on the text-mode title forever. This is normal; it is not a hang.
- Space gets past the title, Enter opens the menu ("PLAY"), and Enter again starts on the map. Sound is AdLib music plus a Sound Blaster detection.

## Numbers

Gameplay: 18-56 changed fps. Host speed: 16 MIPS during gameplay on a loaded laptop; the poll loop on the title screen runs at about 8 MIPS (every poll is a host INT service).

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_jill1 --guest-seconds=18 \
  --input="2:png:title.png,3:key:Space,6:png:menu.png,7:key:Enter,11:key:Enter,13:down:ArrowRight,15:up:ArrowRight,15.2:key:AltLeft,16:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-jill1-dosdesk/` (2026-12-11).
