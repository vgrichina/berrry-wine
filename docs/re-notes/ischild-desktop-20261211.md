# IsChild on a live foreign desktop hierarchy (2026-12-11)

This repairs Win98 emulator guest USER compatibility. All windows in the new
fixture come from public CreateWindowExA/W calls with allocated guest metadata.
There is no real input collection, external target, game tracing, Wine reference
run or claim of measured Windows 98 LastError parity.

The named Win32 IsChild handler rejected known retired endpoints, then called
wnd_is_child. That shared helper requires a locally retained parent and walks
local WS_CHILD links. Consequently a second desktop client returned FALSE for
an immediate child and grandchild even though the owner's public IsChild,
GetParent and GetAncestor and the published parent links agreed with the literal
creation arguments. Owner relationships and self queries correctly stayed FALSE.

The fix keeps the shared helper and its internal callback/filter users intact.
Only a zero local answer with an absent local endpoint can use the new exact
readonly host is_child(parent, child) query. NULL, self, known retired endpoints
and wholly local hierarchies stay on their existing paths. The shared-renderer
query resolves live USER identities from registered live contexts, including
native windows without surfaces. The socket desktop query reads one existing
publication snapshot. Both require live endpoints, walk only WS_CHILD parent
links, exclude owner links, and bound the walk to USER's 256-window limit.
Neither query publishes metadata, changes hierarchy, calls guest procedures or
uses renderer-only records as authority. Class registration/conversion,
SetParent, lifecycle, publication and ordering are unchanged. The other workers'
GetAncestor selectors 16–18 and GWL_HWNDPARENT selector 19 remain untouched.

The host import is appended after the header's existing function imports; the
remaining subsystem imports and function indices move uniformly. Its generated
Worker signature has two i32 parameters and one i32 result. Win16 USER.48 and
its local helper are unchanged; actual far-call regression coverage is retained.

`test/test-ischild-desktop.js` runs the full canonical production module and
public x86 thunks with independent Worker/socket desktop clients, then shared
renderer contexts. Literal cases cover parent, immediate child, grandchild,
sibling, owned popup, self and reverse directions; A/W registered classes,
hidden/visible builtin controls, zero procedures and no-renderer contexts;
live WM_DESTROY/WM_NCDESTROY queries; retirement before surface deletion;
recursive destruction, numeric HWND reuse with a different parent, process
retirement, NULL and unknown handles. Queries check callback/metadata stability,
stack guards, continuation count and nonvolatile registers. Owner-side public
queries and published links independently establish the hierarchy.

The existing retired-target fixture changes only its host-trace assertion:
non-NULL absent endpoints may now issue the exact readonly pair query. All
result, state, LastError, retirement and actual USER.48 assertions are retained.

Evidence: `scratch/runs/ischild-desktop-fix-20261211T3444/`.
The initial original full module reports 636 PASS / 52 FAIL. The final matrix
also covers a child beneath an owned popup: original 724 PASS / 62 FAIL,
candidate 786 PASS / 0 FAIL. Restoring only the old named handler in the new import layout
or disabling only the new transport answer each restores those same 62 failures.
The disabled/candidate ABI matches with exactly one changed body (#2529);
the locked Node 24 build matches all candidate ordinary sections and code.
All 13 focused suites pass, including 245 public IsChild checks, 19 actual
USER.48 far-call cases, GetAncestor/GetParent validity and desktop queries,
child order, three-guest OS-process desktop, class mapping/registration,
Unicode validity and window timer retirement. Publication details are recorded
in result.json.

Run the public fixture with Node 24, holding two weighted emulator locks:
`node test/test-ischild-desktop.js`. `WINE_TEST_WASM` selects a retained full
module; `ISCHILD_DESKTOP_NEGATIVE=1` disables only the new host query's result.
Tracked tests never read the ignored evidence directory themselves.
