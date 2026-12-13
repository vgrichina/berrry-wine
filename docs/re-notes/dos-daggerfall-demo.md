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

## Host cost (2026-12-12, dos-paged)

Three things made Daggerfall the slowest of the paged titles once paged code
compiled (fix 30 in `docs/dos-on-desktop.md`):

- **FindFirst/FindNext re-read the directory.** Every AH=4Fh listed the
  directory again, and `hostKey` re-resolved each entry with its own
  `readdir` + `lstat`: 40% of a 12 guest s profile was `readdir`. Host
  directories are immutable, so `dos.js` `hostListing` lists each one once.
- **Its renderer rewrites its own code.** In the dungeon, `268:1016a000`..
  `1016a3dc` store into code ~35,000 times a guest second: some operand
  patches (repaired in place, `repairProg` through the program's page map),
  more opcode changes and wide rewrites. Those physical pages turn volatile
  after 64 unrepaired drops (`CodeCache.pagedCodeDropped`) and run in
  `paging-exec.js`, whose blocks re-check their bytes per entry; it keeps
  running while the guest stays on them.
- **Unrolled stores overran the undo journal** from one block head (a
  `RuntimeError: unreachable` in `$pg_log`, right after "Go to Dungeon"):
  paged compiles now mark at least every 32 instructions and the journal is
  16 KB.

Most of the remaining dungeon time is that volatile renderer in
paging-exec.js. Evidence: `scratch/runs/20261212-dos-paged/`.

Final (same day): headless box 1925-2654 host CPU ms per guest second at 10
MIPS (JS blocks: 5194-6216); M1 Chrome reaches 6.3 of 10 (877 + 12 ms).
Its profile is now paged stores (`$pg_write` 16%, `$page_translate` 14%,
`$pg_xlate` 9%) and checkpoints (11%), so the next step is a write TLB hit
inside the REP/unrolled store paths, not more compile coverage. MIPS stays 10.

## Write TLB and the volatile renderer (2026-12-13, dos-vcpi)

- Fix 33 in `docs/dos-on-desktop.md`: pages that cannot take a TLB write
  entry keep their translation (bit 11), and `$pg_write` has a one-page
  path. Box numbers: `scratch/runs/20261213-dos-vcpi/` (`out2`, new vs
  new2).
- Determinism: each tree replays its route bit-identically (two runs, same
  frame log and handbacks). Old vs new TLB: identical PNGs, frame logs
  differ in 6 lines and handbacks by 1-5 (the date shown is 710 vs 709 at
  an early edge): the restart journal fills differently, so slices and
  replays end at slightly different guest times. So the guest work on a
  fixed route repeats exactly, yet the host cost stays bimodal on the box
  run to run within one tree (route g30 at 10 MIPS, base: 1861 / 887 /
  1950 ms per guest s; dos-vcpi: 1737 / 1123 / 918). The mode is host
  side (which code the engine has tiered up, or which pages are volatile
  when the dungeon starts), not guest work; not resolved.
- Why the renderer pages go volatile: memory at 29 guest s shows
  `16a300`..`16a3dc` is a table of 4-byte records (`61 xx yy 00`), not
  code, on the same page as the renderer's code. The repair refusals say
  so: "a decoded byte no op reaches was written at 16a330-16a353" (a block
  decoded past its last reached op into the table), plus "handler differs
  at 744b-744c" and "decoder refused the instruction at 744b". In this
  route only one page went volatile; the remaining `paging-exec.js` slices
  (8713 over the route) are refused sites `18:288f`, `18:28b3`, `18:2ae`
  (1555 each), `3e58:4679/467c` (1252), `268:1009ae16` (768). Next step:
  let a repair accept a write to decoded-but-unreached bytes by cutting
  the block before them, instead of dropping it.

Evidence: `scratch/runs/20261213-dos-vcpi/dag/`.
