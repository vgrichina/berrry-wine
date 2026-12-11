# Quake (shareware 1.06) (DOS): blocked, not registered

- Exe `QUAKE.EXE` (DJGPP v2) with `CWSDPMI.EXE`, root `test/binaries/dos-games/quake/game`.
- Source: https://archive.org/download/msdos_Quake106_shareware/msdos_Quake106_shareware.zip (saved as `quake106.zip`), SHA-256 `920f4609801d0bdbea5b6738cec49da846df4ff8ce0d46c901ea080dd4437833`.

## Where it stops

1. CWSDPMI clears the debug registers (`MOV DR0,EAX`, 0F 23) before it
   starts its client, and the decoder gave up on 0F 21/0F 23. Fixed
   generically (fix 15 in dos-on-desktop.md). The CPUID probe (0F A2) is
   refused, which is right for a 486.
2. **Open.** CWSDPMI then does `LTR 68h` and a far `JMP 60:0` whose selector
   is a TSS descriptor: a task switch by JMP. The toy VM's `task-switch.js`
   implements only IDT task gates and NT IRET. A JMP switch needs no backlink
   and no NT, and has to clear the old task's busy bit. The far JMP treats
   the TSS as a code segment, faults in a loop, and ends in
   `386 shutdown: fault delivering #DF` within the first guest second.
3. **Then speed.** CWSDPMI always enables paging, and the toy VM's paged
   mode (`paging-exec.js`) runs one decoded instruction per JS round trip:
   about 0.5 host MIPS on the loaded laptop. Quake needs a fast 486 or a
   Pentium (tens of MIPS). Even with the task switch in place, Quake is not
   playable until paged code runs through the compiled tiers.

Evidence: `scratch/runs/20261211T1815Z-dos-quake-dosdesk/` (run1 before the
DR fix, run2 after it: shutdown at #DF).
