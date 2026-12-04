# GetKeyboardLayoutNameA/W allocated shared output

Run: `20261204-refill-1139-layout-name-shared`.

This is Windows 98 game API compatibility for the emulated guest keyboard;
it performs no real-user input capture. Production remained read-only.

Existing coverage was inspected first: `test-keyboard-layout-namew.cjs`
resolves public thunks and checks linear/noncontiguous sparse outputs through
an instrumented dispatcher, while `test-keyboard-layout-boundaries.js` calls
the A handler directly. Neither allocates a HEAP_SHARED output with public
HeapCreate/HeapAlloc calls executed by compiled x86. The layout-list shared
fixture covers a different API. No equivalent layout-name fixture was found.

The independent contract comes from Microsoft's
[GetKeyboardLayoutNameA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardlayoutnamea)
and [W](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardlayoutnamew)
documentation: success is a nonzero BOOL and the output includes the terminating
NUL. [LoadKeyboardLayoutA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-loadkeyboardlayouta)
documents the hexadecimal layout identifier and primary US-English name
`00000409`. The fixture uses that fixed initial project configuration, not the
machine's keyboard or a value calculated from the implementation.

`test/test-layout-name-shared-output.js` boots an authored PE against a supplied
production module. Emitted x86 calls public LoadLibraryA/GetProcAddress thunks
and actually executes HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and
HeapValidate. One 64-byte linear allocation and one 64-byte shared allocation
each receive A's literal nine bytes and W's literal eighteen bytes at offset 24.
All output bytes begin poisoned, including the terminator. Each of four calls
checks the complete allocation, the complete inactive output, and a separate
73-byte shared decoy. Exact byte literals independently establish both text
and NUL; shared-versus-linear comparison is an additional check.

Every public call checks the complete 4096-byte stack allocation (with only
the expected argument/return slots changed), stdcall ESP, finite return EIP,
EBX/EBP/ESI/EDI, zero span cursor and zero span overflows. Public heap frees,
heap destruction and DLL release, guest frees and host audio shutdown run in
finally cleanup, including assertion failures. The configured initial and
final HKL are checked without activating another layout.

The initial fixture passed four queries and thirty public compiled-x86 calls,
including cleanup. No defect was reproduced. The required
`flock /tmp/wine-build.lock bash tools/build.sh` passed; its wall-time warning
is advisory. Retained normal and compatibility modules each passed four queries
and thirty calls, with full cleanup. All 152 compiler-input hashes matched the
captured source at the final module capture. Relevant layout, heap and
guest-access functions matched HEAD;
unrelated concurrent source changes remain foreign WIP.

Limits: one fixed initial US-English layout, valid allocated outputs, one
guest process, and emulated execution only. This does not establish layout
switching, invalid-pointer policy, cross-process heap behavior, real Windows
98 Unicode availability, game rendering or physical keyboard behavior. No Wine
or Windows VM reference, game/browser route, benchmark box or deployment was
used. Evidence contains exact module bytes, compiler facts, relevant Git diffs,
owned-file patches, finite supervisor receipts and final `result.json`.
