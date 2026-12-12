# Jazz Jackrabbit shareware (DOS), blocked

- Root `test/binaries/dos-games/jazz/game`, exe `JAZZ.EXE`. Not registered.
- Source: https://archive.org/download/ayers-software-repair-jazz-jackrabbit/jazz-sw.zip, SHA-256 `a23616b4a3c3e7e98a55f626c0e5c2f6beee217adf54102f47a3a97fa92c9938`.
- Extender: the Borland 16-bit DPMI host `DPMI.000` + `RTM.000` (1993).
  `tools/toyvm/dos-disasm.js DPMI.000 463:0` disassembles it (static load
  seg 110, entry 463:0; at run time seg 4f8 = static 463).

## Where it stops

"DPMI error (400A): insufficient extended memory". The host's machine
detection, read from the disassembly:

- `463:155b` checksums the BIOS at F000:8000-FFFF and looks it up in its
  machine table (no match for the toy VM's BIOS).
- `463:15ea` reads the RTC century with INT 1Ah AH=04. The toy VM leaves
  INT 1Ah AH=02/04 unhandled, so it reads 0.
- With a real century answered (trial patch, not landed), the stop becomes
  "DPMI error (4004): unrecognized hardware, run DPMIINST": `463:15c3` tests
  bit 0x10 of the flag word [0x401], which only the probe at `463:1349` sets
  (`or [0x401],1 / or [0x401],0x10`, then INT 67h AX=DE0A, a VCPI call).
  Bit 1 is XMS found (INT 2Fh 4300 at `463:12e5`, skipped when [0x41b]&4).

## Next step

Give the toy VM VCPI presence (INT 67h DE00) and DE0A, together with INT 1Ah
AH=02/04, and see whether the host takes the VCPI route; or follow why the XMS
probe is skipped. Recorded in `docs/dos-corpus-blockers.md`.

Evidence: `scratch/runs/20261211T2040Z-dos-jazz/`.
