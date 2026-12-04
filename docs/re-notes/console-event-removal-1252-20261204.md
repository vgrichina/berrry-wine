# Public console event count after removal — 2026-12-04

This is Windows 98 emulator guest-input compatibility, never real-user capture.
Production was read-only. The prerequisite fixture export repair `4396279b7`
is present. No equivalent public three-write/one-read/two-count test with
allocated shared and linear output guards was found.

Existing coverage inspected: `test-console-input.js` counts two events before
reading one, then checks the internal queue count; `test-console-input-validation.js`
counts two without a preceding removal; `test-console-count-boundaries.js`
checks a freshly reset one-record queue; `test-console-record-boundaries.js`
checks complete three-record drains using an internal count. These remain useful
but do not assert this public consequence.

`test/test-console-event-removal-1252.js` creates a tiny authored PE with public
KERNEL32 IAT imports and runs compiled x86 against the ordinary built module.
It allocates a console, obtains STD_INPUT_HANDLE, flushes initial input, writes
three ordinary ASCII A/B/C key-down INPUT_RECORDs with repeat count one, and
removes exactly the first record with ReadConsoleInputA. Write/read counts are
independently checked as three/one. GetNumberOfConsoleInputEvents must then write
the literal DWORD two twice: once into process-linear storage and once into a
24-byte allocation from a public HEAP_SHARED heap. HeapSize and HeapValidate
establish that allocation's authority. Both results must agree.

All 24 bytes of each count allocation are compared, including before/after
guards and the inactive output. The entire authored source, read destination,
and read-count allocation remain checked. The returned first record is A with
scan 0x1e, key-down and repeat one; its two alignment padding bytes remain guarded.
Every public call checks the complete 4096-byte call stack and 128-byte code
allocation, exact stdcall cleanup, EBX/EBP/ESI/EDI preservation, and closed guest
spans. Cleanup flushes remaining records, detaches the console, checks its window
is absent, frees shared memory, destroys its heap, frees guest scratch, and closes
VFS/audio resources. No console alias handle is opened that needs CloseHandle.
The host input import is an inert zero-return stub; there is no device polling,
interactive browser, game binary, Wine reference, module copy or media copy.

The documented contract is that ReadConsoleInput removes the returned records
and GetNumberOfConsoleInputEvents counts unread records:
[Microsoft low-level console input functions](https://learn.microsoft.com/en-us/windows/console/low-level-console-input-functions),
[count signature and DWORD output](https://learn.microsoft.com/en-us/windows/console/getnumberofconsoleinputevents),
[read signature and record capacity](https://learn.microsoft.com/en-us/windows/console/readconsoleinput).
Current Learn minimum-client tables are not evidence of native Windows 98
availability. No native Windows behavior, A/W matrix, error cases, real keyboard,
browser routing, performance or gameplay is claimed by this bounded test.

Evidence: `scratch/runs/20261204-refill-1252-console-event-removal/` (ignored).
Initial focused run passed 17 public calls and two count queries, with module
SHA-256 `246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`
and deterministic fixture SHA-256
`0a1a7c1470cea5a96e1378698a781f033da81b6ddc57eea54d8fdc15f8411155`.
The focused test passed again after the required locked build with the same
module SHA-256. Existing queue, input-validation and count-boundary tests all
passed; `flock /tmp/wine-build.lock bash tools/build.sh` passed. The repository-wide
evidence checker exceeded its bounded 256-KiB output limit (ENOBUFS/SIGTERM), so
no global evidence-check pass is claimed. Task-local artifacts are checked
separately. No production defect was reproduced; this change adds regression
coverage only. Foreign working-tree changes are preserved.
