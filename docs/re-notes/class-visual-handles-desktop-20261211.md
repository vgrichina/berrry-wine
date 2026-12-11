# Live foreign class visual handles (2026-12-11)

This is internal Windows 98 emulator guest API compatibility. Ordinary public
API calls use valid allocated guest metadata. Cursor/icon values remain opaque
32-bit handles: this change does not dereference them across processes, render
with them, or change GDI lifetime, registration, conversion or window lifecycle.

The named GetClassLongA/W handler used the caller's local class lookup for
GCL_HCURSOR (-12) and GCL_HICON (-14). A live foreign HWND has no local class
slot, so it returned zero even when its owner registered a supported nonzero
LoadCursor/LoadIcon result and retrieved that value through the public API.

The fix adds only those two foreign fallbacks, using read-only selectors 26
(cursor) and 27 (icon). Shared-renderer lookup requires a live USER owner with
an active lookup lifetime. ProcessDesktop publishes classCursor/classIcon
from the unchanged class_long_get export and returns the authoritative live
row's scalar value. Local, NULL, known-retired, missing, host-only and unknown
policies remain intact. Existing selectors 22 (class style), 23/24 (child
snapshot/identity) and 25 (background) keep their existing branches and bytes.

GCL_HICONSM (-34) remains unsupported by the local class-long field mapping.
Valid RegisterClassExA/W calls with stock hIconSm values still produce zero
through both owner getters and setters. This is a preserved emulator limitation,
not Windows parity. There is no small-icon fallback, classIconSm publication,
selector 28, new export/import, shared-helper change or procedure export.

`test/test-class-visual-handles-desktop.js` loads the full production module
and a synthetic PE, resolves USER functions through guest GetProcAddress, and
executes actual x86 public calls. It uses LoadCursorA/W IDC_ARROW/IDC_WAIT and
LoadIconA/W IDI_APPLICATION/IDI_HAND/IDI_QUESTION/IDI_EXCLAMATION identifiers.
System icon loads currently return an opaque non-renderable handle; that
existing behavior is sufficient for handle equality and is not extended here.
The exact returned bits written into RegisterClass/Ex metadata supply the
independent oracle; owner GetClassLongA/W confirms local support separately.

Two independent Worker/socket desktop clients and two shared-renderer clients
cover ANSI/Unicode custom and builtin classes, hidden/visible windows, zero
handles, zero procedures, both live WM_DESTROY/WM_NCDESTROY queries, retirement
before surface removal, process retirement and numeric HWND reuse. Legitimate
owner SetClassLongA/W changes are observed through two existing class siblings.
Query checks retain class/window and icon metadata, owner state, callbacks,
queues, inherited LastError, stdcall frames, nonvolatile registers and guest
code canaries. These are emulator regressions, without a Windows 98 LastError
parity claim. Other GCL fields retain their value policies; existing tests only
extend exact trace expectations for the two newly supported foreign selectors.

Evidence: `scratch/runs/class-visual-handles-desktop-fix-20261211T3472/`.
The corrected original public baseline produced 1,900 PASS / 408 FAIL: 204
foreign cursor and 204 foreign icon failures. All 576 small-icon checks passed.
The candidate produced 2,356 PASS / 0 FAIL, including 48 new authoritative
published-field checks. The Node 24.22.1 build passed with
`flock /tmp/wine-build.lock bash tools/build.sh`. Original/candidate modules
have identical ABIs and differ only in named GetClassLong body 3554; the other
18,076 bodies match. Disabling both new branches reconstructs the original
module byte for byte. All 157 original and candidate Git source inputs and
recompiled modules recover byte for byte from the retained Git refs and diff.

The initial fixture incorrectly expected nonzero small-icon support (432
local/foreign small-icon failures in addition to the 408 supported foreign
failures). The corrected fixture preserves the unsupported policy. An initial
negative-compile fixture used an incorrect VFS key and produced unchanged
modules; the byte-identity assertion caught it before runtime. Both incidents
are retained with their corrected results.

The locked public module also passes all 2,356 checks. Disabling only the cursor
or icon branch gives 2,152 PASS / 204 foreign failures for that field, leaving
the other field and all 576 small-icon checks passing. Independently returning
zero for selector 26 or 27 produces the same field-specific result. Disabling
both branches gives 1,948 PASS / 408 foreign failures with owner publication
retained; the 48 publication checks explain the difference from the original
baseline's pass count.

All twelve focused suites passed: GetClassLong (3,648 plus 6 actual Win16
USER.131 cases), SetClassLong (3,727 plus 14 USER.132), class registration
(3,808 plus 4 USER.404), stock icon metadata, Unicode validity, unregister,
custom dialogs, class/name mapping, controls, window timer lifetime, and the
existing foreign class-style/background suites. The existing fixtures change
only exact host-query expectations for -12/26 and -14/27.
The actual three-guest OS-process desktop test also passed under all three
weighted emulator locks, with the concurrent peer sources stable for compilation.
Its exact source inputs and peer diff are retained separately from the canonical
cursor/icon module. That makes thirteen focused suites in total.
