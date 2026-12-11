# GetWindowLongA/W GWL_EXSTYLE on a shared desktop

Win98 guest USER compatibility, using normal public calls and valid allocated
guest metadata. No Windows VM reference, Wine, real input collection or external
target is involved. Evidence: `scratch/runs/window-exstyle-desktop-fix-20261211T3408/`.

At `08ae9ec88`, `handle_GetWindowLongA` answers index -20 only through
`ctrl_get_ex_style`, whose table belongs to the calling guest. A live window in
another desktop client consequently returns zero despite its owner's explicit
CreateWindowEx bits. The W entry delegates to the same handler.

The initial public proof used two independent ProcessDesktop clients connected
through the real Worker/socket broker, with separate full canonical modules,
guest memories and HWND ranges. Literal USER32 PE imports query each owner and
observer independently. Owner queries return 0x208, then 0x40081 after an owner
SetWindowLongW, then explicit zero after SetWindowLongA; foreign nonzero queries
fail. It reported 72 foreign failures, including live WM_DESTROY/WM_NCDESTROY
and reused HWNDs. The expanded final fixture also checks owned popups, a parent
with different bits and misleading renderer metadata.

The production change is restricted to that handler's EXSTYLE branch and its
read-only transport. A non-NULL HWND without a local USER slot consults selector
10. Local slots keep their existing getter, and the existing retired-row guard
runs first. An export named `wnd_get_exstyle` aliases the unchanged existing
`ctrl_get_ex_style`; this head previously had no export of that name. The getter's
source body is unchanged; exposing it intentionally adds a compiled function and
export, so an original-versus-candidate positional body comparison is invalid.
The paired disabled module retains that alias and identical function ordering.
Host selector 10 requires a live owner USER row on the same
renderer. ProcessDesktop publishes that row's unsigned `exStyle` and returns it
through selector 10. Renderer fields, visibility, procedure address, class width
and parent styles are not authorities for EXSTYLE.

Selectors 6–9, all other GWL indices, SetWindowLong access, helpers, callbacks,
registration, conversion, publication ordering and lifecycle are unchanged.
NULL, unknown, desktop-only, renderer-only and known-retired queries retain
their existing result policy. These tests make no numeric Win98 LastError claim.

`test/test-window-exstyle-desktop.js` covers A/W registered classes and class
atoms, A/W creation, builtin controls, hidden and visible windows, owned popups,
children, zero procedures, owner updates and explicit zero, reverse-client
queries, live destruction callbacks, retained retired rows, numeric HWND reuse
with a new generation and different bits, process retirement, and shared-renderer
USER windows without a surface. Query checks preserve USER/control/class/owner,
paint, timer and queue state, renderer state, registers, stack guards and guest
continuations. Real NE loading and relocated USER.452/135/136/53 calls cover
CreateWindowEx, full LONG reads/updates, Pascal cleanup and live far destruction
callbacks without added fixture exports.

Validation records include the original full module, a paired handler-disabled
module and an independent `EXSTYLE_DESKTOP_NEGATIVE=1` transport negative.
The paired modules use one in-memory source closure so concurrent edits cannot
change unrelated inputs between compiles. Only the EXSTYLE handler body may
differ; the unchanged getter alias is present in both. The normal locked Node 24
build and focused WindowLong, placement, desktop, activation, lifetime, class,
Unicode and actual NE regressions are recorded with their exit statuses.

Final full-module results: original **256 PASS / 80 FAIL**; candidate,
Git-isolated own changes and locked build each **336 PASS / 0 FAIL** (326 Win32
checks plus ten actual NE operations). Handler-disabled and transport-disabled
negatives each restore exactly **80 foreign failures**. No owner, explicit-zero,
retirement or NE assertion fails in those negatives. Thirteen selected focused
regression suites pass. The broad class-info PE suite exceeded its 120-second
child deadline and was closed; that timeout is retained rather than counted as
a pass. Focused class mapping and actual USER.404 NE are checked separately.

Resource correction: the early proofs reserved only one emulator slot despite
two 512 MiB guests. Final public proofs reserve two slots; the resumed focused
subprocess suite reserves three. The first focused supervisor was stopped and
its receipt retained; five tests had completed successfully. A wrong relative
path and a Git subprocess buffer limit in compiler-only scripts failed before
any guest existed and were corrected. The original-isolated comparison initially
assumed unchanged function count despite the new export; the corrected comparison
uses the original handler with the same getter alias. An initial independently compiled pair encountered
a concurrent CtrlID edit; it is retained as a drift diagnostic, superseded by
the single-closure pair. No automatic review rejection occurred in this task.
All frozen coordinator/Unicode cleanup actions remain untouched.
