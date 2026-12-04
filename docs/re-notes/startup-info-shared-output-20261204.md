# GetStartupInfoA/W allocated shared output

Run: `20261204-refill-1016-startupinfo-shared` (emulator guest compatibility).

Search found `test/test-startup-info-boundaries.js`: private handler calls,
134 sparse page splits, full default output and stdcall checks. It does not
exercise public compiled x86 calls or allocated HEAP_SHARED output. No
equivalent public allocated-shared test was found.

`test/test-startup-info-shared-output.js` loads a generated PE and executes x86
CALLs through public Kernel32 exports resolved by GetProcAddress. HeapCreate
uses HEAP_SHARED (0x04000000), and HeapAlloc/HeapSize/HeapValidate establish
an actual 112-byte shared allocation. An ordinary guest allocation is the
linear control. Each 68-byte output has 16 bytes before and 28 after it.

The 32-bit STARTUPINFOA/W layout is cb at 0, three pointers at 4..12,
eight DWORDs at 16..44, WORD wShowWindow at 48, WORD cbReserved2 at 50,
lpReserved2 at 52 and three standard handles at 56..64: total 68 bytes.
Expected bytes are authored independently of production structure helpers:
cb=68, STARTF_USESHOWWINDOW=1, default SW_SHOWNORMAL=1, and all unused fields
zero. The host's existing applyStartupShow configuration then explicitly
supplies SW_HIDE=0; both encodings and both memory classes must reflect it.
No transient pointer addresses are equated across guest instances.

These are void APIs: incidental EAX values are ignored, never interpreted as
BOOL/HRESULT and never required to agree between A and W. Every public call
checks finite synchronous return, exact stdcall stack adjustment, all caller
stack guards, EBX/EBP/ESI/EDI and empty/nonoverflowing guest span state.
LastError is seeded and checked around each output call. HeapFree and
HeapDestroy BOOL results are checked, all test guest allocations are freed,
and the host audio scope closes.

The retained baseline passes linear GetStartupInfoA and then traps on the
allocated shared destination with ESHAREDHEAP_LINEAR_ACCESS. Cleanup passes
and the supervised process exits 1 with no tracked leak. The initializer's
guest_memset reaches linear translation for authority-owned shared bytes.
The narrowly claimed repair zeroes 17 DWORDs through gs32 for shared
addresses, retaining the existing bulk fill for ordinary/sparse addresses.
The existing field writes, startup-show configuration and A/W void handlers
are preserved. API availability is unchanged.

With the repair, all eight public output queries pass (41 public x86 calls
including setup and cleanup), with complete literal output/guard comparisons,
ABI and span checks. The mandatory locked full build passes. The retained
module SHA-256 is
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`.
The original sparse-boundary test also passes all 134 A/W splits.

The focused test and repair remain uncommitted while this shared source file
contains foreign keyboard/Unicode edits. Evidence retains the exact minimal
repair, relevant working-tree diff and new-file patches. Only this independent
note is published. Recovery uses the recorded Git commit and patches; no
source tree or game media is copied. No Windows/Wine reference run, browser,
game route, worker or external box is used.
