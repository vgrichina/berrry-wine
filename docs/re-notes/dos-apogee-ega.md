# Cosmo's Cosmic Adventure ep. 1 and Duke Nukem II (DOS, Apogee EGA shareware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- `dos_cosmo1`: `COSMO1.EXE`, root `test/binaries/dos-games/cosmo1/game`. Source: https://archive.org/download/cosmo1-sw/cosmo1.zip, SHA-256 `348a94fc9840a2f3f855f82736862591e45f88853761acbd6c2e39eb5159b9cc`.
- `dos_duke2`: `NUKEM2.EXE`, root `test/binaries/dos-games/duke2/game`. Source: https://archive.org/download/duke-nukem2-sw/duke2.zip, SHA-256 `bfdbce313b174d9dd56f5a543696fa5ed6132155aa9d12983605d802aaa2d38d`.
- Desktop: `http://127.0.0.1:8080/?app=dos_cosmo1`, `http://127.0.0.1:8080/?app=dos_duke2`.

## Findings

- Both are EGA mode 0Dh games that page-flip with INT 10h AH=05h. The toy VM
  applied the text-mode page formula, which put page 1 at CRTC start 800h
  instead of 2000h. The playfield came out shifted 51 rows and 64 pixels
  after the first flip: in Duke II after the first shot, and in Cosmo on
  entering level 1. It was fixed generically (`dos.js` `setGraphicsPage`,
  fix 14 in dos-on-desktop.md). `dos-app-run.js --json` now records the CRTC
  start with every screenshot, and `--trace-io=3d4,3d5` showed no CRTC writes
  at the moment of the flip. Together these pointed to the BIOS call rather
  than to the ports.
- Sound is AdLib (OPL key-ons) plus PC speaker effects. Nothing to configure.
- Cosmo: walking into the first hint globe opens a "Cosmic Hint" box. It
  takes a key once its text has finished typing.

## Numbers (10 guest MIPS)

- Cosmo, level 1: 11-17 changed fps. Host 60-96 MIPS.
- Duke II, level 1: 15-16 changed fps. Host 54-68 MIPS.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_cosmo1 --guest-seconds=42 \
  --input="5:key:Enter,8:key:b,12:key:Enter,16:key:Enter,20:key:Space,24:key:Space,30:key:Space,34:key:Enter,36:down:ArrowLeft,38:up:ArrowLeft,41.5:png:cosmo.png"
node tools/toyvm/dos-app-run.js --app=dos_duke2 --guest-seconds=45 \
  --input="8:key:Enter,12:key:Enter,16:key:Enter,20:key:Enter,24:key:Enter,28:key:Enter,32:key:Enter,35:down:ArrowRight,38:up:ArrowRight,39:key:ControlLeft,44:png:duke2.png"
```

Evidence: `scratch/runs/20261211T1830Z-dos-cosmo1-dosdesk/`, `scratch/runs/20261211T1830Z-dos-duke2-dosdesk/`.
