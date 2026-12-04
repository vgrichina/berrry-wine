# GetSystemTimeAsFileTime allocated shared output, 2026-12-04

Run: `20261204-refill-1046-filetime-clock-shared`.

This checks emulator calendar compatibility for game-save timestamps. No game,
Wine reference, Windows reference capture, browser route or benchmark box is used.

Existing `test-system-filetime.js` covers carry and unsigned elapsed values through
a direct handler wrapper; `test-system-time-boundaries.js` covers sparse crossings
and NULL through wrappers; `test-set-local-time-native.js` includes a public linear
FILETIME read. `test-system-time-shared-output.js` exercises public SYSTEMTIME,
which is a different 16-byte record. None covers the public FILETIME export writing
eight bytes into an actual HEAP_SHARED allocation with the controls below.

`test/test-system-filetime-shared-output.js` uses the ordinary compiled module,
the authored Kernel32 PE fixture, GetModuleHandleA/GetProcAddress and real x86
PUSH/CALL/RET instructions. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and
HeapValidate establish allocation authority. A 40-byte shared allocation and a
40-byte linear allocation each hold an eight-byte destination between 16-byte
guards. Each is queried twice with different poisons at each fixed UTC instant.
The entire destination allocation, other allocation and 4096-byte caller stack
are checked. Every call checks exact stdcall cleanup, EBX/EBP/ESI/EDI preservation,
zero span cursor and zero span overflow. EAX is ignored for this VOID API.
HeapFree/HeapDestroy and guest allocation cleanup are exercised; the borrowed
GetModuleHandleA handle needs no FreeLibrary. The host audio scope closes.

Independent literal little-endian FILETIME oracles:

| Authored UTC instant | Calendar milliseconds | Eight bytes |
| --- | ---: | --- |
| 1999-06-01T12:34:56.789Z | 928240496789 | `503c04282bacbe01` |
| 2000-02-29T23:58:47.321Z | 951868727321 | `9050e4ea1083bf01` |

The literals can be checked without Date or the production Unix epoch offset:
145517 / 145790 Gregorian whole days since 1601-01-01, plus 45296789 /
86327321 milliseconds of the day, respectively. Multiply days by 864000000000
and milliseconds by 10000. The retained `oracle-check.cjs` independently counts
Gregorian years/months. Expected bytes in the tracked test are literals, never
production conversion results. Each query samples the fixed emulated UTC clock
exactly once; elapsed ticks remain 123456 and the virtual calendar offset stays zero.

Result: no production defect. Eight queries and 22 public calls pass. The tested
module SHA-256 is `e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`.
The mandatory locked build passes. Relevant handler/span/heap function pins and
host clock/fixture pins match HEAD; all 152 compiler inputs match their recorded
hashes. Foreign changes in the shared tree remain untouched.
Focused controls pass: `test-system-filetime.js`,
`test-system-time-boundaries.js` (37 crossings plus NULL), and
`test-file-times.js`. Final supervised scopes exit zero with no tracked leaks;
the sampled free-space minimum exceeds 6 GiB and retained evidence is below
the 200 MiB reservation. No box was created: box ID/state/expiry/stop receipt
are all null.

Evidence is in `scratch/runs/20261204-refill-1046-filetime-clock-shared/`:
retained module and compiler facts, exact relevant Git diffs, owned new-file and
commit patches, oracle log, build and focused logs, finite native-supervisor
receipts, publication log and final `result.json`. An initial supervisor require
path typo failed before supervision; a premature fixture launch failed on ENOENT
before instantiation while the build was queued. Both are retained honestly.
Fresh supervised execution uses the completed retained module. Emulator work
takes one free weighted slot; no slot is held while waiting for the build lock.
