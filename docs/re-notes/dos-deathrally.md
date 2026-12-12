# Death Rally 1.1 shareware (DOS), blocked

- Root `test/binaries/dos-games/deathrally/game`, exe `RALLY.EXE` (PMODE/W 1.24, packed). Not registered.
- Source: https://archive.org/download/msdos_1ral11_shareware/msdos_1ral11_shareware.zip, SHA-256 `82880533f192b7bc44d227bd84b673ecb7583ce6be8f958528f6d012c5cbd733`.

## Where it stops

Text banner, "Loading music & effects", the 640x480 title "Now loading the
game", then exit 13: "ESP Fatal Error 13: Unable to allocate sufficient amount
of Heap Memory!" (about 35 guest s).

- PMODE/W queries XMS (08h: 3BC0h KB), allocates all of it (09h) and locks it
  (0Ch); that succeeds.
- Then every game buffer arrives as real-mode INT 21h AH=48h (sizes A7h, A0h,
  30h, 60h, 8Dh, 1800h, 600h x3, 1A3h, 4B00h = 640x480, 2E0h, 517h, 19A2h
  paragraphs), about 637 KB in total, more than any DOS has. The 19A2h one is
  refused, then the game frees everything and quits.
- Same allocations with SETUP's sound card set to None, so not the ESP sound
  driver.
- So PMODE/W's extended pool is apparently never used for these. Unknown why;
  the extender is packed and was not traced.

`SETUP.EXE` runs (Choose Sound Card menu) and writes `DR.CFG`.

Evidence: `scratch/runs/20261211T2050Z-dos-deathrally/` (run7 has the
INT 21h/2Dh trace with CX/DX, run8 the sound=None run).
