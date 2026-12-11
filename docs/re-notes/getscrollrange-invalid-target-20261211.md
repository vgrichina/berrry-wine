# GetScrollRange invalid-target admission (2026-12-11)

Run: `getscrollrange-invalid-target-fix-20261211T3248`.
This repairs Win98 guest USER/scrollbar compatibility for original games.

`handle_GetScrollRange` previously called `wnd_table_find` directly. NULL
could select an unused row, and absent/retired targets could still write the
optional outputs and return TRUE. Seven added lines use `wnd_lookup_live`
before the existing lookup, range reads and guest stores. Failure returns
zero with the same 20-byte stdcall cleanup. Valid axis/range selection,
optional outputs, min-then-max alias ordering and `gs32` stores are unchanged.

The [Microsoft GetScrollRange contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollrange)
requires a window/control handle and specifies zero on failure. It does not
establish a numeric Win98 LastError for this case. This repair preserves the
existing LastError value; the test's sentinel is an emulator compatibility
check, not a Windows error-code claim. Broader selector validation, custom
SBM_GETRANGE forwarding and missing-bar semantics are outside this defect.
No Windows VM or Wine reference measurement is claimed.

The whole-module public regression uses loader-resolved exports and authored
x86, actual RegisterClass/CreateWindowEx/DestroyWindow calls, guest WNDPROC
callbacks and a real continuation. Its 1,890 queries check 1,296 invalid and
594 valid cases: NULL with empty/partial/full/emptied registries, unknown
handles, actual destruction, retired rows while the host mirror still exists,
row reuse and numeric HWND reuse with a fresh generation. Positive cases use
real builtin, custom, hidden and zero-procedure windows, standard horizontal
and vertical bars, and horizontal/vertical SCROLLBAR controls through SB_CTL.

Destinations include linear memory, actual HEAP_SHARED allocations and seven
positions across guest-adjacent mappings with disjoint physical backing.
Every query checks optional pointers, exact and overlapping aliases, output
guards, both full 64-KiB mappings and their independent physical spacer.
Window/scroll/paint state, callback logs, host effects, caller stack guards,
ESP, EBX/ESI/EDI/EBP and guest continuation are checked. All created windows,
classes, heap allocations, mappings and guest allocations are cleaned up.

The original has 1,296 invalid-target failures and all 594 valid queries pass.
The candidate passes all 1,890. Removing only the guard in a fresh compiler
closure reproduces the original module byte for byte and the same failures.
Original/disabled SHA-256:
`2e501698bdd3d901ea4d388aaac5d6142597c388c84a4d67f06deff6016053de`.
Candidate SHA-256:
`7b8d1a767db2668f737cfa7f0d13a03d130bad301da2b8c961784b70d0a08e7b`.

Actual Win16 USER.64/65 far calls run through a generated NE image and the
implemented production adapter. Standard axes and both SBS_VERT orientations
preserve signed WORD ranges, optional far outputs, alias order, output
canaries, Pascal SP and BX/SI/DI. USER.53 destroys the real parent and children.
The existing Win16 void bridge always copies scratch WORDs, even if the
shared handler fails. Observed NULL outputs therefore differ: after the last
valid range, the candidate copies retained [-41,987], whereas the original
NULL partial query copies [0,0]. This is explicitly recorded, not asserted as
bridge parity or a Windows contract. The task owns only the Win32 handler;
`09e-win16-api.wat` is unchanged. No Win16 invalid-output preservation is claimed.

Locked Node 24 build, focused scroll-range/shared/control/lifetime and actual
Win16 results, exact source patches, modules, process-scope receipts and
publication status are retained in the run. `result.json` is written last.
All eleven focused invocations pass, including original/candidate Win16,
9,904 full shared-client queries, 1,856 preserved getter queries and 1,856
preserved setter queries. The final locked build reproduces the tested module
exactly, with all 157 compiler inputs checked. Baseline and disabled-fix
failures are expected controls; all seventeen native scopes close without leaks.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.
