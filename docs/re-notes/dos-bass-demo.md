# Beneath a Steel Sky, DOS demo (blocked)

Run by the toy VM: see [../dos-on-desktop.md](../dos-on-desktop.md). Not registered.

- Exe `SKY.EXE`, root `test/binaries/dos-games/bass-demo/game`.
- Source: https://archive.org/download/BaSSV0109Demo/BaSS_v0267_Demo.ZIP,
  SHA-256 `23e6f7fb3a363f046688fdb61e14cdb7cf31a82d1ed7c5452f9cb9f49be44414`
  (the same item also has `BaSS_v0109_Demo.zip`, `4e5a7cfa...cbb14`).
- The full game is freeware (ScummVM's `BASS-Floppy-1.3.zip`), but that
  release has only the data and no DOS executable.

## Findings

- `SKY.EXE` carries the "DOS extender Copyright 1991 1993 by Doug Huffman"
  (XMS/VCPI/DPMI). Its probes: DPMI INT 2Fh AX=1687h is unhandled, INT 67h
  DE00h returns 84h (no VCPI), XMS through the INT 2Fh entry works (query,
  alloc, lock), and INT 15h AH=88h returns 0.
- The program then jumps to 110:0297, in a code/data area it rewrote itself
  (`pop dword [0x296]`). INT 21h AH=3Fh is issued from 18f:0 with BX=011Ah
  and fails with error 6 (invalid handle). Execution then slides through
  zeros at 18f:xxxx to `fe fe` at 18f:4ADE, which single-steps forever at
  about 0.1 host MIPS.
- CR0 stays 10h throughout: it never enters protected mode, so this is not
  the paging slow path.
- Runtime bytes at linear 1396h are `21 01 00 f0 00 00 8f 01 00 32 ba 04 cd 21`;
  the file has `8b d7 5f 83 c2 02 1e 06 1f b8 00 3d cd 21` there. Something
  overwrote the extender's open-file code before it ran. Root cause not found
  (time-boxed).
- Evidence: `scratch/runs/20261212T0130Z-dos-bass-demo`.
