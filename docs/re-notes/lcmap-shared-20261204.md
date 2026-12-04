# LCMapString shared output, 2026-12-04

Run: `20261204-refill-1139-lcmap-shared` (ignored evidence in the matching
`scratch/runs/` directory). This is Windows 98 game API compatibility work;
all fixture data is emulated guest data, with no real-user input capture.

The existing `test/test-lcmapstring-wat.js` directly exports the internal
helper and exercises linear allocations. Repository searches found no
equivalent public compiled-x86 coverage using actual `HeapCreate` and
`HeapAlloc` with `HEAP_SHARED`.

The new `test/test-lcmap-shared-output.js` loads an authored PE, resolves
kernel32 exports through public calls, creates a shared heap (flag
`0x04000000`), and allocates its output and unrelated decoy there. It maps
only `aZ7_q\0` to independently authored `AZ7_Q\0`, LCID `0x0409`,
`LCMAP_UPPERCASE=0x200`, once per linear/shared output for A and W.
Explicit source length, destination capacity and return count are each six
characters, including NUL: six bytes for A and twelve bytes for W.
[Microsoft's contract](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-lcmapstringa)
permits explicit inclusion of NUL and requires destination space for it.
No Windows VM reference measurement was made.

Every call executes x86 PUSH/CALL/RET through the emulator, checks exact
stdcall ESP cleanup and EBX/EBP/ESI/EDI preservation, and compares the entire
4096-byte call stack. Mapping checks cover the entire 64-byte active and
inactive output allocations, the entire 48-byte source allocation and the
73-byte unrelated shared allocation. Span cursor and overflow counters stay
zero. Finally blocks free both shared allocations, destroy their heap,
release the acquired DLL reference, free guest allocations and stop host
audio; cleanup assertions also ran after the reproduced failure.

Baseline module: ANSI linear passed; shared ANSI raised
`ESHAREDHEAP_LINEAR_ACCESS` when the helper attempted `g2w` on its output.
The baseline stopped there, so baseline W output was not exercised.
After the exact disjoint board claim, the repair in `lcmap_string_core`
routes only shared destinations through existing `gs8`/`gs16` authority
writes and leaves the ordinary linear stores unchanged. Source translation,
case folding, lengths, error behavior and exported wrappers are unchanged.

An isolated compilation of Git HEAD plus only this repaired function passed
all four literal readbacks and 26 public compiled-x86 calls, including full
guards, ABI and cleanup. The existing LCMapString helper test also passed.
The first mandatory locked build failed on another worker's transient
undefined `is_shared_heap_addr` reference in `get_string_type_core`; its
owner was notified, and the failed scope closed without tracked leaks.
The final mandatory locked build passed (wall-time warning only); its module
was byte-identical to the tested checkout module. All 152 compiler input
hashes matched the checkout at verification. Exact modules, compiler facts,
source/binary diffs, supervisor receipts and results are retained in the run.

The production file subsequently acquired another worker's disjoint
StringType changes. To preserve that WIP and obey explicit-path commits,
the mixed production file and dependent new test remain uncommitted with
an exact owned repair patch and new-file patch in the evidence directory.
This independently useful note is published separately. This fixture does
not establish non-ASCII, other flags/locales, shared sources, in-place
mapping, page boundaries, invalid arguments or short-buffer behavior.
No browser/game route, Wine reference, benchmark box or deployment was used.

## Shared source and combined repair, 17:40 follow-up

Run `20261204-refill-1740-lcmap-input` adopts the released source repair and
`test/test-lcmap-shared-input.js` from run
`20261204-refill-1648-lcmap-shared-input`, together with the original
destination repair and unchanged output fixture above. No second matrix was
added. The source fixture independently varies linear/shared source and
destination for A/W and capacities 0 (NULL destination query), 6 and 10:
24 cases, 51 public compiled-x86 calls including setup and cleanup. Its literal
LCID `0x0409`, uppercase flag, `aZ7_q\0` input and `AZ7_Q\0` output are
unchanged. Each successful query returns six characters; writes consume six
ANSI bytes or twelve UTF-16 bytes. Complete source, active/inactive output,
decoy and stack guards, nonvolatile registers, stdcall cleanup and guest span
closure are asserted, followed by shared heap, DLL and guest allocation cleanup.

The retained 16:48 baseline failed with `ESHAREDHEAP_LINEAR_ACCESS` on the
first shared-source size query after six linear-source cases passed. Its
cleanup succeeded; that failure remains historical evidence, not a fresh
passing run. The adopted core uses `gl8`/`gl16` for explicit-count shared
sources and `gs8`/`gs16` for shared destinations, preserving ordinary linear
loads/stores and the existing case/count behavior. Shared `cchSrc=-1`,
non-ASCII folding, other locales/flags, invalid pointers and overlapping
buffers are outside this fixture's coverage.

The first mandatory locked build in this follow-up failed before compilation
because a concurrent small-icon region declaration lacked its global mirror.
That failed scope closed without tracked leaks. The small-icon owner added
the mirror before the fresh build; no LCMap or unrelated production code was
changed to work around that failure. Both adopted fixtures also pass with an
in-memory compilation of Git `088de5d9e` plus only `lcmap_string_core` from
this repair (host JavaScript remains the shared checkout). No source/module
copies, browser/game routes, Wine references or benchmark boxes are used.

After the owner regenerated the region map, the fresh mandatory locked build
passed (wall-time warning only). All 152 compiler input hashes matched the
checkout at build verification. The built normal and compatibility modules
each pass the 24-case/51-call source fixture; the unchanged output fixture
passes its four cases/26 calls on the normal module. The existing
`test-lcmapstring-wat`, `test-codepage-dbcs` (12 checks), `test-codepage-big5`
(82 checks), `test-codepage-big5-gdi` and `test-file-api-codepage` suites pass
in separate finite supervised scopes. The build and tests run in the mixed
shared checkout; the separate Git-plus-core runs above establish WAT source
isolation, with mixed host JavaScript explicitly retained. Publication stages
only the LCMap function hunk, both adopted fixtures and this note, preserving
the neighboring Locale, StringType and volume-label work.
