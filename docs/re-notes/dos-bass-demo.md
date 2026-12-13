# Beneath a Steel Sky, DOS demo

Run by the toy VM: see [../dos-on-desktop.md](../dos-on-desktop.md). Registered as
`dos_bass_demo` (25 MIPS 386), on the desktop.

- Exe `SKY.EXE`, root `test/binaries/dos-games/bass-demo/game`.
- Source: https://archive.org/download/BaSSV0109Demo/BaSS_v0267_Demo.ZIP,
  SHA-256 `23e6f7fb3a363f046688fdb61e14cdb7cf31a82d1ed7c5452f9cb9f49be44414`
  (the same item also has `BaSS_v0109_Demo.zip`, `4e5a7cfa...cbb14`).
- The full game is freeware (ScummVM's `BASS-Floppy-1.3.zip`), but that
  release has only the data and no DOS executable.

## Status (2026-12-12)

Runs: Virgin logo at ~3 guest s, then the opening factory scene (catwalk,
characters walking) with OPL music, 12-16 changed frames per guest second at
10 MIPS. Headless:

    node tools/toyvm/dos-app-run.js --root=test/binaries/dos-games/bass-demo/game \
      --exe=SKY.EXE --guest-seconds=30 --seconds=260 --input=8:png:/tmp/b.png

Still unhandled but harmless so far: INT 21h AH=67h (set handle count),
INT 1Ah AH=81h, INT 2Fh AH=16h. `sky.dms` is looked for and not found.

## Playable: the first room (2026-12-12, dos-polish)

Run `scratch/runs/20261212T1045Z-dos-polish/` (`box/bass*`), bench box, Node 24.

- No input needed through the intro: the Virgin logo, the opening cutscene
  ("He CRASHED a CHOPPER and ESCAPED?", "Sounds DANGEROUS to me", "Don't
  WORRY. He's not going ANYWHERE.") and, at about 160 guest s at 10 MIPS,
  the factory catwalk with Foster on it and the pointer shown. It then idles
  (12-13 changed fps of ambient animation) until clicked.
- The pointer: INT 33h with a callback (range 0-639 x 0-198). Hovering the
  ladder at the left shows its name, "Rung" (`bassgrid/g-30-70.png`; a
  16x10 hover sweep found no other name from that spot).
- Left click walks: a click at the catwalk's right end walks Foster there
  (`bassplay/p183.png`, `bassplay2/w192.png`); before the click he stays put
  (`bassplay2/l181.png`).
- Right click uses: on the Rung, Foster walks to the left end and reaches up
  to it (`bassplay3/r.png`).
- Not reached: talking. The guard on the floor below shows no name under
  the pointer, and a right click on the doorway at the catwalk's right end
  does nothing.
- The 0.0109 demo (`BaSS_v0109_Demo.zip`, extracted beside it as `v0109/`)
  reaches the same room the same way.

Speed: paged code runs through `paging-exec.js` blocks (dos-on-desktop.md fix
19), one JS call per block of at most 48 instructions, revalidated against the
page walk on entry: ~10-12 host MIPS headless, as Quake's. Headless host CPU
per guest s in the intro: 529 / 717 / 866 ms at 5 / 7 / 10 MIPS, ~14 changed
fps at each. The cutscene's own progress follows MIPS (at guest s 43, 5 MIPS
shows an earlier line than 7, and 7 than 10), so parts of it are CPU-bound.
Chrome on the box at 10 reached only 7.8 MIPS (803 + 17 ms per s, 18%
spare), hence 7; at 7 it reached 6.7 (777 + 16 ms, 21% spare). As
registered (`--app=dos_bass_demo`, `box/bass7/`): the room by guest s 140,
the Rung label, a walk and the right-click use, as above. The lever is running paged code from wasm (a TLB in the
block cache) instead of JS blocks.

## The extender (Doug Huffman, "DOS extender Copyright 1991 1993")

Loader stub at 110:0152 (load segment 110, header SS:SP = 004F:0100, i.e.
15F:0100):

- 110:0171 INT 2Fh AX=1687h (DPMI); none, so 110:01d7 probes the CPU, opens
  `EMMXXXX0`, and 110:0225.. tries EMS + INT 67h DE00h (VCPI). EMS answers,
  VCPI does not (AH=84h); it frees the EMS page and takes the XMS route.
- 110:0270 finds its own path after the environment, opens SKY.EXE
  (110:02a2), and `pop dword [0x296]` stores the old INT 21h vector over the
  open code it has just run -- intentional, that area becomes a far-call
  frame. 110:0289 patches 110:04a9 to `retf` (CBh).
- 110:0347 pushes EBX = (segment << 16) | file handle on the ORIGINAL stack
  (15F:00FC..FF under header SP 100h); 110:0453 reads it back with
  `es: mov ebx, [0xfc]` (ES = 15F) and 110:04a5 `push [0x296]` + `retf`
  calls the old INT 21h with AH=3Fh, which IRETs to the 32-byte header's
  CS:IP, 18F:0000.
- 18F: is the 16-bit kernel. It reflects XMS through INT 2Dh at C0:0000,
  enters raw protected mode with paging (CR0 80000011h, CR3 C000h); flat
  ring-3 code/data selectors 2Bh/33h with base 10000000h, stack 3Bh
  (expand-down, base 10000000h, ESP near DFFFEDxx), ring-0 kernel 8 (base
  18F0h), IDT at 6D40h with one `push N / jmp` stub per vector from 18F:24B7 (4 bytes each; IRQ 0 = vector 8 at 24D7, #PF
  = vector 0Eh at 24EF).
- Every protected-mode vector the program has not hooked points into a row
  of `0E 17` (`push cs / pop ss`) pairs at 2B:DFFFEE00 + 2*vector. Each pair
  raises #GP(2Bh) on purpose; the kernel's #GP handler turns the faulting EIP
  back into the vector and reflects it to real mode. The game's own IRQ 0
  handler is 2B:4D68; every 2nd or 3rd tick it chains (`jmp far [cs:0xB2DC]`)
  to that stub (DFFFEE10 for INT 8).

## Fixed toy-VM bugs (what blocked it)

1. Entry stack 2 bytes low. run-dos.js, live.js and checkpoint.js pushed a
   zero word under every program's SS:SP (EXE: header SP-2; .COM: FFFC on top
   of loadCom's own FFFE word). The stub's `[0xfc]` then read the segment
   (011Ah) as the handle: INT 21h AH=3Fh BX=011Ah failed with error 6 and the
   kernel ran into zeros (the old `fe fe` at 18F:4ADE).
   `test/test-toyvm-entry-stack.js`.
2. Segment loads never raised #GP. `$pm_sload_fault` (emit.js) only checked
   the present bit, so `pop ss` with a code selector succeeded, the chained
   IRQ 0 slid through the whole stub row into zeros and wrote into an
   unmapped page: the kernel's #PF handler printed "Fatal System Error
   cs:eip = 2b:dffff00f". Type/privilege checks now raise #GP(selector).
   `test/test-toyvm-sload-gp.js`.

The earlier note "something overwrote the extender's open-file code at linear
1396h" was a misreading: that is the stub's own `pop dword [0x296]`.

## Host cost on the compiled paged path (2026-12-12, dos-paged)

The extender's paged code compiles now (dos-on-desktop.md fix 30): 287 host
CPU ms per guest second at 7 MIPS on the headless box (JS blocks: ~2300),
621 at 20; M1 Chrome at 25 MIPS spends 625 + 13 ms (36% spare), so 25 is the
setting. The intro's progress follows MIPS; changed frames stay ~13-14.

Fix 31 (2026-12-13): with block-head marks thinned, BASS exited at 0.5 guest
s. Its #PF handler (8:34f0..35d5, a demand pager that maps the faulting page
from CR2) got CR2 0x100650c8 on the replay instead of 0x10040000: a head
that began with `rep movsb` (2b:5fdd) was a conditional mark, so the fault
after the REP's mid-run checkpoint rolled back to the mark before it with
CX/SI/DI already counted down, and the replay ran the REP from there. Heads
whose first instruction needs a mark are full marks now. After fix 31: 99-101
host CPU ms per guest s at 7 on the box (fix 30: 123-124); M1 Chrome at 25:
36% spare, at 35: 11%; still 25.

## Pacing: the PIT, not the CPU (2026-12-13, dos-vcpi)

The notes above say the intro's progress follows MIPS. It does not: only
the load before it does. Measured with `dos-app-run.js --frame-log=FILE`
(new: "guest-seconds hash" for every changed 70 Hz sample) at 5, 7, 12, 25,
40 and 60 MIPS over 100 guest s, then lining up the logs on frames that
appear once in each run. Every pair keeps one constant offset for the whole
intro: 12 -> 5 MIPS +3.96 s, 12 -> 7 +2.00 s, 12 -> 25 -1.44 s, 25 -> 40
-0.53 s, 25 -> 60 -0.79 s, the same within one 70 Hz sample from the first
cutscene frame to the last (1181-1249 frames matched per pair). The same
holds through the first room: a walk and a use (clicks at guest s 156-170)
line up at 10 and 25 MIPS with one 2.03 s offset to guest s 185.

- What paces it: SKY.EXE programs PIT channel 0 to 0x5D38 (23864, 50 Hz)
  at start (`--trace-io=40,43`), takes IRQ 0, and latches/reads counter 0
  ~600 times a guest second; the scene steps every 4th tick (changed frames
  alternate 12/13 per second, 12.5 Hz at every MIPS). No 3DA polling.
- What MIPS does change: how long loading the data takes before the first
  scene (the offset above, and the Virgin logo at s2 vs s3). DOS file reads
  cost no guest time here, so that part is shorter than on a real disk at
  any setting.
- So no MIPS plays it faster than real time and none slower, down to 5. The
  toyvm clock is right (the PIT runs on guest time, guest time on
  dispatches). 25 stays; a lower setting would only lengthen the load and
  would save host CPU on a phone (the room's ambient animation is the same
  12.5 Hz).

Evidence: `scratch/runs/20261213-dos-vcpi/bass/` (f5..f60 frame logs,
walk10/walk25, io25*.log).
