# Explicit positive GetNumberFormatA — 2026-12-04

Wine Assembly Windows 98 emulator API compatibility. Authored input is guest
API input. No real user input, game media, Wine reference or Windows VM was used.

Run: `20261204-refill-1150-number-format-explicit` (non-corpus API fixture).
The preceding `20261204-refill-1139-number-format-shared` fixture and a fresh
reproduction both returned 0 / ERROR_CALL_NOT_IMPLEMENTED (120) for positive
`1234.5` with NUMBERFMTA `{2,1,3,".",",",1}` on process-linear and actual
HeapCreate(HEAP_SHARED)/HeapAlloc outputs. Expected `1,234.50\0`, count 9.

Only `handle_GetNumberFormatA` in `src/09a7-handlers-dispatch.wat` was edited.
Its explicit path parses invariant positive decimal strings, pads fractional
digits, rounds discarded digits half upwards with decimal carry, strips extra
integer zeros, applies LeadingZero, inserts caller-supplied separator strings,
and applies repeating grouping 0–9 or grouping 32. It counts before writing,
returns the NUL-inclusive size for queries, and rejects short/null/negative
capacities without touching output. Guest `gs8` writes serve linear and shared
outputs. A temporary 4,112-byte guest allocation is freed on every normal exit.
The existing null-format/default behavior is unchanged.

Supported bounds are at most 4,095 input bytes, NumDigits 0–9, LeadingZero 0/1,
Grouping 0–9 or 32, NegativeOrder 0–4, nonnull separator strings of up to
16 bytes each, and zero flags. Negative input, other syntax, larger bounds and
unsupported format/flag values retain explicit error 120; they are not claimed
as complete GetNumberFormatA support. Allocation failure returns error 14.
Invalid input pointers and source/output aliasing are outside this fixture.

Contract sources:
- [GetNumberFormatA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getnumberformata)
- [NUMBERFMTA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/ns-winnls-numberfmta)

`test/test-number-format-explicit-output.js` exercises public exports through
compiled x86 calls. It checks query, short, exact, oversized, null and negative
capacity for the reported case on both allocations. Four small additional
controls check carry (`999.995` → `1,000.00`), LeadingZero and rounding
(`000.125` → `,13`), grouping 32 with no decimals, and a multi-byte decimal
separator (`.5` → `0::500`). Each module passes 20 checks / 74 API calls,
including unsupported negative input and cleanup. Full active/inactive output
allocations, unrelated shared allocation, guarded inputs, 4,096 stack bytes,
stdcall cleanup, EBX/EBP/ESI/EDI, span cursor and overflow are checked.
Both canonical and compatibility modules pass. Original
`test/test-get-number-format.js` and the preceding
`test/test-number-format-shared-output.js` also pass unchanged. An additional
module using the dispatch file from Git HEAD plus only this function passes
the same 20 checks; other source files remain current in that isolation.

The first mandatory locked build failed on another worker's changed
`lib/storage.js` callback census and cancelled compilation; the board records
that failure. Its owner repaired the census review chain, after which a fresh
mandatory locked build passed all gates (24.2 s, no budget changes). Its final
canonical and compatibility modules both pass the same 20 checks; all 152
compiler-input hashes matched the tree at capture. Final canonical SHA-256:
`4009893de2601f01d6e36fcea021d0b77f1dbff2cd553314c9755fd1b88a2a55`. The first evidence-helper invocation failed before runtime due
to an unavailable JS diff dependency and was corrected to use ordinary diff.
Neither failure was hidden or treated as a formatting result.

Production lives in a file with foreign changes. Per the task instructions,
the function repair and its dependent new test remain uncommitted in the shared
tree. The run retains a minimal reverse-checked `repair.patch`, the new-test
patch, exact tested modules and compiler-input facts, relevant Git diffs and
module binary diff. This independent note is the only published path.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
