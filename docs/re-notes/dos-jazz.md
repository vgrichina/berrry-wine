# Jazz Jackrabbit shareware (DOS)

- Root `test/binaries/dos-games/jazz/game`, exe `JAZZ.EXE`. Registered as `dos_jazz` (`vcpi: true`).
- Source: https://archive.org/download/ayers-software-repair-jazz-jackrabbit/jazz-sw.zip, SHA-256 `a23616b4a3c3e7e98a55f626c0e5c2f6beee217adf54102f47a3a97fa92c9938`.
- Extender: the Borland 16-bit DPMI host `DPMI.000` + `RTM.000` (1993).
  `tools/toyvm/dos-disasm.js DPMI.000 463:0` disassembles it (static load
  seg 110, entry 463:0; at run time seg 4f8 = static 463). `dos-disasm.js`
  stops at the first `ret`; `ndisasm -b16 -e 0x3730 -o 0 DPMI.000` reads the
  whole of seg 463 (0x200-byte header).

## How the host picks a route (read from the disassembly)

- `463:125c` `smsw ax; test al,1`. PE set (a V86 session under a memory
  manager) takes the VCPI route: `463:133e` probes INT 67h DE00, sets
  [0x401] |= 0x11, asks DE0A for the PIC bases.
- PE clear is the raw route, and it needs a machine it knows: `463:155b`
  checksums the BIOS at F000:8000-FFFF against its table, `463:15ea` reads
  the RTC century (INT 1Ah AH=04). A century of 19h/20h with no table entry
  and no VCPI is "DPMI error (4004): unrecognized hardware, run DPMIINST".
  A real AT without EMM386 needs DPMIINST; DOSBox runs it through its own
  VCPI (`ems=true`).

## What the toy VM does for it now (dos-stuck, 2026-12-12)

- INT 1Ah AH=02 answers the RTC time in BCD. AH=04 (the date) is left
  unanswered on purpose: with a century of 19h/20h the raw route needs a
  DPMIINST table entry, and Tyrian 2000's DPMI16BI stopped with error 4004
  (`test/test-toyvm-borland-rtc-route.js`). The VCPI route never asks.
- A VCPI server, `tools/toyvm/vcpi.js`, opt-in per machine (`dos.vcpi: true`
  in an app entry, `--vcpi` on `dos-app-run.js`/`run-dos.js`). SMSW reads
  PE=1 ($mswor), INT 67h DE00-DE0C answer, DE0C switches to the client's
  paged protected mode and back, its far-call entry (a HLT page at
  F000:C000) serves DE03/04/05/0C. EMS pages get physical homes in the
  extended pool so DE06 and DE01 can name them; the host maps one EMS page
  into two frame windows, so the copy-on-map frame is merged byte-wise around
  every INT 67h call (`Machine.emsSync`). Test: `test/test-toyvm-vcpi.js`.
- INT 21h AH=34h (InDOS address) and AH=5Dh AL=06h (swappable data area),
  both asked by the host.

With `--vcpi` the host gets all the way in: 3825 DE04 pages, page tables in
EMS pages, a few dozen DE0C round trips for its V86 reflections, RTM loaded,
JAZZ.EXE's 16-bit protected-mode code running a## The #GP at EF:0208 (dos-jazz, 2026-12-12): DOS allocation strategy

"Unhandled exception 000D at 00EF 0208" was not a VCPI fault. Read with
`tools/toyvm/trace-paged.js`:

- RTM.000 is an MZ loaded at PSP 600h (load seg 610h). Its image tail, from
  paragraph 1EFEh, holds RTM's own NE header ("NE", [1Ch] = 5 segments,
  [54h] = F0h).
- RTM shrinks its block (4A00h, BX=18EDh, ending at 1EEDh). The host then sets
  the strategy to LAST FIT (5801h, BX=2), allocates 21Dh paragraphs through
  INT 31h 0100h (reflected INT 21h 4800h), sets first fit back, and zeroes the
  new block (`rep stosb` at B7:2BB, CX=21C7h).
- The toy VM ignored AH=58h and gave first fit: 1EEEh, right on RTM's image
  tail, so the NE header was zeroed. RTM later copies that header through
  selector 11Fh (base set by INT 31h 0007h, limit 32Fh by 0008h) and loops
  `mov bx, es:[di+2]` CX = es:[1Ch] = 0 times, which is 65536: past the limit,
  #GP. DOS's last fit puts the block at the top of memory, clear of the tail.
- Fix: `Machine.memAlloc` honours first/best/last fit (fix 29 in
  `docs/dos-on-desktop.md`), test `test/test-toyvm-alloc-strategy.js`.
  The EF:9BAE fault (base "head") seen with strict checks off was the same
  zeroed header read as garbage.

## Sound: SETUP's files

Without `SOUNDCRD.INF` the game stops at "SETUP: please run SETUP to
configure your sound card". SETUP.EXE (text mode) writes, for Sound Blaster
(Mono) 220h/IRQ 7/DMA 1, quality Medium:

- `SOUNDCRD.INF`, 38 bytes: `FE "PMOD16" FE "MASISBSERIES" 1A 01 00 20 0C
  "MDRV004D.MUS" 00`.
- `MDRV004D.MUS` (the SB driver) patched at 10 bytes (0x237, 0x248, 0x250-51,
  0x254, 0x260, 0x264, 0x268-69, 0x275): port, IRQ, DMA. With SOUNDCRD.INF
  alone and the unpatched driver the game runs silent (sb-irqs 0); with both,
  digital sound plays (sb-irqs, audio peak ~0.5).

The entry seeds both through `dos.config` (a latin1 string, and
`{ from, patch }`). Keys in SETUP: Enter, 3x Down, Enter, Enter x3, Down,
Enter. `CONFIG.000` was missing on a first run, so the game opened its
Gameplay Options screen first (Escape left it). The entry now seeds the 31
bytes that screen saves (run `20261212T1040Z-dos-jazz/play2/saved`), and the
game starts at the title and menu. With `--cpu=486` it still opens the
options screen (the default 386 does not); run `20261212T1045Z-dos-polish`.

t selector EF.

## Before the fix: where it stopped

"Unhandled exception 000D at 00EF 0208 ErrCode 0000", 0.05 guest s:
`mov bx, es:[di+2]` with ES=11Fh (an LDT data segment, limit 32Fh) and
DI=340h, past the limit. The strict segment checks are on because the DE0C
switch loads architectural caches (`pm_task_segments`, as a task switch
does). Without them the run goes further and faults at EF:9BAE (`rep stosb`
through a selector whose base the program set to 64616568h, ASCII "head",
via INT 31h 0007). Both look like data the program read wrong earlier (a
table shorter than it expects, a pointer read from the wrong place); not yet
traced. Next step: find who sets selector 11Fh's limit (INT 31h 0008 calls)
and what size it was given.

## Host cost (dos-jazzcost, 2026-12-12)

Measured on a Boat box (x86-64 V8, `node --cpu-prof`, `dos-app-run.js
--exits-from`, `--int-census`) at 10/386 over the 60-guest-second route
(intro, menu, level 1):

- The game runs in **paged** protected mode the whole time: the VCPI DE0C
  switch turns paging on with the client's CR3. So all of its protected-mode
  code runs on the paged block path (`paging-exec.js`, fix 19), and the
  real-mode (V86) code the DPMI host reflects to runs on the ordinary
  compiled path.
- **Gameplay** (s47-60, ~0.7 s host per guest s): 10M dispatches per guest
  second (the game spins, so the cost follows MIPS only through the paged
  path's ~13 host MIPS), ~2300 handbacks and ~165 DE0C round trips per
  guest s. The profile is `runBlock`/`blockAt`/paged `step` plus the pg_*
  accessors: the paged JS block path. That is the wasm-TLB / compiled-paged
  work (dos-paged), not something VCPI-specific.
- **Intro and menus** (s0-19 and s30-31): ~7.5 s host per guest s. The game
  calls INT 21h lseek (4200h x2, 4201h, 4202h: a file-length probe) ~9300
  times per guest s, and the DPMI host reflects each through a DE0C round trip
  (PM -> V86 -> PM, ~9600 per guest s). Every round trip flushes the whole
  real-mode CodeCache (the afterIret flush, the vcpi pmEntry flush and
  `step()`'s paging-epoch flush, which also memsets `volPara`/`volHits`, 2 x
  1MB), so the reflection stubs are recompiled ~36K times per guest s.
  Skipping those flushes (unsafe today: paged stores do not consult
  CODE_BITMAP, so a protected-mode write into compiled real-mode code would go
  unseen) cut the 12-guest-s intro from 92.8 to 49.2 s user CPU with identical
  frames and audio. Of the rest, ~10% is `paging-exec.js exception()` building
  `exceptionState` diagnostics for every delivery, and ~8% the volPara/volHits
  memsets. Handed to dos-paged (its files).
- `emsSync` (dos.js) byte-compared the 64KB frame against its clean copy on
  every INT 67h call, three times per V86->PM switch. It now compares a dword
  at a time and skips the sync around AH=DEh calls (DE0C's switch syncs
  itself): intro -2-3% on the box (2 reps each, noisy), output identical.
  Test: `test/test-toyvm-ems-sync.js`.

Evidence: `scratch/runs/20261212T2345Z-dos-jazzcost/`.

## After fixes 30-31 (dos-pagedint, 2026-12-13)

- The code-cache flushes per round trip are gone since fix 30 (a VCPI switch
  flushes the TLB only): the intro compiles ~400 programs in 10 guest s.
- Its protected-mode code runs HLT at CPL 3 as a probe; each one is a #GP
  the DPMI host handles. Fix 30 replayed every one through `paging-exec.js`
  (114,128 of 114,241 replays in 12 guest s); fix 31 delivers it in the
  module, leaving 113 replays.
- Box, host CPU ms per guest s over the intro (s2-20) at 10 MIPS, 3 reps:
  1085-1092 before fix 31, 852-868 after.
- Left: ~9,400 slices per guest s still run in `paging-exec.js`, almost all
  `refused 20:1a81`, a system instruction in the DE0C switch path that is
  compiled nowhere, and ~90,000 handbacks per guest s (early ends, IRETs and
  INTs of the reflection: INT 67h DE0C and INT 21h 42h).
- M1 Chrome (Chrome 158, board browser lock): the intro achieved 4.6 MIPS at
  10 and 5.2 at 6, and holds 5 with 27% spare, so `lib/apps.js` runs it at 5;
  play draws the same ~62 frames at 5 as at 10 and 20.

Evidence: `scratch/runs/20261213-dos-pagedint/` (box3, page/).

## After fix 32 (dos-jazzsys, 2026-12-13)

- `20:1a81` is CLTS. The PM->V86 half of every reflected INT 21h is
  `mov ax,a8; mov ds,ax; clts; mov eax,de0c; call far es:[616]` (VCPI
  entry 80:1, a HLT). One round trip, read with `tools/toyvm/handback-seq.js`:
  20:c7a ends, CLTS in `paging-exec.js`, 1a83 calls 80:1, the host's
  `pmEntry` runs the V86 INT 21h 42h and INT 67h DE0C, 20:1861 IRETs to
  b7:13, INT to 20:e3f, IRET to 27f:1c0, HLT #GP to 20:c7a. That was 13
  steps and 9 slices; with CLTS compiled and ring/V86 changes kept inside
  the slice it is 6 steps and 3 slices.
- 12 guest s at 10 MIPS: handbacks 919,580 -> 323,001; `paging-exec.js`
  slices 112,661 -> 4. Left: INT 67h DE (100K), early end at 80:1 (100K),
  INT 21h 42h (98K): the VCPI switch and the reflected DOS call are host
  services, one round trip each.
- `emsSync` was then 20% of the host profile (two 64KB compare+copy passes
  per round trip, 81 of 226K syncs saw a change); it is a module compare
  now, 1.2%.
- Box, host CPU ms per guest s, 3 reps: intro 772-876 -> 514-595, gameplay
  (s47-59) 189-216 -> 185-206; frames identical.
- M1 Chrome intro: 5 MIPS 716 -> 373 ms per s (61% spare), 8: 42%, 10:
  27%, 12 falls behind (10.7). Intro draws ~9.8 changed frames/s at 8 and
  10 against 7 at 5; gameplay ~55 at 5 and 10 (68% spare at 10). Now 8.

Evidence: `scratch/runs/20261213-dos-jazzsys/` (box/, page/out/).

Evidence: `scratch/runs/20261211T2040Z-dos-jazz/` (before VCPI),
`scratch/runs/20261212T0700Z-dos-stuck/` (VCPI runs).

## After fix 33 (dos-vcpi, 2026-12-13)

- The VCPI DE0C switch (both ways) and INT 21h AH=42h run in wasm
  (`docs/dos-on-desktop.md` fix 33). 12 guest s of intro at 10 MIPS
  (laptop smoke): handbacks 317K -> 56K. Left: smc1 self-patches of the
  reflection stubs.
- Box, host CPU ms per guest s, 3 reps interleaved, 8 MIPS 386, base
  823961563 / dos-vcpi / dos-vcpi with both fast paths off: intro (g24)
  505/486/498 -> 352/335/384 (-29% median; off: 473-526); gameplay (g60)
  166-189 -> 173-189 (within noise, off 177-213).
- Pace against MIPS (`dos-app-run.js --frame-log`): the intro's 70 fps
  scroller is vsync-paced but CPU-starved at 8 MIPS. Aligning frame logs,
  8 vs 14 MIPS drifts to 3.8 s behind by guest s 40, 14 vs 25 drifts 1.2 s:
  at 8 MIPS the intro plays slower than real time and needs ~25 to reach
  70 fps. M1 Chrome after fix 33 (intro window s4-22, host ms on the guest
  per wall s, spare): 8 MIPS 412 (56%), 12: 627 (35%), 15: 763 (22%,
  worst second 913), 25: falls behind (16.8 achieved, 6%). No setting is
  both real time (~25 needed) and 20% spare, so 8 stays; 12 is the
  candidate if a slower-than-real intro at more speed is wanted.

Evidence: `scratch/runs/20261213-dos-vcpi/` (box/out, pace/).

## 12 MIPS (dos-apps, 2026-12-14)

The owner approved 12 if it starves nothing. M1 Chrome 158, new headless,
under the board's browser lock (load 4-9), the desktop page paced as a
visitor gets it, with the perf HUD's per-tick guest ms, a rAF gap counter and
the audio ring's underrun count added to the probe
(`scratch/runs/20261213-dos-apps/page/dos-page-probe.js`):

| route (window) | MIPS | achieved | guest + paint ms per s | spare | worst s | worst tick | rAF gaps > 50 ms | underruns | changed fps |
|---|---|---|---|---|---|---|---|---|---|
| intro (s4-22) | 8 | 8.0 | 343 + 18 | 64% | 412 | 9 ms | 0 | 0 | 9.9 |
| intro (s4-22) | 12 | 12.0 | 487 + 17 | 50% | 562 | 13 ms | 0 | 0 | 11.0 |
| play (s47-59) | 8 | 8.0 | 217 + 22 | 76% | 230 | 5 ms | 0 | 0 | 57.3 |
| play (s47-59) | 12 | 12.0 | 309 + 22 | 67% | 324 | 8 ms | 0 | 0 | 55.5 |

Every tick stays under the page's 14 ms budget ceiling, so input and audio
are served every frame; `lib/apps.js` runs it at 12. The intro still needs
~25 MIPS for real time. (The fix 33 measurement read 627 ms at 12 with
35% spare; this run is cheaper on the same laptop.) Evidence
`scratch/runs/20261213-dos-apps/page/`.
