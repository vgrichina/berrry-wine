# Halloween Harry 1.2 (shareware) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_hharry`, exe `HH1.EXE` (real mode, VGA mode 13h), root `test/binaries/dos-games/hharry/game`.
- Source: https://archive.org/download/Halloween-harry-sw1/harry.zip, SHA-256 `4de20c383e42815481047fe5e37be7b90a2f3f991f586cd277e6b77bd542c847` (Apogee/SubZero shareware episode).
- Desktop: `http://127.0.0.1:8080/?app=dos_hharry`.

## Findings

- No toy VM change was needed.
- With no `HARRY.CFG` the game opens its own configuration screen (Sound
  Blaster / PC Speaker / No Sound, Music, Turbo). Choosing Sound Blaster
  without `BLASTER=` shows "You do not have your BLASTER environment variable
  set or it is invalid". The entry sets `BLASTER=A220 I7 D1 T3` and seeds the
  50-byte binary `HARRY.CFG` that screen writes for Sound Blaster + music
  (captured with `--save-files`; every byte is below 0x80, so the registry's
  text seed, UTF-8 encoded, is byte-exact). SB digital effects play; no OPL
  key-ons were seen in the first level.
- Route: Enter through the SubZero/Apogee logos and the intro ("Space
  Station Liberty"), "Play Game" on the Infoboy menu, Mission 1 "Office
  Block", then zone 1.1. Arrows move, left Ctrl fires the flame-thrower.
- Unhandled, no visible effect: INT 15h AH=C4h x19 (PS/2 programmable option select).

## Numbers (10 guest MIPS)

Zone 1.1: 28-32 changed fps. Host 27-37 MIPS at load 20-60.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_hharry --guest-seconds=39 \
  --input="4:key:Enter,7:key:Enter,10:key:Enter,13:key:Enter,16:key:Enter,19:key:Enter,21:key:Enter,24:key:Enter,27:key:Enter,30:key:Enter,33:down:ArrowRight,35:up:ArrowRight,35.2:down:ControlLeft,36:up:ControlLeft,36.1:png:harry.png"
```

Evidence: `scratch/runs/20261211T2030Z-dos-hharry/` (run2/run3 config capture, run6 gameplay).
