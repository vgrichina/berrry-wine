# Console title round trip — 2026-12-04

Run: `scratch/runs/20261204-refill-1244-console-title-roundtrip/`.
Outcome: no defect reproduced against the historical copied-character contract.
Production remained read-only; only the assigned test and this note were authored.
This is Windows 98 emulator game/API compatibility work using an authored PE;
no game binary, real user input, Wine reference, browser route or deployment.

Existing coverage was inspected first and then run successfully:
`test/test-console-title-boundaries.js` and
`test/test-console-screen-buffers.js`. These cover sparse page crossings,
bounded A/W writes, terminators, small buffers and ordinary title round trips.
Neither allocates a title output using HeapCreate(HEAP_SHARED)/HeapAlloc.
The new test adds that allocation distinction without another page-split matrix.

The public signatures are one-pointer BOOL SetConsoleTitleA/W and
pointer-plus-character-capacity DWORD GetConsoleTitleA/W. Kernel32 exports are
resolved with LoadLibraryA/GetProcAddress and invoked by finite compiled x86
calls, with exact stdcall stack effects and EBX/EBP/ESI/EDI preservation checked.
The title is the single authored ASCII string `WA1244`, supplied independently
as ANSI and UTF-16LE. Both getters are checked after each setter, with capacities
16 and 4, once in a linear allocation and once in an actual shared allocation.
Literal expected text, NUL bytes/WORDs and returned counts are independent of
the control getter. Full reads return 6; short reads contain `WA1` plus NUL and
return 3, excluding the terminator. All 16 reads passed (47 public calls total).

The [historical Win32 reference, mirrored here](https://techshelps.github.io/Win32/html/37nj_d7.htm)
describes the return as the length of the string copied. Its Unicode discussion
specifically names Windows NT. [Current Microsoft GetConsoleTitle documentation](https://learn.microsoft.com/windows/console/getconsoletitle)
describes the return as title length and describes bounded, terminated output.
Those formulations differ for truncation. This test deliberately records the
historical copied-count behavior already expected by the existing tests. It
does **not** certify current-Windows required-length behavior, native Windows 98
behavior, or native Win9x availability of the W entry points. No native Windows
VM reference was available or requested, and no handler change is justified by
this result. [SetConsoleTitle documentation](https://learn.microsoft.com/windows/console/setconsoletitle)
defines a nonzero success result and a NUL-terminated input string.

The test checks HeapSize/HeapValidate on real shared allocations, complete
64-byte active and inactive output allocations, the separate 73-byte shared
decoy, both 48-byte input allocations, complete save/restore allocations,
the 4096-byte call stack and 128-byte code allocation. The original ASCII title
is saved before mutation, restored in finally and verified through both getters.
Shared blocks, heap, DLL reference and guest allocations are explicitly freed;
spans finish at zero. VFS handles and host audio are closed in finally. The
fixture's console window is process-owned and ends with the finite harness
process; no explicit FreeConsole/detachment behavior is claimed.

Validation: syntax check, both existing console tests, the new test, and
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The final guarded
revision was tested after the build against module SHA-256
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.
The build emitted a wall-time budget warning but passed its enforced budgets.
The earlier focused run used a different pre-existing module and predates the
save/restore guard tightening; its pass is recorded separately, not substituted
for the final run. Existing tests compiled the shared current WIP; their precise
compiler receipts were not retained. The final module was not copied, and its
clean-tree provenance is not asserted. Evidence records module/input hashes,
the contemporaneous Git commit, relevant working-tree binary diff and owned
new-file patches; foreign WIP remains untouched.

All emulator scopes used one available weighted flock slot and closed their
process groups. The build took only the build lock. The minimum monitored
available space was 6,305,320,960 bytes, above the 6,000,000,000-byte floor;
the extra task evidence is below 8 MiB. No boxes were created: box ID, state,
expiry, creation time, stop time and stop receipt are null. No workers spawned.
