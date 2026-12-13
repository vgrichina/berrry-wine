# Quake (shareware 1.06) (DOS): `dos_quake`, new game playable (slow)

- Exe `QUAKE.EXE` (DJGPP v2) with `CWSDPMI.EXE`, root `test/binaries/dos-games/quake/game`.
- Source: https://archive.org/download/msdos_Quake106_shareware/msdos_Quake106_shareware.zip (saved as `quake106.zip`), SHA-256 `920f4609801d0bdbea5b6738cec49da846df4ff8ce0d46c901ea080dd4437833`.
- Registry: `-nocdaudio` (otherwise "MSCDEX not loaded" waits for a key),
  `BLASTER=A220 I7 D1 H5 T6` in `env`. Quake plays 16-bit stereo (DSP B6h,
  auto-init) through H, and with no H it programs the 8-bit channel D for
  it, which the card's 16-bit side does not read: silence. It polls the DMA
  count for the play position and takes no SB IRQs (`sb-irqs 0` is normal).

## How it got here (fix numbers are docs/dos-on-desktop.md's)

1. CWSDPMI clears the debug registers (`MOV DR0,EAX`, 0F 23) before it starts
   its client (fix 15). The CPUID probe (0F A2) is refused, which is right
   for a 486.
2. CWSDPMI does `LTR 68h` and a far `JMP 60:0` whose selector is a TSS: a
   task switch by JMP. That used to end in `386 shutdown: fault delivering
   #DF`. Fix 18 implements JMP/CALL to a TSS or task gate.
3. FUCOMPP (`DA E9`) in the float setup: decoded (fix 18).
4. CWSDPMI always turns paging on. Paged code ran one instruction per JS
   round trip, about 0.2-0.5 host MIPS. `Sys_PageIn` touches every page of
   the heap in a loop. Fix 19 runs paged code in cached blocks with
   self-loops. Quake's first two guest seconds went from more than 270 s of
   CPU (incomplete) to 10.8 s.
5. "Error fstating c:/id1/pak0.pak": DJGPP's `fstat` reads the JFT and the
   SFT directly. Fix 20 adds them.
6. Keys did nothing. CWSDPMI remaps the master PIC to 88h, and Quake hooks
   89h with DPMI 0205. IRQ1 went only to vector 9. Fix 21 sends it to the
   remapped vector.

## Now

The console, then the attract demo (demo1 in the start map), Escape → main
menu → Single Player → New Game → start map. Walking works (Up arrow). Sound: audio peak 0.76 in the attract demo.

On the loaded laptop, the paged guest runs at about 4.5 host MIPS. The
guest clock is x0.45 of real time at `mips` 10, and the run shows 3-4
changed frames per guest second. That is slow but moving. Not a perf claim.

## Open

- Speed: blocks stop at every far transfer and interrupt. The next lever is
  running paged blocks through the compiled tiers.

Evidence: `scratch/runs/20261211T1815Z-dos-quake-dosdesk/` (DR fix, #DF) and
`scratch/runs/20261212T0130Z-dos-quake-taskswitch/`. That second run holds:
`q1305.png` (the fstat error), `nocd44.png` (the attract demo), `m28.png` and
`m33.png` (the menus once keys arrive) and `p56.png` (new game, walked
forward).

## Host cost on the compiled paged path (2026-12-12, dos-paged)

CWSDPMI's paged code now compiles (dos-on-desktop.md fix 30). Headless box,
the gameplay window of the 40 s route: 525-581 host CPU ms per guest second at
10 MIPS (JS blocks: 3802-3910), 863 at 15, 1166 at 20, 1534 at 25; changed
frames follow MIPS (3.2 / 4.1 / 5.7 / 10.2). M1 Chrome holds 15 with 30%
spare, so 15 is the setting. What is left of the host time: restart marks
(`$pg_checkpoint_hot`, ~13%), `$pg_segment` (~6.5%), and the console paint.
Its task switch (TSS 0x68) is why skipping marks at block heads is unsafe:
a trial that marked only every 8th head resumed the task at the wrong EIP.
