# GetVersionExA/W allocated shared output

Run: `20261204-refill-1025-versioninfo-shared` (guest Windows compatibility only).

`test/test-versioninfo-shared-output.js` loads the normal compiled module and
an authored x86 PE. It resolves public Kernel32 exports with guest x86 calls,
creates a real `HEAP_SHARED` heap, allocates and validates a 352-byte output
allocation, and uses an independent linear allocation as its control. No
private handler exports or source rewriting are used.

The earlier `test-getversionex-alias.js` and
`test-version-info-output-mapping.cjs` cover aliases, numeric fields and sparse
page splits. They do not cover actual shared heap allocations through compiled
x86 calls, so this focused test adds that coverage.

The test checks all 148 bytes of OSVERSIONINFOA and 276 bytes of OSVERSIONINFOW,
including the input size and untouched CSD tail, plus every surrounding byte in
both allocations. The current emulator policy writes the four numeric DWORDs
and two NUL bytes at CSD offsets 20 and 21; it does not clear the remaining CSD
array. This is a regression assertion for existing emulator policy, not a claim
that Windows guarantees the contents after an empty string terminator.

The configured profiles and literal expected fields are:

| Profile | Packed GetVersion | Major | Minor | Build | Platform |
| --- | --- | --- | --- | --- | --- |
| Win98 default | `0xc0000a04` | 4 | 10 | 16384 | 1 |
| Win95 | `0x83b60004` | 4 | 0 | 950 | 1 |
| NT4 | `0x05650004` | 4 | 0 | 1381 | 2 |
| Windows 2000 | `0x08930005` | 5 | 0 | 2195 | 2 |
| XP | `0x0a280105` | 5 | 1 | 2600 | 2 |

These are configured guest versions, independent of the host OS. The default
Win98 build 16384 follows the existing `$winver` encoding in
`src/01-header.wat`; it is not inferred as Windows 98's retail build number.
`$version_info` in `src/09a0b-handlers-base-late.wat` extracts the low two bytes,
masks build to 15 bits and maps the high bit to platform 1 (Win9x) or 2 (NT).
The W handler delegates to A. Each profile is independently checked against
public `GetVersion`, then A and W against literal expected values.

All 20 output queries passed in 83 public compiled x86 calls. BOOL was exactly
1, last error was preserved, stdcall removed exactly the arguments, EBX/EBP/ESI/EDI
were preserved, the complete 4096-byte caller stack matched, and span cursor and
overflow stayed zero. Shared allocation, heap, guest allocations and host audio
were closed. Production remains read-only: no defect was found.

Both retained modules passed: initial `d8903d11` and subsequently compiled
`ec8fa057` (SHA-256 prefixes). The relevant five version declarations match
committed source. Initial mandatory build failures from concurrent host-file
callback-census and raster-status silent-inventory changes are retained honestly;
their respective authors own those unrelated repairs.
After those author repairs, `flock /tmp/wine-build.lock bash tools/build.sh`
passed in the final supervised scope. Its module is byte-identical to the
retained `ec8fa057` module that passed all 20 queries. Test-tier membership also
passed. The initial gate failures did not require any version implementation
change.

Reproduce with `node test/test-versioninfo-shared-output.js [module.wasm]`,
under a free emulator slot and finite native supervision. The retained run has
the tested module, hashes, relevant Git diffs, new-file patches and cleanup
receipts. No game media, Windows reference run, browser or external box is used.
