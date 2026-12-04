# GetICMProfile allocated shared-heap output (2026-12-04)

Run: `20261204-refill-1055-gdi-icmprofile-shared`.
Purpose: Windows 98 emulator rendering compatibility for original games.
No Wine reference, host profile lookup, game binary, browser, or remote box.

Existing `test/test-icm-profile-mapping.cjs` exercises ANSI sparse-page output,
custom profile ownership and DC state through public dispatch. It does not
allocate a `HEAP_SHARED` heap. The GDI public-metafile and p0/p1 tests also lack
allocated shared output. No equivalent allocated public-x86 regression was
found. Production stays read-only.

`test/test-gdi-icmprofile-shared.js` loads an authored PE, resolves APIs through
public GetProcAddress and executes x86 PUSH/CALL/RET instructions. HeapCreate
uses HEAP_SHARED (`0x04000000`); HeapAlloc creates distinct live string, count
DWORD and unrelated allocations, verified with HeapSize/HeapValidate. String
and count locations cover linear/linear, linear/shared, shared/linear and
shared/shared. Shared addresses are verified in the authority range rather
than manufactured with VirtualAlloc or page-table aliases.

The literal default ANSI string is `sRGB Color Space Profile.icm` (28 bytes
plus NUL). SetICMProfileA configures `C:\WINDOWS\COLOR\Game_Profile_47.icm`
(36 bytes plus NUL); overwriting the caller's input proves the setter owns
its copy. This path belongs to the emulator's profile model; the fixture does
not claim a real host profile file exists.

The 312 queries cover every insufficient capacity, exact capacity, extra
capacity, unsigned maximum capacity, NULL filename, NULL count, and invalid
DC. Every query compares complete allocations, including 16-byte count guards,
string guards, inactive outputs and unrelated linear/shared allocations.
Every public call checks the full 4096-byte caller stack, exact stdcall ESP,
EBX/EBP/ESI/EDI preservation, bounded return, and zero span cursor/overflow.
Cleanup attempts every owned DC, profile copy, shared allocation, heap, DLL
reference and guest allocation even after an assertion failure, and stops audio.

The [documented API contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-geticmprofilea)
uses bytes for A and WCHARs for W; successful output includes the terminating
NUL in the used count. A W encoding of the configured literal would occupy
74 bytes including its UTF-16LE NUL, with a count of 37 WCHARs. **That Unicode
output was not executed:** public GetProcAddress returns zero for
GetICMProfileW, and no W handler/API-table row exists. Microsoft documents
Win95/98/Me W support through the separate Microsoft Layer for Unicode. The
test explicitly pins the unavailable export; it never substitutes A for W.
Adding Unicode-layer support is separate work.

Two existing policies differ from the documented API: the emulator returns
FALSE on a NULL filename query (documentation says TRUE), and insufficient
capacity preserves LastError (documentation says ERROR_INSUFFICIENT_BUFFER,
122). Required count output and untouched short-buffer contents are checked
separately. These known policies already appear in the sparse mapping test;
this allocated-output regression preserves them and does not label them as
Windows conformance.

Validation and publication details are retained in the run's logs, native
supervision receipts, function identity pins, module hashes, relevant Git
diffs, owned new-file patches and final `result.json`. The initial combined
A/W fixture failed on the unavailable W export after 20 passing ANSI queries;
its cleanup passed and its evidence is retained. The next 280-query ANSI
matrix passed; the final fixture also distinguishes default/custom lengths.

Final validation passed: 312 queries / 972 public compiled-x86 calls, the
existing sparse regression (20,170 queries / 20,216 calls, five renders),
test-tier membership, syntax check, and mandatory
`flock /tmp/wine-build.lock bash tools/build.sh`. The final tested module is
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`;
all 152 compiler inputs matched when retained. All 23 inspected production
functions, the shared-heap host import and shared authority modules matched
HEAD, establishing that this regression is independent of foreign WIP.
No production change or shared-output repair was necessary. The Unicode
output limitation and existing NULL/LastError discrepancies remain explicit.
