# The Elder Scrolls II: Daggerfall demo (DOS)

- Root `test/binaries/dos-games/daggerfall-demo/game`, exe `FALL.EXE`, args
  `z.cfg` (what `DAGGER.BAT` runs). Registered as `dos_daggerfall_demo`.
  Source in `test/binaries/SOURCES.md` (`daggerfall-demo`). The full game
  (GOG build) is a separate fixture, `daggerfall-gog.md`.
- DOS/4GW Professional with the virtual-memory manager (no `vm.vmc`, so a swap
  file `00000002.SWP` in the guest's writable C:), so it runs on the paged
  block path: ~3 host MIPS on the laptop, about 0.3x real time headless.
- OPL music from the shipped `DIG.INI`/`MDI.INI`.

## The "Go to Dungeon" click (fixed 2026-12-12, dos-stuck)

The demo menu ("Exit Demo / Character Generation / Go to Dungeon / ...") polls
INT 33h AX=03h ~1500 times a second, but a click did nothing and the cursor
never left (10,10). The program never resets the driver (no AX=00h); at
0.47 s it sets x 10..630 / y 10..460, places the cursor with AX=04h, then
sets x 0..310 / y 0..194 for its 320x200 screens. The INT 33h grid kept "the
widest range since the reset" (made for Arena, whose popups narrow the range
inside the screen), so host x=40, y=85 was mapped through 0..630 x 0..460 to
(82, 199) and clamped to the bottom edge. Now a range inside the grid only
confines, and a range reaching outside it is a new grid
(`dos.js` int33 AX=7/8; test `test/test-toyvm-mouse-confine.js`).

## Gameplay

Click "Go to Dungeon" at (40,85) at ~12 guest s: the first-person dungeon
with the demo's default-character notice. A click dismisses it; the arrows
walk and turn (a corridor to the left of the start). Changed frames are ~10
per guest second while moving.

Evidence: `scratch/runs/20261212T0700Z-dos-stuck/daggerfall/`.
