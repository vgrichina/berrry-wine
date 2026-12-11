# IsChild retired endpoints (2026-12-11)

This is guest USER hierarchy compatibility for the Windows 98 WebAssembly
emulator. It involves no real input, security research or Wine reference run.

Microsoft's [IsChild contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-ischild)
defines a BOOL child/descendant relation between two windows. The historical
[Windows 3.0 SDK IsChild entry](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#ischild)
also describes traversal through parent windows, ending at the original popup.
Ownership does not supply a child link. These documents support the relation
oracle; they do not establish numeric Windows 98 LastError values or every
emulator-specific teardown observation. No Windows VM measurement is claimed.

Public CreateWindowExA/DestroyWindow calls reproduce the bug: at the renderer
publication deletion and `set_window_class(hwnd, -2)` boundaries, retirement is
already recorded while the guest row still retains its WS_CHILD/parent data.
The former public handler forwarded directly to `wnd_is_child`, returning TRUE
for a retired child. Creating a real late child of that retiring window also
proves TRUE for a retired parent endpoint. The fixture never writes a row or
calls the private retirement export to arrange either failure.

Only `handle_IsChild` changes: if either endpoint is known retired, return FALSE;
otherwise invoke the original bounded ancestry helper. The stdcall epilogue is
unchanged. This does not require either endpoint to have a live guest row, does
not expand desktop/host-only policy, and does not change intermediate ancestors,
shared hierarchy walks, owner helpers or retirement timing. In particular, live
WM_DESTROY and WM_NCDESTROY queries remain TRUE. A live descendant under a retired
intermediate row still follows the existing chain when both endpoints are live.
Same-HWND replacements use their new lifetime and relation normally.

`test/test-ischild-retired-target.js` uses the full production module, a loaded
PE, actual public x86 thunks, registered custom and builtin classes, real guest
WNDPROCs, nested DestroyWindow/CreateWindowExA, and continuation/ESP/nonvolatile
guards. It checks direct/indirect children, equal windows, siblings, reverse and
unrelated relations, popup ownership, hidden windows, zero WNDPROC, NULL/unknown
parameters, desktop and host-only policy, both retirement boundaries, slot and
numeric HWND reuse, inherited LastError, host calls and metadata immutability.

The same test loads a generated NE executable and calls relocated far USER.48.
Its 19 ordinary cases check mapped handles, Pascal cleanup, register/output
guards, direct/indirect/live-destruction relations and destroyed handles. Separate
`--win16-strict-parent` and `--win16-strict-child` modes prove the existing strict
unallocated-handle diagnostic. The Win16 adapter remains unchanged and still
calls the shared helper directly: this repair makes no claim to fix its retained
retirement-boundary behavior or broaden its narrow-handle conversion policy.

Evidence: `scratch/runs/ischild-retired-target-fix-20261211T3356/`. Before editing
the handler, the corrected public fixture reports 234 PASS / 8 FAIL. The final
expanded fixture reports 245 PASS / 0 FAIL; disabling only this guard in the
same full-module source closure reports 237 PASS / 8 FAIL, and forcing FALSE
reports 217 PASS / 28 FAIL. Both control modules differ in exactly one function
body with the same ABI. The first run's additional failure was an erroneous
unknown-handle oracle naming the live root HWND; its log and original fixture
patch are retained. The first NE run trapped at an unallocated narrow handle;
that strict diagnostic is now tested separately. The initial activation check
refused concurrent changed compiler inputs before instantiation; its log is
also retained.

Run with Node 24, optionally passing a production `.wasm` path. Without a path
the test uses the canonical source compiler. `--public-only` and `--win16` select
the individual ordinary suites. Evidence contains focused hierarchy, owner,
ancestor, child-order, lifetime, activation and Win16 checks, locked full-build
logs, source/module hashes and cleanup receipts. Final counts and publication
status live in that run's `result.json`.
