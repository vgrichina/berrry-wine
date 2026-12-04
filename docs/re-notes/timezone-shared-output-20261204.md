# GetTimeZoneInformation allocated HEAP_SHARED output

Run: `20261204-refill-1016-timezone-shared`.

This is emulator guest timezone compatibility. Search found only
`test/test-timezone-info-boundaries.js` and `test/test-date-time-format.js`:
both call private handler wrappers, and neither allocates a public HEAP_SHARED
destination. No equivalent public allocated-shared contract was found.

The new `test/test-timezone-shared-output.js` loads the authored x86 PE fixture
into the shipped module, resolves public Kernel32 exports with guest
GetProcAddress, and executes compiled x86 PUSH/CALL/RET sequences. It creates
HEAP_SHARED storage with HeapCreate/HeapAlloc and checks HeapSize/HeapValidate.
An ordinary guest allocation supplies the linear control. Each 236-byte
allocation contains a 172-byte output with 32 guard bytes on each side.
Different poison patterns on repeated queries detect incomplete writes;
the other allocation must remain unchanged.

The [documented structure](https://learn.microsoft.com/en-us/windows/win32/api/timezoneapi/ns-timezoneapi-time_zone_information)
has Bias at byte 0, StandardName at 4, StandardDate at 68, StandardBias at 84,
DaylightName at 88, DaylightDate at 152 and DaylightBias at 168. The host clock
import is explicitly configured with Bias -345 minutes (UTC = local + Bias),
so this test never depends on the machine's local timezone. The emulator's
existing no-transition policy produces empty names, zero transition records
and zero additional biases. Every byte is independently checked, including
both complete WCHAR arrays. The [public DWORD return](https://learn.microsoft.com/en-us/windows/win32/api/timezoneapi/nf-timezoneapi-gettimezoneinformation)
must be TIME_ZONE_ID_UNKNOWN (0), coherent with absent transitions. It is not
a BOOL/HRESULT and is not the undocumented ordinal-99 classifier.

Baseline module `25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`
passes both linear queries, then throws ESHAREDHEAP_LINEAR_ACCESS on the shared
query. The failure and successful cleanup are retained, not counted as a pass.
The cause is the handler's guest_memset, which translates shared memory as
linear storage. The narrowly claimed handler repair clears only shared
destinations through authority-aware gs32 stores. Ordinary memset, configured
bias, return ID and stdcall epilogue are unchanged; no API availability grows.

The repaired retained module passes all four complete queries and 18 public
x86 calls. Each call checks the full caller stack, exact stdcall argument
removal, EBX/EBP/ESI/EDI preservation, bounded synchronous return and zero
outstanding/overflowed guest spans. Cleanup frees shared storage, destroys the
heap, frees all direct guest allocations and stops host audio if present.
The existing sparse timezone boundary test also passes after the repair.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes; its
module SHA-256 is
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`,
identical to the retained repaired module tested above.

The source file contains foreign directory API edits. The repair and its
dependent focused test remain uncommitted in the shared tree; the independently
ready note is published. Evidence retains the exact timezone-only patch,
owned new-file patches, relevant Git diff, module hashes, build facts, logs
and finite supervision receipts. Recover source from the recorded Git commit
plus patches, never from a source-tree snapshot. Run after building:

```sh
node test/test-timezone-shared-output.js
node test/test-timezone-info-boundaries.js
```

No game/browser route, Wine/Windows reference, worker, benchmark box or
deployment was used. Emulator fixtures take one free weighted slot with
finite native supervision and a 6 GiB free-disk floor. Evidence stays below
the 200 MiB reservation; box ID/state/expiry/stop receipt are all null.
