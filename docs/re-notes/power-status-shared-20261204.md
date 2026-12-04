# GetSystemPowerStatus: allocated shared output

Run: `20261204-refill-1125-power-status-shared`.

This is Windows 98 guest game API compatibility work. No real-user input,
host power capture, game binary, Wine reference or Windows reference run was used.

Inspection found only `test/test-system-power-status.js`, a direct-handler
fixture with a linear pointer. No equivalent public compiled-x86 test using
actual `HeapCreate`/`HeapAlloc` with `HEAP_SHARED` existed.

The new `test/test-power-status-shared-output.js` exercises one explicitly
selected emulator policy: its fixed desktop configuration, AC online, no
battery, unknown percentage and lifetime estimates. There is no runtime power
configuration setter; this fixture does not add one or claim other power states.

The independent oracle is the literal twelve bytes
`01 80 ff 00 ff ff ff ff ff ff ff ff`. Microsoft documents
[SYSTEM_POWER_STATUS](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-system_power_status)
as four BYTE fields followed by two DWORD fields: AC online is 1, no battery
is 128, unknown percentage is 255, and both lifetime estimates are -1 when
connected to AC. Its historical note identifies byte 3 as the former
`Reserved1`, with value zero. The test poisons that byte and requires it to be
written zero; it makes no Windows 10 battery-saver claim. These constants are
chosen from the documented field meanings and the stated emulator policy,
not extracted from the implementation or calculated from the linear result.
[GetSystemPowerStatus](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-getsystempowerstatus)
documents a nonzero BOOL on success.

An authored PE imports KERNEL32 loader functions. Guest x86 PUSH/CALL/RET code
resolves and invokes the public power and heap exports. `HeapCreate(HEAP_SHARED)`
and `HeapAlloc` produce actual authority-backed allocations, checked with
`HeapSize` and `HeapValidate`. The twelve-byte output starts at offset 24 in
each 64-byte linear/shared buffer. Both independently match the oracle and
each other. Every byte of each active allocation, the inactive 64-byte buffer,
and a separate 73-byte shared decoy is checked. Each call checks all 4096
stack bytes against the exact legal call footprint, stdcall ESP, EBX/EBP/ESI/EDI,
zero retained spans and zero span overflow. Finally blocks free both shared
allocations, destroy the heap, release the acquired DLL reference, free guest
allocations and stop harness audio.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed
(wall-time warning only). The focused test passed with both retained normal
and compatibility modules: two status queries and 24 public calls each, full
guards/ABI/cleanup passing. All three native supervision receipts show exit 0
and no tracked leaks. Each emulator execution held one available slot; the
build held no emulator slot. Evidence occupies under 64 MiB and sampled free
space stayed above 6 GiB. No Boat box was created.

Production remained read-only. Fifteen relevant function/import/authority
checks match HEAD, including the power handler, heap handlers and scalar
guest accesses. The retained compiler facts match 151 of 152 current inputs;
the unrelated `09a4-handlers-gdi.wat` changed after compilation. The exact
tested modules, hashes, compiler facts, relevant Git diff, new-file patches,
logs and receipts are retained in the run directory. Foreign WIP was preserved.
This proves the bounded API fixture only, not hardware power behavior,
Windows-reference equivalence, game rendering or a broader power-state matrix.
