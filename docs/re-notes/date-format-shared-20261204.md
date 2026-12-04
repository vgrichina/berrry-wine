# GetDateFormatA shared output, 2026-12-04

Run: `20261204-refill-1139-date-format-shared`.

Wine Assembly Windows 98 game rendering/API compatibility. Any input is
emulated guest input, never real-user capture. Production remained read-only;
no defect was reproduced. Existing `test/test-date-time-format.js` covers
formatting through handler wrappers and synthetic sparse mappings, but has
no public compiled-x86, actually allocated `HEAP_SHARED` date output case.

`test/test-date-format-shared-output.js` loads an authored PE, resolves public
kernel32 exports, and executes x86 PUSH/CALL/RET through the compiler.
Public `HeapCreate(HEAP_SHARED)`, `HeapAlloc`, `HeapSize`, and `HeapValidate`
establish real shared allocations. The single authored valid SYSTEMTIME is
1999-06-01 (Tuesday), midnight, with LCID `0x0409`, flags zero and explicit
`yyyy-MM-dd`. The independent literal is `1999-06-01` followed by NUL:
11 bytes, return count 11. No defaults or wall-clock values supply the oracle.

The normal and compatibility modules each pass seven queries / 28 public
calls: one NULL size query and linear/shared pairs with capacity 0, 11 and 15.
Checks cover all bytes of both 64-byte output allocations (including unused
capacity), the inactive output, an unrelated 73-byte shared allocation, both
guarded 48-byte input allocations, all 4096 stack bytes including expected
call writes, exact stdcall ESP, EBX/EBP/ESI/EDI, span cursor/overflow, heap
validation and complete allocation/heap/DLL/guest cleanup. The host audio
scope closes in finally. All finite supervisor scopes exit zero with no
tracked leaks. Emulator calls use one weighted flock slot; the build holds
only the build lock.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed (wall-time
warning only). Tested normal module SHA-256:
`ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`.
The compiled base/date/heap source matches Git HEAD exactly. At the source
check, 151/152 compiler input hashes matched the current tree; the remaining
base file had a later, foreign `lcmap_string_core` edit. Its compiled hash
matches the retained Git identity, and the date and heap paths are unchanged.
HeapValidate, HeapSize, scalar memory helpers, shared authority and shared
host import comparisons also match HEAD. Foreign WIP was preserved.
This establishes relevant-path independence, not a clean-tree full-suite run.

Contract: Microsoft documents explicit format pictures and zero-capacity,
NUL-inclusive sizing in [GetDateFormatA](https://learn.microsoft.com/en-us/windows/win32/api/datetimeapi/nf-datetimeapi-getdateformata).
The literal is authored from the specified date and picture; this is not a
native Windows reference run. No Wine reference was used. Other dates,
locales, flags, wide APIs, short-buffer failure contents and rendering routes
are outside this narrow fixture.

Evidence retains tested modules, compiler facts, relevant Git binary diffs,
owned new-file patches, source comparisons, logs and supervisor receipts in
the run directory. `result.json` is written last. This synthetic API fixture
has no corpus candidate or gameplay claim. No Boat box was created: box
ID/state/expiry/create/stop receipt are all null. Task evidence remains below
64 MiB, and sampled actual free space stays above 6 GiB.
