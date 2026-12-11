# Win16 SetMenu result and stale extraction dependencies

The reported `test-win16-setmenu-result.cjs` failure reproduces before
instantiation: its extracted `handle_SetMenu` calls `wnd_lookup_retired`, which
the fixture omitted. Additional stale dependencies were live-window lookup,
host validity lookup, menu validity/provenance and the retirement region.
There is no GetMenu dependency in this closure. Published GetMenu changes
5e030fd61/9dd49aeb5 are unrelated and remain intact.

Independent public execution also proved a production bug. The actual
`win16_user` dispatch sends USER.158 to `win16_SetMenu`; after calling the
shared handler, that adapter unconditionally replaced its BOOL with 1.
USER.157 independently uses `win16_hwnd_query(5)`, `handle_GetMenu` and the
normal HMENU map. This was checked in implemented branches, not inferred from
export names.

Microsoft's [Windows 3.0 SDK SetMenu entry](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setmenu)
specifies nonzero for a changed menu, zero otherwise, NULL removal and retention
of the replaced menu. The [current SetMenu contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setmenu)
also distinguishes success from failure. The [GetMenu contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenu)
supplies assigned-menu retrieval and NULL without a menu. The SDK calling
convention and [Microsoft C 6.0 sections 12.8.6–12.8.7](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
describe Pascal cleanup and AX short returns. These are contract references,
not an independent Windows VM measurement; no new numeric error is inferred.

`test-win16-setmenu-result.js` loads an authored resource-bearing NE into the
complete canonical module, with no added WAT exports or replaced handlers.
Actual relocated USER calls create/register windows and dynamic menus, append
commands, attach/detach/reattach, query identities, destroy objects and exercise
released HMENU mapping reuse and later window lifetimes. Numeric and named
class menus retain their identities and literal command IDs through removal
and reattachment. Custom, builtin and zero WNDPROC paths run; actual far
WM_DESTROY/WM_NCDESTROY callbacks query and reattach their live menu. Every
measured call checks Pascal cleanup, nonvolatile WORD registers and output
guards. Separate HWND/HMENU probes retain fail-fast conversion at unallocated
0x7fff and 0x8000 indices. No sentinel or strict-map policy is expanded.

Before extraction changes, public controls and a whole-module corrected proof
passed, while an always-false return mutation failed successes. With the final
unchanged oracles, original runtime: **95 PASS / 5 FAIL**; corrected runtime:
**100 PASS / 0 FAIL**, plus four strict-conversion probes; always-false control:
**82 PASS / 18 FAIL**. All original failures are false successes for rejected
NULL, unknown, FFFF and destroyed HWNDs or an unknown HMENU. GetMenu proves the
valid attachment survives rejection. These are sequential tests; far callback
reentry during host retirement is not claimed.

Only `win16_SetMenu` changes in production: normalize the shared handler's
full BOOL to 0/1 instead of forcing success. Full-module comparison changes one
body (13726); ABI and other bodies match, and the proof module's code matches
the build. Mapping, resource identity, LastError, lifecycle timing, shared menu
helpers and the published GetMenu guard are untouched.

The supplementary extraction now includes the real missing functions and
retirement region plus an explicit host-validity seam. It retains all eighteen
cases, including full-EAX BOOL values with only high bits set and argument WORD
capture before the bridge. Its old plain-menu-77 success expectation changes
to rejection, independently proved by the public NE control; tagged missing
resources retain their current fallback. No meaningful assertion is deleted.
All eighteen pass; restoring only the original adapter gives four failures.

Twelve neighboring tracked suites pass: SetMenu HWND/HMENU admission, GetMenu
public and actual NE controls, dynamic menu bars/refresh, nested resources,
missing resources, DestroyWindow target/thread admission, Win16 destroy/modal
notifications and timer retirement. Node 24 locked full build passes.

Evidence: `scratch/runs/win16-setmenu-fixture-fix-20261211T3348/`, with original
fixture patch, input hashes, literal guest, modules, mutation controls, logs,
supervision receipts and recovery metadata. No game, browser, capture, Wine,
performance, child worker or external box was used. Box ID/state/expiry/stop
receipt are null. No automatic-review rejection or frozen action was involved.
