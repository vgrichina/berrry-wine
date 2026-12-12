# Jazz Jackrabbit shareware (DOS), blocked

- Root `test/binaries/dos-games/jazz/game`, exe `JAZZ.EXE`. Not registered.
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
JAZZ.EXE's 16-bit protected-mode code running at selector EF.

## Where it stops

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

Evidence: `scratch/runs/20261211T2040Z-dos-jazz/` (before VCPI),
`scratch/runs/20261212T0700Z-dos-stuck/` (VCPI runs).
