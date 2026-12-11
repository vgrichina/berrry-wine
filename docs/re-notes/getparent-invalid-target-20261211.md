# GetParent retired-target admission (2026-12-11)

Wine Assembly implements guest USER hierarchy for original Windows games.
This change is limited to `handle_GetParent` in `src/09a-handlers3-sync.wat`.

The [Microsoft GetParent contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getparent)
returns a child's actual parent, a WS_POPUP window's owner, and NULL on failure.
It differs from GetAncestor(GA_PARENT), which does not substitute the owner.
The [Windows 3.0 SDK GetParent entry](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getparent)
documents a HWND result and NULL when there is no parent. These sources do not
establish a numeric Windows 98 LastError for a retired target. No Windows VM
reference run was performed; unchanged error state and edge-case policies below
are tested emulator behavior, not additional historical parity claims.

Public CreateWindowExA/DestroyWindow reproduced stale GetParent answers for a
child and an owned popup. At both renderer unpublication and the subsequent
`set_window_class(-2)` boundary, the row is marked retired but still retains its
parent/owner fields. The former handler forwarded directly to
`wnd_get_parent_api`, returning those stale HWNDs. The fix admits the target
through `wnd_lookup_live` before querying hierarchy. It changes no shared
parent/owner helper, retirement mechanism, callback timing or LastError value.

`test/test-getparent-invalid-target.js` uses the full production module, a loaded
PE, actual public imports, x86 WNDPROCs and guest continuations. It observes
real retirement without writing lifecycle or hierarchy fields. Before the fix,
198 assertions pass and four stale-HWND assertions fail. With the local guard,
all 202 assertions pass across 725 public calls. Disabling only that guard in
the full module restores the same four failures.

Controls cover NULL in empty, partial, full and emptied tables; unknown,
retired and reused handles; desktop and renderer-only policy; hidden, custom,
builtin and zero-procedure windows; child precedence over popup style; owned
overlapped windows; popup owner chains; live WM_DESTROY/WM_NCDESTROY queries;
parent/owner destruction reentry; same numeric HWND replacement inside a guest
callback; exact ESP, nonvolatiles, continuation count, stack/code canaries and
absence of host calls or hierarchy mutation during standalone queries.
Owner destruction currently leaves the tested popup live with its numeric
owner retained; this target-validity repair preserves that existing behavior.
Three initial fixture expectations incorrectly assumed that policy would
change; corrected baseline and original logs are retained separately.

The same test's `--win16` mode loads a generated NE through the real loader and
relocated far USER.46 imports. Fourteen cases cover mapped child/owner results,
owned overlapped NULL, unknown/unallocated/FFFF handles, destroyed mappings,
new narrow lifetimes, empty/partial/emptied NULL, real far destruction
callbacks, Pascal cleanup and nonvolatile registers. Both original and fixed
modules pass; the bridge's conversion/narrowing policy is unchanged. The
default test runs both PE and NE checks.

Fifteen focused suites pass: parent/owner, GetAncestor and its invalid-target
regression, SetParent and popup top-level behavior, full-module creator-thread
enumeration, public/sibling z-order, owned-form activation, invalid/foreign-thread
destruction, Win16 GetParent normal/tiny fixtures, Win16 z-order and actual NE
owned-popup lifetime. An additional `test-enumwindows-callback-result.cjs`
extraction fixture reports 2 PASS / 128 FAIL: it expects RET immediately after
the callback arguments, while production enumeration spills nine state words
there. The fixture never reads `09a-handlers3-sync.wat`; all its production
inputs match the pre-fix module's compiler-input hashes. This unrelated fixture
was not changed or counted as a passing suite. The full-module enumeration
test covers real x86 callbacks, creator filters, early termination and reentry.

Evidence: `scratch/runs/getparent-invalid-target-fix-20261211T3312/`. This contains
original/candidate/disabled modules and compiler-input hashes, before/after and
negative-control logs, exact source and binary differences, focused regression
results, locked Node 24 build receipts and cleanup/publication records.
