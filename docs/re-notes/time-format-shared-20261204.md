# GetTimeFormat shared output, 2026-12-04

Run: `20261204-refill-1125-time-format-shared`.

Wine Assembly Windows 98 game API compatibility; any input is emulated guest
input, never real-user capture. Production remained read-only. No equivalent
public compiled-x86, actually allocated `HEAP_SHARED` fixture was found:
`test/test-date-time-format.js` invokes WAT handler wrappers and synthetic
sparse page mappings instead.

The new `test/test-time-format-shared-output.js` loads an authored PE, resolves
public kernel32 exports, and executes x86 PUSH/CALL/RET through the compiler.
It uses public `HeapCreate(HEAP_SHARED)`, `HeapAlloc`, `HeapSize`, and
`HeapValidate`; the high shared addresses are allocated, not fabricated.
One SYSTEMTIME is 1999-06-01 23:04:57.123, with LCID `0x0409`, flags zero,
and explicit `HH:mm:ss`. The independent literal is `23:04:57` followed by
NUL, return count 9. There are no locale default or wall-clock assumptions.

GetTimeFormatA passed seven queries / 29 total public calls: NULL size query,
then linear/shared pairs with capacity 0, 9 and 13. Checks cover every byte
of each 64-byte output allocation, the inactive output, a separate 73-byte
shared allocation, both guarded 48-byte input allocations, all 4096 stack
bytes including expected call writes, exact stdcall ESP, EBX/EBP/ESI/EDI,
span cursor/overflow, heap validation, and heap/DLL/guest cleanup.

GetTimeFormatW has no public export in the tested module: compiled-x86
GetProcAddress returned NULL. Its text output was **not tested**; no new API
was added. The fixture exercises W with the same single case if it becomes
available. No A defect was reproduced and no handler repair was needed.

Contract sources: [GetTimeFormatA](https://learn.microsoft.com/en-us/windows/win32/api/datetimeapi/nf-datetimeapi-gettimeformata)
defines explicit pictures, capacity and NUL-inclusive query size; its linked
[format picture table](https://learn.microsoft.com/en-us/windows/win32/api/datetimeapi/nf-datetimeapi-gettimeformatex#remarks)
defines HH/mm/ss. These support the authored literal, not a native Windows
reference run. No Wine reference was used. Short-buffer contents, other
locales, defaults and a broader formatting matrix are outside this fixture.

Initial authoring failure: the format/literal used escaped backslash-zero
instead of NUL, causing size 33 rather than 9. The initial slot wrapper also
mistook exit 1 for lock contention and ran that failing fixture three times;
all three completed cleanup. That finite scope closed with exit 1 and
`leaked:false`. The corrected wrapper reserves exit 75 for contention;
the corrected fixture passed with cleanup and `leaked:false`.

Evidence retains exact tested wasm and compiler facts, relevant Git binary
diffs, owned new-file patches, logs and finite supervisor receipts. The time
formatter and shared-address/heap base source files match HEAD; foreign WIP
is preserved. Final build/publication details are in the run's `result.json`.
The mandatory locked build passed (wall-time warning only); its captured
module SHA-256 is `8b8e939a50ca10445c21c9611f4b252f5bc0c930e1e48b3b345d68d332e3d937`.
All 152 compiler-input hashes matched the tree when checked. The fixture
passed again on that module, with the same seven queries and 29 calls.
No Boat box was created (box ID/state/expiry/create/stop receipt all null).
