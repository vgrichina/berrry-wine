# GetAncestor target lifetime admission

This is guest USER compatibility in the Windows 98 WebAssembly emulator, with
no real input capture, security research, Wine reference, or Windows VM trace.

Microsoft's [GetAncestor contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getancestor)
specifies NULL on failure and for the desktop. GA_PARENT returns the parent,
excluding popup ownership; GA_ROOT walks parents; GA_ROOTOWNER walks parent
and owner relationships. The current reference lists Windows 2000 as its
minimum supported client. It supports the API semantics here, not measured
Win98 error-number parity. This change introduces no numeric LastError value.

The former admission check used `wnd_table_find`. A real public DestroyWindow
marks its row retired before the row and renderer publication are cleared.
During that interval, GetAncestor returned the retired top-level HWND itself
for GA_ROOT/GA_ROOTOWNER, or a retained child's parent/root. The public fixture
observes both the renderer deletion boundary and the subsequent
set_window_class(-2) boundary; it never manufactures a retired row.

Only `handle_GetAncestor` now uses `wnd_lookup_live` for initial admission.
Its parent/owner walks, bounds, stdcall epilogue and error behavior are
unchanged. Live rows with zero WNDPROC remain valid. Renderer-only handles
retain this handler's existing NULL policy. NULL can match an empty slot in
the raw lookup, but empty/partial/full/emptied public table controls already
returned NULL before this change; no separate public NULL failure is claimed.

`test/test-getancestor-invalid-target.js` loads an authored PE into the whole
production module and resolves public x86 imports. Original and admission-
disabled modules each produce 14 HWND failures / 679 passing assertions;
the fixed module passes all 693 assertions over 1,062 public calls.
Controls include nested children and owned popups, GetParent versus GA_PARENT,
GetWindow(GW_OWNER), desktop/host-only/unknown/NULL handles, hidden/builtin/
custom/zero-procedure windows, real WM_DESTROY/WM_NCDESTROY queries, public
slot reuse and numeric HWND reuse, plus destruction and same-HWND replacement
inside an actual SendMessage WNDPROC. Query checks preserve host state,
registry/owner/lifetime/paint/timer/post regions, focus/capture, heap state,
LastError, guest stack, nonvolatile registers and continuation count.

No Win16 GetAncestor bridge exists in `09e-win16-api.wat`; none is added or
claimed. Nearby tests execute the real NE USER.41/53 creation/destruction and
USER.47 queries with far Pascal callbacks and stack/register checks. Existing
Win16 GetParent and z-order bridge tests add supplementary coverage.

Evidence: `scratch/runs/getancestor-invalid-target-fix-20261211T3304/`.
The disabled module becomes byte-identical to the original after appending the
same layout stamp. The original-to-fixed code-body difference is exactly
`handle_GetAncestor` (function 2733 in those builds). Source, compiler inputs,
modules, public logs, focused checks and native supervisor receipts are pinned
there. The final shared build additionally contains the separately owned
GetWindowThreadProcessId change; its second changed function is identified
independently. All 157 compiler inputs match the final tested sources. Three
Node 24 locked builds and thirteen focused checks pass. The final public and
actual NE checks use the retained final shared module.

The initial premature module launch failed before instantiation; one
focused harness compilation detected concurrent foreign source modification.
Both scopes closed, and fresh ordinary checks are recorded separately.
