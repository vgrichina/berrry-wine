# timeGetDevCaps allocated shared output

Run: `20261204-refill-1056-timecaps-shared`.

This is Windows 98 emulator game timing API compatibility work. Existing
`test/test-time-dev-caps-mapping.cjs` exercises public x86 calls over synthetic
VirtualAlloc mappings, split pages, aliases, remaps, and boundary phases. It
does not allocate its output with HeapCreate/HeapAlloc using HEAP_SHARED.
The Begin/EndPeriod fixtures check the advertised range and resolution request
validation, rather than allocated shared output. No equivalent allocated
shared-heap TIMECAPS fixture was found before adding this regression.

`test/test-time-dev-caps-shared-output.js` loads the shipped compiled module
and a deterministic PE fixture, resolves timeGetDevCaps through public
LoadLibraryA/GetProcAddress, and executes real x86 PUSH/CALL/RET instructions.
HeapCreate(HEAP_SHARED) and HeapAlloc establish a live 40-byte shared output
allocation and a separate 73-byte shared decoy. HeapSize and HeapValidate
check ownership and allocation sizes. A separate 40-byte linear allocation
provides the control.

The independent literal `0100000040420f00` means UINT period minimum 1 ms and
maximum 1,000,000 ms, the emulator's supported range already asserted by
`test/test-time-begin-period.js` and the mapping fixture. This is an authored
emulator contract, not a measurement of Windows or host timer hardware.
All eight bytes must match. Two poison patterns, capacities 0 through 9,
40, 0x80000000, and 0xffffffff check exact output and no-write short paths.
Null output is checked for each capacity. The current emulated public return
is TIMERR_NOERROR, including null/short controls; this task preserves that
existing behavior.

Every query checks the entire 40-byte allocation (16 leading and 16 trailing
guard bytes), the inactive destination, and the independent shared decoy.
Every public call checks stdcall ESP, the full 4096-byte stack frame, EBX,
ESI, EDI, EBP, zero outstanding guest spans and zero span overflows. Finally
blocks free both shared allocations, destroy the heap, unload WINMM, and free
all fixture-owned guest allocations.

The initial compiled-module run passed 65 queries and 87 total public x86
calls including cleanup. No production defect was demonstrated. The exact
timeGetDevCaps, BeginPeriod, EndPeriod and range predicate bodies match HEAD;
production handlers/imports remain read-only and foreign edits are preserved.
Logs, module bytes, source diffs, function pins, supervision receipts, and
publication evidence are retained in the run directory. This fixture does
not establish whole-game playability, actual timer scheduling, or audio.

Validation passed:

- New fixture on initial module `53059bc5c949a0f3d7eb6c395aba0f9126d13b9406a17be1b50c2cd52f536691`
  and retained final module `b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`:
  65 queries, 87 public calls including cleanup on each.
- Existing mapping fixture: 348,218 queries, zero mapping/control failures.
- Existing timeBeginPeriod and timeEndPeriod tests.
- `flock /tmp/wine-build.lock bash tools/build.sh` and test-tier membership.
  The build emitted a shared-load wall-time warning and passed its gates.
- Final retained module's compiler facts match all 152 current compiler inputs.

All emulator scopes used a weighted slot lock and finite native supervision
with the 6 GiB free-disk guard. No game/browser route or remote box was needed.
Run the new regression with `node test/test-time-dev-caps-shared-output.js`
(an optional first argument selects a retained compiled module).
