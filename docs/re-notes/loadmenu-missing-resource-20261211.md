# LoadMenu missing resources (2026-12-11)

LoadMenuA/W now return NULL when the normal typed RT_MENU lookup misses.
Previously `menu_load_handle` resolved the resource only to decide whether to
remember its provenance, then returned a tagged ordinal or the supplied name
pointer regardless. A missing named resource therefore returned nonzero even
though IsMenu returned FALSE; absent ordinals also fabricated tagged handles.

Microsoft's [LoadMenuA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-loadmenua)
and [LoadMenuW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-loadmenuw)
contracts specify NULL on failure, a module containing the resource, and a
name or MAKEINTRESOURCE ordinal. They refer callers to GetLastError but do not
specify a numeric missing-resource error. The original Microsoft Windows 3.0
SDK [LoadMenu reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#loadmenu)
also specifies NULL on failure, covering the legacy bridge contract. These current pages list Windows 2000
as their minimum client; this task has no real Windows 98 VM comparison and
makes no claim about an exact Win98 LastError value. No error number or new
LastError preservation promise is introduced.

The change is one early failure return after the existing lookup and balanced
resource-context pop, before key publication. Last-successful module/name/encoding metadata is now
updated only after successful lookup, preserving a pending Wide DLL menu after
a failed ANSI load. Successful lazy menu identities,
shared provenance, existing module selection, detached aliases and menu
materialization retain their current implementation. No allocator, arena,
EnumThreadWindows, EnableWindow or generic menu changes are included.

`test/test-loadmenu-missing-resource.js` compiles the full canonical module by
default, loads an authored resource-bearing PE and a resource-only DLL through
the actual loaders, resolves API thunks through GetProcAddress, then executes
x86 stdcall frames. Every call verifies ESP cleanup, the caller guard,
nonvolatile registers, guest thread identity and callback depth. Two Wasm
instances share the guest memory; this is sequential guest-thread coverage,
not a concurrent teardown test.

The 33 public cases cover absent ordinals and ANSI/UTF-16 names with NULL,
EXE, DLL and unknown module selection; successful ordinal/named A/W loads
from EXE and DLL; attach, DrawMenuBar, detach and reattach; failed lookups
publishing no shared provenance; EXE/DLL isolation and context restoration;
shared named provenance and pending Wide DLL context after a later failure; and a materialized, edited,
detached resource submenu. Read-only existing menu exports inspect the parsed
attached command labels, and public APIs establish identities and lifecycle.
The companion SetMenu3088 test now requires NULL from the missing LoadMenu
call, and still rejects the original unproven name key through all eight
visibility/attachment controls. Its 38 public and 74 extracted checks remain.

Only after the new public suite passes, `test/test-loadmenu-win16.cjs` runs four
supplementary extracted production cases: ordinal/name, present/absent. It
compiles the existing Win16 LoadMenu adapter, resource argument decoder,
32-bit bridge, actual handle map and the changed helper. Explicit seams cover
NE lookup, address/selector mapping, scratch-stack backing and provenance
storage. It verifies NULL creates no handle-map entry, successful identities
still map, Pascal/far-return cleanup, register preservation and bridge reset.
It is not a full NE guest boot or a Windows reference run.

Evidence: `scratch/runs/loadmenu-missing-resource-20261211T3104/`. Paired canonical
compiles from recorded Git inputs isolate only the menu helper change; both
run the same final public test. Initial fixture attempts used an unsupported
pre-attachment named-menu query, then materialized aliases unnecessarily;
those failed scopes ended and fresh corrected runs use attached parsed labels.
An initial Win16 fixture name address was below the integer-resource threshold;
the corrected fixture uses an ordinary guest name address above 64 KiB. All
initial failures are retained, without being counted as regression evidence.
The paired final before/after counts, focused regressions, Node 24 locked build
and bounded own-commit CI observation are recorded in the run result.

This is emulated Windows guest resource/menu compatibility only. No Wine,
real-system exploitation, host input capture, game run, performance measurement,
external box, child worker or frozen review-rejected action was used.

Final controlled original: 12 public PASS / 21 FAIL; final candidate: 33 public
PASS / 0 FAIL (224 calls), plus four extracted Win16 bridge cases. The early
return alone was insufficient: the pending Wide DLL control independently failed
until success-only context publication was added. Existing SetMenu38+74 and
DrawMenuBar15+68 controls pass unchanged apart from the necessary SetMenu
missing-load expectation described above.

Three additional resource probes have unchanged baseline failures: untracked
`test-resource-name-caller-pages.cjs` fails its original-source text anchor;
untracked `test-resource-decimal-id-caller-pages.cjs` reports 602 PASS / 254 FAIL
with no traps; tracked `test-enum-resource-names-a.js` fails its DLL directory
assertion (6 versus 0). Each reproduces against the recorded unmodified Git
baseline. No resource implementation or unrelated tests were edited to hide
these failures. The generated real-resource LoadMenu EXE/DLL controls and the
tracked thread-resource synchronization and Win16 resource suites pass.

A later precommit build stopped on the concurrently authored IsWindowVisible3112
test's region-address ratchet. Its owner was notified on the board; this task
did not edit that leased test. A focused nested-resource attempt stopped before
instantiation because compiler inputs changed concurrently; the earlier passing
run is retained and a fresh unchanged run is required. Final build and test
receipts in the run result identify the successful closing checks.
