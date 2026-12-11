# IsIconic / IsZoomed on the shared desktop (2026-12-11)

This repairs Win98 emulator guest USER API compatibility. It uses ordinary
public APIs and allocated guest metadata, without real input collection,
fuzzing, Wine reference runs or security research. No numeric Win98 LastError
parity is claimed; the existing emulator LastError policy remains unchanged.

## Public failure and repair

The former handlers required a live row in the calling instance. A live HWND
owned by another guest process therefore returned FALSE even after its owner
called ShowWindow to minimize or maximize it. The unchanged canonical full
module (Git `e2781f440f529500af8031d4643b5959cd0bfd2d`) reports 379 passing and
109 failing checks, exclusively foreign minimize/maximize answers. The proof
uses two actual ProcessDesktop Worker/socket clients, literal GetProcAddress
queries, independent owner-local IsIconic/IsZoomed calls, and public
GetWindowPlacement as a second state oracle. Initial published USER rows
correctly identify the live owner but lack explicit show-state fields.

Only absent-local-row queries use the existing `get_window_info` import:
selector 7 means the live USER minimize bit, selector 8 the live USER maximize
bit. Local live queries still use their own USER state. NULL and known local
retirement still return FALSE without consulting the host. Unknown HWNDs,
desktop-only handles, renderer-only records and retired processes return FALSE.

The shared-renderer host reads the existing `wnd_is_minimized` and
`wnd_is_maximized` exports only after validating the registered owner's live
USER row and lifetime. ProcessDesktop's existing row producer carries two
explicit booleans from those same exports. Foreign queries read only the
accepted published booleans; missing fields yield FALSE. Rendered dimensions,
style guesses and inherited parent/owner state never supply these bits.
Selector 6 (IsWindowEnabled), import signatures, helpers, registration,
conversion, publication timing, ordering and lifecycle transitions are preserved.
Owners publish after ordinary guest batches, as before; an observer cannot
refresh an owner's unpublished state.

## Tests

`test/test-minmax-desktop.js` loads the full production source module and
resolves literal public APIs through a synthetic PE. The repaired matrix has
488 passing checks, covering both client directions; hidden custom, builtin,
Unicode, child, owned and zero-WNDPROC windows; maximize, minimize from normal
or maximized, hide/show, restore; parent/owner independence; actual guest
WM_DESTROY/WM_NCDESTROY queries; local retirement before renderer unpublication;
foreign retirement and numeric HWND reuse. A second pair shares the real
renderer registry, including a live native USER row without a surface and an
exited owner retaining its rows. Queries preserve guest continuations,
nonvolatile registers, stack/code guards and USER/renderer state.

A generated NE exercises real loader-relocated far USER.31 and USER.272 calls,
ShowWindow, CreateWindow and DestroyWindow, with 28 passing cases, live
far destruction callbacks, Pascal cleanup and register/output guards.

Reproduce with Node 24:

```sh
node test/test-minmax-desktop.js
WINE_TEST_WASM=/path/to/module.wasm node test/test-minmax-desktop.js
MINMAX_DESKTOP_NEGATIVE=1 node test/test-minmax-desktop.js
```

The last command corrupts only selectors 7/8 and must fail: 379 PASS / 109 FAIL,
while all 28 actual Win16 cases still pass. Compiling with only the two handler
repairs disabled produces the original module byte for byte and the same
109 public failures. Baseline/candidate ABI matches and only two compiled
function bodies differ (2521 and 4491 in this pair).

The existing invalid-target regression now permits exactly one read-only
selector-7/8 host query for an absent local row. Its BOOL, query immutability,
LastError, NULL/live/known-retired no-host-call checks remain intact. Its first
candidate run had 20 failures solely because the old fixture prohibited even
these read-only imports; all return and state checks already passed.

Evidence, exact module and source hashes, patches, focused checks, build log,
process-scope cleanup receipts and publication status live in ignored
`scratch/runs/minmax-desktop-fix-20261211T3400/`. `result.json` is written last.
The focused-list incident is retained: the existing window-show-state test
accidentally launched its finite 220-batch Solitaire fixture, completed PASS,
and was not repeated. It is not evidence of this foreign-query repair.

Validation also includes a Node 24 `flock /tmp/wine-build.lock bash tools/build.sh`
and focused minmax, placement, enabled/Unicode state, class registration/mapping,
activation, desktop, constructor/foreground/timer retirement and actual Win16
bridge checks. A class-mapping compile initially refused a concurrent source
change (before running a guest); that scope is retained and a fresh ordinary
run supplies the stable-source result.
