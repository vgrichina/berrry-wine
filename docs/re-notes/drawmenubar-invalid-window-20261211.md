# DrawMenuBar target admission — 2026-12-11

This is Win98 guest menu API compatibility. It does not capture real input or
target another system. No Wine or Windows VM run supplied a reference trace.

Microsoft's [DrawMenuBar reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-drawmenubar)
defines the target as the window whose menu bar needs redrawing, requires a
redraw after a menu changes, and specifies zero on failure. It does not specify
a numeric invalid-target error or a creating-thread restriction. Those are not
added. Modern documentation's minimum-client table is not Win98 runtime proof.

`wnd_table_find(0)` intentionally locates an empty slot. The former handler's
comparison against -1 therefore admitted NULL whenever the registry had room.
It also admitted a retired row between host destruction and row removal.

The repair changes only `handle_DrawMenuBar`: reject NULL and explicit local
retirement, accept a live local row, otherwise consult existing host window
registration. Admission precedes menu-source lookup, dynamic serialization,
nonclient paint and frame invalidation. The admitted path and eight-byte
one-argument stdcall cleanup are unchanged. Live windows without menus, zero
WNDPROC rows and supported renderer-only lifetimes remain admitted. This uses
the established target-lifetime policy from SetMenu/DestroyWindow; no menu
handle validation or allocator changes are included.

`test/test-drawmenubar-invalid-window.js` loads an authored resource PE into the
canonical module without extra exports or source substitutions. It resolves
public user32 entries through GetProcAddress, executes their x86 API thunks,
registers real guest WNDPROCs, and uses CreateWindowExA, CreateMenu,
CreatePopupMenu, AppendMenuA, LoadMenuA, SetMenu, DrawMenuBar and DestroyWindow.
Two instances share guest memory and retain distinct creator identities.
Foreign-creator menu updates remain accepted. The test checks EIP return, exact
stdcall cleanup, caller guard and EBX/ESI/EDI/EBP on every call.

Independent dynamic and resource controls run before negative cases. A public
GetMenuItemCount query materializes the detached resource alias before SetMenu;
AppendMenu then changes that live tree and DrawMenuBar publishes two headings
instead of one. A separate raw-resource attachment/redraw and live/no-menu
control remain. Actual host imports and renderer invalidation run, including
scheduled composition. Failed calls preserve all window records, menu table and
blobs, menu tracking, client/nonclient damage flags, renderer menu/geometry,
notification counters, back-canvas pixels and composite pixels. Real
Create/DestroyWindow fills all 256 slots, empties the registry, reuses slots and
recycles a numeric HWND. Reentry after host retirement tests the still-published
guest row before final removal. Renderer-only setup is an explicitly separate
compatibility control, not the basis for ordinary guest validity.

The adopted `.cjs` companion is supplementary extraction coverage: actual
lookup/hint/lifetime functions, explicit memory and menu/paint/host seams. Its
original failure, ABI and repeated-publication assertions remain. Added wiring
supplies the production lifetime helpers and read-only host-registration query;
additional cases prove retirement outranks lingering host publication and that
host-only lifetimes remain accepted. It runs only after public controls pass.

The first fixture attempted to edit an attached raw resource while assuming its
detached alias was already the attached source. Moving the public materializing
query before attachment selects the supported editable-resource route and keeps
the same changed-publication assertions. Raw-resource redraw remains covered.
The first reentry observer ran before host retirement and failed its setup
assertion; a subsequent attempt found there is no renderer.destroyWindow method.
The final observer calls the real host first, then reenters before it returns to
guest teardown. These setup failures are retained, not counted as API evidence.
Each failed process exited; subsequent runs used fresh instances. No assertion
or focused test was waived.

Evidence: `scratch/runs/drawmenubar-invalid-window-20261211T3096/`.
The final fixture reports 11 PASS / 4 FAIL before and 15 PASS / 0 FAIL after
(1,124 public calls), plus 68 passing extraction assertions after repair.
Failures before repair are NULL with room/empty registry, retired reentry and
the renderer-only compatibility control. NULL with a full registry and
unknown/destroyed handles already rejected correctly. Compiler-input receipts
differ only in `09c5-menu.wat`; removing the DrawMenuBar hunk makes the relevant
source diffs identical, including sibling SetMenu WIP. This establishes a
single-handler compiled A/B despite the shared tree.
An additional canonical module compiled from Git HEAD plus only the owned
handler also passes all 15 public cases and 68 extraction assertions, excluding
sibling WIP entirely. Node 24 locked full builds pass. All ten focused tests
pass; attached-refresh initially stopped before instantiation because concurrent
source edits invalidated its compilation receipt, then passed in a fresh process
without test changes. That initial error remains disclosed in the run.

Reproduce with Node 24: `flock /tmp/wine-build.lock bash tools/build.sh`, then
`node test/test-drawmenubar-invalid-window.js build/wine-assembly.wasm` under
the emulator slot locks. The test can also compile the canonical module by
omitting the module argument. Focused attachment, mutation, layout, lifetime,
geometry, host rendering and SetMenu tests are recorded in the run.
