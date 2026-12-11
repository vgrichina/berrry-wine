# GetParent on the shared desktop

This is Win98 emulator guest USER API compatibility. The fixture uses normal
public APIs and valid allocated guest metadata. It collects no real input,
targets no external system and makes no Wine or Windows VM parity claim.

The public GetParent handler admitted only a local live USER row. A live
foreign child or owned popup returned NULL despite the owner's public
GetParent and published parent/owner/style agreeing with literal
CreateWindowExA/W arguments. The first complete reproduction had 500 PASS /
63 FAIL; adding four explicit socket-native/no-renderer checks gives the final
original matrix of 500 PASS / 67 FAIL. The candidate and retained Node 24
locked-build artifact each pass all 567 checks. Restoring only the original
handler or disabling only selector 15 reproduces all 67 foreign failures.

Only handle_GetParent and get_window_info selector 15 change in production.
Local live windows still use wnd_get_parent_api. NULL and locally retained
retired rows return zero without consulting the host. A non-NULL absent local
row can ask the authoritative desktop query. Shared-renderer lookup requires
a live USER row in a live context on the same renderer, then uses the existing
private helper. The Worker/socket path uses its existing live published row:
WS_CHILD returns parent first; otherwise WS_POPUP returns owner; otherwise
NULL. Plain owned overlapped windows retain NULL. Renderer records alone do
not authorize selector 15. Unknown and desktop handles retain zero.

No import, export, metadata, publisher, helper, lifecycle or class-conversion
change is added. Selectors 6–11 keep their existing meanings; ChildPlacement3428
owns the disjoint child-geometry selectors 12–14. GetAncestor3436 reserved
16–18 independently. GetAncestor, SetParent, GWL parent, traversal and ordering
are outside this change.

The new test/test-getparent-desktop.js loads the full canonical module and
executes public x86 imports in two real Worker/socket desktop clients, then
independent modules sharing a renderer. Literal expectations are checked
against owner GetParent, retained USER parent/owner/style and authoritative
publication, then separately against observer GetParent. Cases cover both
query directions; hidden and visible builtin/custom A/W windows; Unicode
classes; zero procedures; native USER windows without renderer surfaces;
nested children, popup chains, child/popup precedence and plain overlapped
policy; live WM_DESTROY/WM_NCDESTROY queries; retained retired rows before
surface deletion; private helper retention; numeric HWND reuse with a new
parent; recursive parent destruction and reuse; retired processes; same-process
native children; and NULL/unknown/desktop policy. Queries preserve caller and
owner metadata, callbacks, stack guards and nonvolatile registers.

Focused validation passes the parent validity suite (202 PE checks and
fourteen actual Win16 USER.46 NE cases including far callback destruction),
parent/owner helper policy, ancestor validity (693 checks), ancestor helpers,
SetParent and popup behavior, public desktop child order (1,034 checks), public
child z-order, actual three-guest OS-process desktop, owned-form activation,
class mapping, class unregister ownership/lifetime, Unicode validity and window
timer retirement. The existing parent-validity test changes only its transport
trace assertion: non-NULL absent rows may perform exactly selector 15;
local/live-retired/NULL paths still perform no host call. Existing return,
mutation and inherited LastError assertions remain unchanged; no Win98
LastError parity is invented. Two-module tests reserve two emulator locks;
the process-desktop test reserves all three.

The Node v24.18.1 build passes under flock /tmp/wine-build.lock. Same-closure
original and candidate modules have identical ordinary non-code sections and
differ in one code body (zero-based body ordinal 2423). The disabled module is
byte-identical to the original. The locked build's ordinary sections and all
code bodies match the candidate; it adds the compiler's region-layout custom
section. All 157 original compiler inputs match Git
80c921bf8c28a47f2a061a3c2a4e066ed1b8a0e7. Reconstructing that commit plus
only the named GetParent change produces the candidate byte for byte.

Evidence: scratch/runs/getparent-desktop-fix-20261211T3432/. The first run's
shared-renderer cleanup incorrectly required the other actor's windows to be
absent; its log is retained, and the corrected cleanup checks owned USER
windows. An initial compile caught an unavailable helper name before any
runtime; the final guard uses the existing wnd_lookup_retired. The first
focused parent run had thirteen trace-only failures from its old no-host-call
oracle; the precise selector assertion described above fixes that fixture.
All frozen artifacts and cleanup actions remain untouched. No bench box was
created.
