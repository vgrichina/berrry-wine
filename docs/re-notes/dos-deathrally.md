# Death Rally 1.1 shareware (DOS), races

- Root `test/binaries/dos-games/deathrally/game`, exe `RALLY.EXE` (PMODE/W 1.24, packed). Registered as `dos_deathrally`.
- Source: https://archive.org/download/msdos_1ral11_shareware/msdos_1ral11_shareware.zip, SHA-256 `82880533f192b7bc44d227bd84b673ecb7583ce6be8f958528f6d012c5cbd733`.

## The "ESP Fatal Error 13" (fixed 2026-12-12, dos-stuck)

Not XMS, DPMI or VCPI: a CPU bug. PMODE/W runs raw (no VCPI, no DPMI host)
on all of XMS; its heap is a first-fit chain of dword headers (bit 31 used)
from 110000h, walked at 8:189B-18DD (selector 8, base 1100h).

The game's LZW decoder (868:159E68, 9-12-bit codes, 100h end, 101h clear)
reads codes with `lodsw; lodsb` at a flat ESI. Decoding the 640x480 loading
picture, ESI reached 1AFFFFh, and the toy VM's `$off_add` (byte-wise
fallback for an access straddling a 64K block, nonpaged) wrapped the low 16
bits and kept the rest, so the word's high byte came from 1A0000h. A JS
reference decode of the same input ends at exactly 4B000h bytes; the VM's
output diverged at 21569h, that code. The garbage decode overran the block
(868:15A031 `mov [edi],al; loop`), overwrote PMODE/W's next heap header at
2EFFF4h, every later allocation walked ~1.3M zero-size blocks and failed,
PMODE/W fell back to INT 21h AH=48h for every buffer, and the 19A2h one was
refused: exit 13.

Fix: `$off_add` wraps only an offset that fits in 16 bits; a 32-bit offset
adds (mirrored in `uop-ref.js` and the `lseg` case of `uop-ir.js`). Test
`test/test-toyvm-off-add32.js`.

## Reaching a race

Main menu from about 40 guest s (~31 changed fps). Enter (Start Racing),
Enter (Start a New Game) opens the Driver's Licence screen at ~58 s; letters
typed after that reach the nickname field (the earlier "keys never appear"
was keys sent before the field opened). Enter through the face, weapons,
welcome and sign-up screens (one every 4-6 s) reaches "Prepare to race" on
Rock Zone and the race at ~117 s; Enter dismisses its help box, and the car
drives with the arrows. Script: `45:key:Enter,58:key:Enter,62:key:V,63:key:G`,
then `key:Enter` at 66,70,74,80,84,90,96,102,108,121 and `down:ArrowUp` at 123.

Speed: the menus run at ~31 changed fps, a race at 3-7 at 10 MIPS. Raised
to **40 MIPS 486** (2026-12-12, run `scratch/runs/20261212T1045Z-dos-polish/`):
race window guest s125-141, changed fps 3.1 / 7.6 / 7.8 / 11.2 / 16 at
10 (386) / 20 / 25 / 30 / 40 (486), host CPU 72 / 123 / 144 / 131 / 196 ms per
guest s headless on the bench box. Chrome: M1 at 25 MIPS 150 + 13 ms per s
(84% spare), box at 40 162 + 14 (82%). At 10 the race ran slow: the first lap
had not ended 48 guest s after the lights, against 19-27 s laps at 20, 30 and
40 (`box/drspeed/`, a PNG every guest second). The same key times land on
different races at different speeds, so the tracks differ; still, the race
advances per drawn frame, and 16 fps is below the period machines'.

`SETUP.EXE` runs (Choose Sound Card menu) and writes `DR.CFG`.

Evidence: `scratch/runs/20261211T2050Z-dos-deathrally/` (before),
`scratch/runs/20261212T0700Z-dos-stuck/` (after).
