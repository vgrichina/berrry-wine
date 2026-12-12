# The Elder Scrolls: Arena 1.06 (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared, heavily loaded laptop.

- App id: `dos_arena`, exe `A.EXE`, root `test/binaries/dos-games/arena/game/ARENA`.
- Arguments: the release's own `ARENA.BAT`, `-sa:220 -si:7 -sd:1 -ma:220 -mq:7
  -md:1 -ssbdig.adv -msbfm.adv` (SB digital at 220h/IRQ 7/DMA 1, SB FM music).
- Source: https://archive.org/download/arena-106/Arena106Setup.zip,
  SHA-256 `aed6d15d9cd29fde12464097fd73e0c9fa290d2a57979e84a1cc8ac0c3fb1fc7`.
  This is Bethesda's 2004 freeware release. The inner `Arena106.exe` is a RAR
  self-extractor; `unar` unpacks it to `ARENA/` (155 files).
- Desktop: `http://127.0.0.1:8080/?app=dos_arena`.

## Findings

- Yes/no popups confine the mouse with INT 33h AX=7/8 (for example y
  101..179 after a 0..198 screen range). The toy VM stretched the whole host
  screen into that rectangle, so a click on "Male" landed on "Female" and
  "Yes" landed on "No". Fixed generically: the driver keeps the widest range
  since the last reset as the coordinate grid and clamps to the current
  range (`mouse-callback.js` `screenInput`, `dos.js` int33,
  `test/test-toyvm-mouse-confine.js`).
- Files such as `brass.cif` and `menu.img` are reported missed. They live
  inside `GLOBAL.BSA`; the misses are the program's loose-file probe first.
- INT 33h AH=53h is called once and is unhandled; it has no visible effect.
- Character creation route to the starting cell (guest seconds):
  `30:key:Escape,33:key:s` (main menu, Start New), then `150:click:160:158`
  (Select class), `156:click:120:60` (Archer), Enter, name `vg`, Enter,
  `190:click:160:125` (Male), Enter, `203:click:60:80` (Hammerfell),
  `207:click:160:127` (Yes), Enter ×4, Enter at 250, `253:click:22:186`
  (Done), Enter, Enter, `275:key:s` (Save stats), `280:click:22:186`, then
  `283:click:14:55` plus 14 clicks on the strength arrow at 41:50 to spend
  the bonus points, `301:click:25:185` (Done), `305:key:s`, Enter,
  `314:click:25:185` (Done: enter the world), `361:key:Escape` (skip Ria
  Silmane's vision). The whole string is in the evidence's `arena-route.txt`.
- The starting cell ("You awaken to the drip of water...") is in play by
  about 362. Arrow keys turn and walk.
- Changed fps in the dungeon: about 5-8 while moving. Host 55-105 MIPS.
- Evidence: `scratch/runs/20261212T0150Z-dos-arena` (`final.log`, `final.json`, `g364..g384.png`).
