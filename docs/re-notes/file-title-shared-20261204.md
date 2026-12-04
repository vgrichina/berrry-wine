# GetFileTitleA allocated shared output, 2026-12-04

Run: `20261204-refill-1139-file-title-shared`.

Existing Notepad/WordPad tests exercise GetFileTitleA on application dialog
routes, but inspection found no equivalent public compiled-x86 coverage with
an actual HeapCreate(HEAP_SHARED)/HeapAlloc allocation. Added one bounded
fixture in `test/test-file-title-shared-output.js`. Production stayed read-only.

The authored in-memory PE resolves Kernel32 and Comdlg32 public exports and
executes x86 PUSH/CALL/RET sequences through the normal interpreter. It creates
a shared heap with flag 0x04000000 and allocates real 64-byte output and
73-byte unrelated blocks, checking HeapSize and HeapValidate. One ordinary
input, `C:\SAVE\ONE.DAT`, is passed twice: process-linear and allocated shared
output, each at offset 24 with capacity 16. Both independently match the eight
literal bytes `4f 4e 45 2e 44 41 54 00` (`ONE.DAT` plus NUL).

[Microsoft's contract](https://learn.microsoft.com/en-us/windows/win32/api/commdlg/nf-commdlg-getfiletitlea)
declares a SHORT return and zero on success. The test checks the signed low
16 bits, leaving unspecified upper EAX bits unconstrained. Microsoft also
notes display-name extensions depend on user preference; this fixture pins
the owner's requested emulator literal and does not claim every Windows
configuration displays extensions. No Windows VM or Wine reference was used.

Both queries passed, with 25 public x86 calls in total. Checks cover every byte
of each output allocation, unused capacity, inactive output, full guarded
64-byte source, unrelated shared allocation, and all 4096 stack bytes including
argument and return-address slots. Every call verifies stdcall stack cleanup,
EBX/EBP/ESI/EDI preservation, and zero span cursor/overflow. Cleanup frees both
shared blocks, destroys the heap, releases both acquired DLL references, frees
all guest allocations, and stops harness audio. No dialog, media, game route,
real-user input, browser, worker, or benchmark box was needed.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passed, with only
the shared-box wall-time budget warning. The initial finite build scope failed
on another worker's transient undefined `is_shared_heap_addr` call in
`get_string_type_core`; its owner corrected it before the successful second
build. Both build receipts and the fixture receipt report no tracked leaks.
The test ran the module retained under the successful build lock, SHA-256
`5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`.
All 152 compiler-input hashes matched the checkout immediately after the run.
The target handler, string/byte-access helpers, and heap handlers matched HEAD;
foreign production WIP was preserved. Evidence retains the compiler facts,
exact production diff, module, logs, receipts, and owned-file patches.

Reproduce after building: `node test/test-file-title-shared-output.js` under
one free `/tmp/wine-emu-slot-{1,2,3}.lock`, with finite native supervision.
Only this ordinary successful ANSI case is covered; no invalid paths, short
buffers, Unicode, dialogs, display preferences, game acceptance or performance
claims are made. This is emulator API compatibility coverage for Windows 98
games, and any guest input is emulated rather than real-user capture.
