# Child positioning: host publication and global order

`test/test-movewindow-child-size.js` formerly failed at line 138 because it
interpreted any `host.set_window_zorder` call on a child as a global reorder.
Its override only recorded calls; it did not execute host ordering. The fixture
also creates synthetic parents without renderer frames. That fixture cannot
establish a top-level stacking contract.

The runtime has two representations to synchronize. `set_window_pos_core` in
`src/09a5d-handlers-windowpos.wat` commits the retained child rank, refreshes GDI
system clips and publishes the insertion to the host. `set_window_zorder` in
`lib/host-window.js` selects windows of the same child/top-level kind and, for
children, the same parent. The import is shared by scoped sibling publication
and top-level ordering; its name and call count do not identify global effects.
No runtime code changes are needed for this failure.

Microsoft's [SetWindowPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines child positioning, TOP/BOTTOM insertion and SWP_NOZORDER retaining the
existing order while ignoring the insertion argument. Its NOREDRAW flag covers
parent exposure as well as client/nonclient painting. The
[window features contract](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#z-order)
groups children with their parent; an owned popup remains a top-level window.
[MoveWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-movewindow)
uses parent-client coordinates for children and synchronously calls UpdateWindow
when repaint is requested. The emulator's existing MoveWindow flags preserve
order and activation unless the guest CHANGING callback changes permitted
WINDOWPOS flags. These references are documented contracts, not a measured
Windows 98 VM trace. No new native-order claim is made for a retired insertion
sibling or other undocumented fallback.

## Maintained controls

The partial geometry phase retains its geometry, notification, NOREDRAW,
parent/sibling exposure, nonclient damage, hidden-ancestor and synchronous-paint
assertions. It retains call-count checks where NOZORDER must suppress publication
and its top-level host-call plumbing control. The obsolete child/global inference
is replaced by a mandatory second phase, `test-child-window-public-zorder.js`,
which also remains independently runnable. That phase loads a generated PE and
uses public USER/GDI imports through the production x86 interpreter and real
host/renderer imports, without test WAT exports or geometry/order overrides.

- Literal TOP, BOTTOM and explicit sibling orders are checked through GetTopWindow,
  GetWindow FIRST/LAST/NEXT/PREV/CHILD, forward/reverse walks and renderer order.
  Hidden children, another parent's children, and a nested child are controls.
- An owned popup, its owner and an unrelated top-level window establish a literal
  global order through public calls. Every subsequent child positioning call
  checks the complete public global relation rows and unchanged absolute renderer
  top-level ranks. Ownership is checked independently of geometry parenting.
- NOZORDER ignores TOP, BOTTOM, same/foreign sibling and invalid insertion values;
  both child and global orders remain unchanged. Top-level NOZORDER also leaves
  the child order unchanged. MoveWindow FALSE/TRUE changes child geometry to
  literal screen RECTs and restores it while preserving both orders.
- Overlapping native black/white STATIC children with WS_CLIPSIBLINGS verify
  opaque compositor pixels. DCs acquired before pure reorders verify refreshed
  PtVisible overlap and perimeter clips. NOZORDER and same-geometry MoveWindow
  retain those clips and the expected pixels. Focus, capture, style, procedure,
  visibility, enabled state, renderer identity, ABI, guards and public teardown
  remain checked.

The public-call guard distinguishes consumed MoveWindow arguments from memory
owned by its caller. MoveWindow pops its arguments before synchronous callbacks;
those callbacks may reuse that consumed space. Exact ESP, nonvolatile registers,
lower perimeter and the entire suffix above returned ESP remain guarded. Other
public calls retain the original complete-frame comparison.

Existing focused tests cover mutable CHANGING/CHANGED, nested sibling geometry,
callback insertion-sibling destruction, retained paints, native/subclass paint
ordering and Win16 positioning. The callback-destruction test checks the
emulator's existing fallback coherence rather than inventing a native Windows
contract for a destroyed insertion target.

## Reproduction and limits

Use Node 24, and the shared emulator slot locks. The combined fixture can hold
two 512 MiB harnesses over its two phases and must reserve two slots:

```sh
flock /tmp/wine-emu-slot-2.lock flock /tmp/wine-emu-slot-3.lock node test/test-movewindow-child-size.js
flock /tmp/wine-emu-slot-3.lock node test/test-child-window-public-zorder.js
flock /tmp/wine-build.lock bash tools/build.sh
```

Evidence: `scratch/runs/movewindow-child-zorder-contract-fix-20261211T3284/`.
The original retained module reproduces the exact line 138 failure. The first
compile-only attempt refused concurrent source changes and was closed. An early
public probe exposed the overly strict consumed-argument guard described above.
A separate exploratory check found that moving a child from x=20 to x=30 with
MoveWindow(FALSE) left a previously acquired lower sibling DC's newly exposed
left strip clipped. That geometry-refresh issue is recorded in
`independent-probe-frame-corrected/output.log` and on the board, outside this
fixture correction. Final retained-DC controls concern pure order changes and
same-geometry MoveWindow; moving/resizing geometry is checked independently
through public RECTs. This is not a claim that arbitrary retained DC geometry
refresh is fixed. No browser, original-game, Win98 VM or performance claim is made.

The corrected combined fixture, its retained-module repeat, nine focused tests
and the Node 24 locked build pass. Two deliberate host mutations fail: omitting
child renderer publication breaks coherence, and raising a top-level during a
child publication trips the global-order controls. The unchanged supplementary
`test-setwindowpos-child-z-order.cjs` fails before instantiation because its
extracted GetTopWindow closure omits `wnd_find_first_child`; the full-module
public child and sibling tests pass. Its failure is retained, with no change to
that separate fixture.
