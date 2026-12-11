# GetClassLong GCL_STYLE across desktop clients

This is Win98 guest API compatibility inside the emulator. Tests use normal
public API calls and allocated guest metadata; there is no real input collection,
external target, Wine reference run, fuzzing, or inferred Win98 LastError parity.

## Fault and narrow repair

`handle_GetClassLongA` delegated entirely to `class_long_get`, which resolves an
HWND only against the caller's USER/class tables. A live HWND belonging to another
desktop client therefore returned zero for GCL_STYLE even when its owner had
registered literal nonzero CS_* bits. GetClassLongW delegates to this named handler.

For index -26 only, a nonzero HWND absent from local live USER records now asks
read-only host selector 22. Known retired HWNDs still return zero first; NULL and
local live HWNDs retain their existing class helper behavior. All other GCL fields
continue through their original path. Class registration, storage, setters,
conversion, helpers, window procedures and lifecycle are unchanged.

Selector 22 reads `class_long_get(hwnd, -26)` from the live owner in a shared
renderer, or the owner's published `classStyle` scalar over ProcessDesktop's
Worker/socket transport. That scalar is independent of the window's WS_* style.
The existing read-only class helper needs one export alias, declared beside the
named getter; its implementation is unchanged. No renderer-only record is used
as class authority. Retired processes and missing/host-only HWNDs return zero.

## Public proof

`test/test-class-style-desktop.js` loads the full canonical production module and
a generated PE. Two independent clients register classes using actual
RegisterClassA/W: ANSI style 0x2b (CS_VREDRAW, CS_HREDRAW, CS_DBLCLKS, CS_OWNDC),
Unicode style 0x208 (CS_NOCLOSE, CS_DBLCLKS). Window styles use separate WS_* bits.
Both clients have independent class tables, HWND ranges and guest call stacks.

Literal observer GetClassLongA/W calls are compared against those registration
constants and owner public lookups. The test additionally checks owner class
record lookups when the alias exists, sibling visibility after legitimate A/W
SetClassLong changes (including zero), hidden/visible custom and native controls,
Unicode class names, zero window procedures, native windows without surfaces,
WM_DESTROY and WM_NCDESTROY queries from real x86 procedures, retirement gaps,
numeric HWND reuse with a different class, reverse-direction queries and process
retirement. Shared-renderer and actual two-client Worker/socket routes both run.

Stack cleanup, nonvolatile registers, guest continuation, code/stack canaries,
class/window metadata, callbacks, queues, LastError preservation and other GCL
fields are checked. Local/retired/NULL queries cannot consult foreign authority;
nonlocal GCL_STYLE queries use exactly selector 22. No foreign Win16 HWND mapping
is invented; the existing actual USER.131 NE bridge is tested locally.

Evidence: `scratch/runs/class-style-desktop-fix-20261211T3460/`.
The original public module reproduces 172 foreign failures; candidate and locked
build pass 730 checks. Disabling only the named fallback, or disabling selector
22 transport, produces the same 172 foreign failures (558 remaining checks pass).
The disabled module has identical ABI and differs in exactly code body #3554.
The export alias adds the compiler's ordinary export wrapper to the original
module; that declaration/reference shift is recorded, not claimed ABI-identical.
Candidate and locked build have identical ABI and all code bodies.

The existing GetClassLong lifetime test's host-effect expectation was updated
only for nonzero, nonlocal, nonretired GCL_STYLE: exactly `get_window_info(h|0,22)`
is permitted. Its original 22 failures were obsolete no-host assertions; a first
expectation correction left two signed-high-HWND trace failures. Both logs are
retained. Value, read-only, error and local-retirement assertions were unchanged.
The corrected full test passes 3648 checks plus six actual USER.131 NE cases;
SetClassLong passes 3727 checks plus fourteen actual USER.132 NE cases.

The first three-guest desktop attempt stopped at its source identity guard when
a concurrent peer changed source during compilation. Its scope was closed; the
second scope acquired all three slots just before an explicit queue cancellation;
its supervisor stopped the compile/process scope with no leaks. The fresh required
run passed using a coordinated source-stability window and all three weighted
emulator locks. No stale endpoint was contacted.

All eleven focused suites passed: GetClassLong, SetClassLong, registered class
info, unregister, Unicode validity, custom dialogs, class mapping, native class
names, selectors 20 and 21, and the actual OS-process desktop. The registration
suite ran once (3808 PE checks plus four actual USER.404 NE cases). The build
passed under Node 24.18.1 with `flock /tmp/wine-build.lock bash tools/build.sh`.
Finite lock queues that expired before guest start and an initial Git recovery
output-buffer limit failure are retained separately; Git recovery subsequently
proved both 157-input modules byte-exact. No broad registration PE rerun occurred.
