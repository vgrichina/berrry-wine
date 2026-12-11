# GetDlgCtrlID across the shared desktop

Win98 emulator guest USER compatibility, using generated PE imports, valid
allocated guest metadata and ordinary CreateWindowEx/SetWindowLong calls.
No real input collection, external target, Wine reference or Windows VM
parity claim is involved.

The original public handler admitted only `wnd_lookup_live` in the calling
module and read that module's CONTROL_TABLE. A live control in another guest
process therefore returned zero. The initial full-module public test recorded
809 PASS / 145 FAIL; owner GetWindowLongA/W(GWL_ID) and the independently read
owner CONTROL_TABLE DWORD agreed with the assigned values. Both actual
Worker/socket desktop clients and two modules on a shared renderer reproduced
the problem.

The handler retains its local live path and NULL/known-retired guards, then
queries host selector 11. The host resolves only a live USER row in a live
owner sharing the renderer. ProcessDesktop publishes `controlId` from the
existing `ctrl_get_id` export, behind its existing live-row/generation policy,
and selector 11 reads that value. No new export, import, search or enumeration
is added. The internal control helpers, parent/owner distinction, duplicate-ID
search behavior, class registration, Unicode conversion and lifecycle code
are unchanged. Selectors 6–9 remain intact; the concurrent EXSTYLE worker owns
selector 10 and `exStyle` separately.

`test/test-ctrlid-desktop.js` runs the full canonical module through literal
public x86 imports. It covers normal, zero, signed and full DWORD IDs;
CreateWindowExA/W and SetWindowLongA/W updates; custom, native, hidden, visible,
Unicode and zero-procedure controls; duplicate IDs within/across parents;
owned popups under the existing emulator policy; both query directions;
live WM_DESTROY/WM_NCDESTROY queries; retained retired surfaces; numeric HWND
reuse; owner-process retirement; and renderer-only/NULL/unknown handles.
Queries preserve caller and owner metadata, callbacks, stack guards and
nonvolatile registers. Owner GWL_ID reads and retained DWORDs are independent
oracles. The existing invalid-target fixture changes only its host trace
assertion to allow selector 11 for absent handles; value, mutation and inherited
LastError observations stay unchanged. These observations do not establish
Win98 LastError parity.

The existing actual NE fixture exercises USER.277's WORD HWND mapping,
low-WORD ID results, Pascal frames, nonvolatile registers and live destruction
callbacks through the unchanged call32 bridge.

Final full-module results: 954 PASS / 0 FAIL for both the stable candidate and
the locked-build artifact. Restoring only the original handler, or disabling
only selector 11 transport, restores all 145 foreign-ID failures. The corrected
ID regression passes 461 checks plus twelve actual USER.277 NE cases. All
fifteen selected focused tests pass, including the corrected three-slot desktop
run and a fresh class-info run with 3,808 PE checks and four USER.404 NE cases.
Node v24.22.1 `flock /tmp/wine-build.lock bash tools/build.sh` passes. The locked
artifact and stable candidate have identical code bodies.

Evidence: `scratch/runs/ctrlid-desktop-fix-20261211T3416/`. Source provenance,
full-module before/after and disabled controls, focused tests, the Node 24
locked build, native retirement receipts and final counts live there. The
stable comparison compiles one captured source closure twice, replacing only
GetDlgCtrlID for the disabled module; ABI matches and only body 2458 differs.
The first nonstable pair also caught a concurrent GetWindowPlacement edit and
is retained as diagnostic evidence rather than the isolated comparison.

The first focused desktop subprocess test reserved two slots although it
creates three simultaneous guests; its result is diagnostic, superseded by
the passing three-lock run. An initial class-info run hit its 150-second limit;
the fresh finite run passed. The old ID trace assertion first assumed no host
query, then compared an unsigned HWND against JavaScript's signed WASM import
argument; both test assumptions were corrected without changing API results or
production code. A queued candidate scope was stopped before guest startup;
a redundant admission later expired without starting a guest. The accepted
matrix uses normal two-slot admission. Failed scopes were closed before fresh
runs, with no stale endpoint contact. Frozen Unicode3404 cleanup actions and
files were not touched. No bench box was created.
