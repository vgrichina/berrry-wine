# Live foreign class background queries (2026-12-11)

This is internal Windows 98 emulator guest API compatibility, using valid
allocated guest metadata and ordinary public USER/GDI calls. Brush values are
opaque 32-bit handles. No foreign dereference, rendering, GDI lifetime, class
registration, setter, shared-helper or window lifecycle change is involved.

The named GetClassLongA/W handler used the caller's local class lookup for
GCL_HBRBACKGROUND (-10). A live foreign HWND has no local class slot, so this
returned zero even though its owner registered a nonzero hbrBackground and
could retrieve it through the public API.

The repair retains the local/NULL/known-retired paths and adds only a -10
foreign fallback to read-only get_window_info selector 25. Same-renderer lookup
requires a live USER owner and active lookup lifetime. ProcessDesktop publishes
classBackground from the unchanged class_long_get export and returns that
scalar from the authoritative live row. Missing, retired, host-only and unknown
rows yield zero. This reuses the class-style worker's export alias.

`test/test-class-background-desktop.js` loads the full production module and a
synthetic PE. Actual x86 GetProcAddress results drive literal GetClassLongA/W,
RegisterClassA/W, SetClassLongA/W, CreateWindowExA/W and DestroyWindow calls.
Two independent Worker/socket desktop clients and two shared-renderer clients
exercise ANSI and Unicode custom classes with COLOR_WINDOW+1 (6),
COLOR_BTNFACE+1 (16), and BLACK_BRUSH obtained through GetStockObject. Each
class has two live siblings; changes through either setter are checked against
independent registered values and the owner's public getter. Zero background,
hidden/visible native controls, zero procedures, both live destruction messages,
retirement gaps, process retirement and numeric HWND reuse are covered.

Queries preserve class/window state, owner state, callbacks, queues, LastError,
stdcall frames, nonvolatile registers and guest code canaries. Other class
fields, including the peer's STYLE selector 22, retain their values and query
routing. These are emulator regression assertions, not a measured Windows 98
LastError parity claim.

Evidence is in `scratch/runs/class-background-desktop-fix-20261211T3468/`.
The original full module produced 646 PASS / 220 FAIL, all failures foreign
background reads. The candidate and Node 24 locked build produced 890 PASS /
0 FAIL; the extra 24 checks validate newly published classBackground rows.
The original and candidate modules have identical ABIs and differ in exactly
one code body (named GetClassLong handler, body 3554). Removing only the new
branch reproduces the original module byte for byte. Git input hashes and
binary diffs retain recovery without source-tree copies.

With the owner publication retained, disabling only the new named branch gives
670 PASS / 220 FAIL. Independently zeroing selector 25's returned value gives
the same 220 foreign failures. The disabled module is SHA-256 identical to the
original; the locked build matches every candidate ABI section and code body.

Focused validation includes GetClassLong and actual Win16 USER.131 (6 cases),
SetClassLong and USER.132 (14), class registration and USER.404 (4), GDI stock
selection, Unicode validity, unregister, custom dialogs, class mapping and names,
window timer retirement, the peer's class-style desktop test, and the actual
three-guest OS-process desktop test. The two existing tests change only their
exact host-query expectations for -10/25; STYLE/22 and all value, read-only,
retirement, LastError and ABI assertions are preserved. The full build ran under
Node 24.18.1 with `flock /tmp/wine-build.lock bash tools/build.sh`.
