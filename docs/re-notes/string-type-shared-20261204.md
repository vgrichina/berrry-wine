# GetStringTypeA/W allocated shared WORD output, 2026-12-04

Run: `20261204-refill-1139-string-type-shared` (ignored evidence under
`scratch/runs/`). This is Windows 98 game rendering/API compatibility work.
All input belongs to the emulated guest; no real-user input is captured.

Inspection found `test/test-win98-char-classification.js`, which calls WAT
helpers/handlers directly and uses ordinary `guest_alloc` buffers. No equivalent
public compiled-x86 test actually creating and allocating a shared heap existed.

The new `test/test-string-type-shared-output.js` uses the authored PE fixture,
public kernel32 exports resolved by GetProcAddress, and compiled x86 CALLs.
It checks only the explicit ASCII string `A1`, count 2, CT_CTYPE1. A receives
LCID 0x0409; W has four arguments and no LCID parameter. Both encodings have
an excluded trailing NUL. The independent oracle is:

| Character | Documented C1 bits | WORD |
| --- | --- | --- |
| A | UPPER (0x0001), XDIGIT (0x0080), ALPHA (0x0100) | 0x0181 |
| 1 | DIGIT (0x0004), XDIGIT (0x0080) | 0x0084 |

Sources: [GetStringTypeW](https://learn.microsoft.com/en-us/windows/win32/api/stringapiset/nf-stringapiset-getstringtypew)
and [GetStringTypeA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getstringtypea).
Expected bytes `81 01 84 00` are authored from these definitions, never learned
from the linear result. No non-ASCII classification or Unicode-version claim
is made, and no Wine reference run was used.

Each encoding queries a linear buffer and an actual HeapCreate(HEAP_SHARED)
/ HeapAlloc buffer. HeapSize/HeapValidate verify the 48-byte allocation.
Every call checks exact stdcall stack removal, EBX/EBP/ESI/EDI preservation,
the complete 4096-byte stack image and closed/nonoverflowing span state.
Every query checks the entire 48-byte active allocation (four output bytes,
44 guards), entire inactive output, both entire 48-byte source allocations,
and an unrelated 73-byte shared allocation. Cleanup releases every shared
allocation, destroys the heap, balances LoadLibrary/FreeLibrary, restores last
error and frees guest allocations, including after the reproduced exception.

Baseline module: A linear returned `01 01 04 00`, omitting C1_XDIGIT. The next
A shared call raised `ESHAREDHEAP_LINEAR_ACCESS`; cleanup passed. Baseline W
was not reached. A launcher import-path error before any emulator launch is
retained separately in `baseline.log`.

After the exact disjoint board claim, only `get_string_type_core` was repaired:
shared output bypasses linear translation and writes WORDs through existing
authority-aware `gs16`; ASCII hexadecimal characters receive C1_XDIGIT in
this core. Existing IsChar helpers and non-ASCII classification stay intact.
The initial helper-name typo briefly broke other workers' builds; it was
corrected to the existing `shared_heap_address` before the successful build.

The mandatory locked build passed (wall-time warning only). The normal and
compatibility modules each pass four queries and 29 public compiled-x86 calls,
all guards, ABI and cleanup checks. All 152 compiler-input hashes matched the
retained candidate facts at capture. The existing classification regression
also passes. Evidence retains the exact tested modules/facts, relevant Git
diffs, baseline-to-candidate binary diff and owned new-file patch.

The source file also contains another owner's LCMapString work. Preserve that
WIP: the narrow reverse-checked `repair.patch` and dependent new test remain
uncommitted; this independent investigation note is published. An additional
in-memory compilation replaces this one source file with its recorded HEAD
version plus only the owned core patch; its four-query fixture also passes,
checking separation from LCMapString.
Other source files and host imports remain those of the shared checkout;
this is not a pristine whole-tree or real Windows acceptance claim.

No game/browser route, performance claim, remote box, deployment, worker or
real Windows run was involved. The task reserves at most 64 MiB additional
disk, uses finite native supervision and a weighted emulator flock for short
fixtures, and keeps the sampled /home free-space floor above 6 GiB.
