# GlobalMemoryStatus allocated shared output, 2026-12-04

Run: `20261204-refill-1046-globalmemory-shared`.

This is emulator memory capability compatibility for games. An authored PE
fixture calls the public KERNEL32 export through GetProcAddress, compiled x86
PUSH/CALL/RET instructions and the ordinary stdcall dispatch. It uses no game
binaries, Wine reference, browser or external machine.

## Equivalent tests and scope

`test/test-memory-status-mapping.cjs` already checks the legacy 32-byte literal
MEMORYSTATUS, sparse page cuts, aliases, remapping and ABI behavior. It does not
allocate a HEAP_SHARED output. `test/test-global-memory-status-ex.js` covers
the distinct 64-byte MEMORYSTATUSEX and its dynamic backing-capacity accounting.
The new `test/test-global-memory-shared-output.js` adds the missing public
allocated-shared-heap comparison without changing either test or production.

## Configured contract

The fixture uses the ordinary fixed 512 MiB WebAssembly memory, initial equal
to maximum, with no bigMemory extension or worker threads. This private emulator
buffer is distinct from the legacy API's compatibility machine. The existing
GlobalMemoryStatus handler describes a fixed 64 MiB machine; the CMOS setup in
`lib/host-imports.js` also documents that legacy installed physical size.
These are configured emulator values, not measurements of the host or a claim
about all Windows installations.

| MEMORYSTATUS field | Exact expected DWORD |
|---|---:|
| dwLength | 32 |
| dwMemoryLoad | 50 |
| dwTotalPhys | 67,108,864 |
| dwAvailPhys | 33,554,432 |
| dwTotalPageFile | 268,435,456 |
| dwAvailPageFile | 134,217,728 |
| dwTotalVirtual | 2,147,352,576 (`0x7ffe0000`) |
| dwAvailVirtual | 2,147,221,504 (`0x7ffc0000`) |

Every field is checked independently against these literals for each destination.
There are no dynamic fields in this authored legacy configuration; no tolerance
or bounds substitute for exact assertions. The Ex API intentionally has a
different accounting contract.

## Regression controls

HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish a real
live shared allocation. A normal guest allocation supplies the linear control;
a second shared allocation is a decoy. For both output kinds, initial dwLength
values 32, 0, 31 and `0xffffffff` are overwritten with 32. All eight queries
assert every structure byte, all 16 prefix and 16 suffix guard bytes, the other
output allocation, and every byte of the unrelated shared decoy. Heap validation
continues to pass after every query.

Every public API call checks finite x86 return, exact stdcall argument removal,
the complete 4096-byte caller stack including the expected PUSH/CALL writes,
EBX/EBP/ESI/EDI preservation and empty guest-span transport. GlobalMemoryStatus
is void, so its result is not interpreted as BOOL or HRESULT. Both shared blocks,
the heap and all guest allocations are released even if an assertion fails;
the harness audio context is stopped.

The preexisting compiled module passed eight queries and 32 public calls with
SHA-256 `fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`.
The existing mapping control passed 32,770 queries / 32,780 calls with zero
mapping or control failures. The Ex control passed its layout, bounds,
validation and allocation-accounting assertions. The mandatory locked full
build passed, and its retained module passed the same eight queries / 32 calls
with SHA-256 `e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`.
All 152 compiler input hashes matched at final verification. Twelve relevant
production functions, including GlobalMemoryStatus, guest DWORD writes and
shared-heap operations, matched HEAD independently of unrelated working-tree
changes. Exact relevant Git diffs, new-file patches, build facts, module bytes,
focused logs and finite process receipts are retained in the run directory.
All five scopes exited zero without tracked leaks. No external box was created.

No production defect was found. The regression only asserts the configured
legacy contract and allocated shared output; it does not claim gameplay or
general host-memory accuracy. Reproduce with `node test/test-global-memory-shared-output.js`
after `flock /tmp/wine-build.lock bash tools/build.sh`, under a free emulator
slot and finite supervision. An optional first argument selects a retained
compiled module. Test code never reads machine-local run evidence.
