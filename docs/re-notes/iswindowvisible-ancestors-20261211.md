# IsWindowVisible parent-chain query

A visible child of a hidden parent or grandparent previously returned TRUE:
`handle_IsWindowVisible` read only the target's WS_VISIBLE bit. The handler now
uses the existing `wnd_is_effectively_visible` walk for live registry windows.
It rejects NULL and explicitly retired rows before the existing renderer-only
fallback. The helper, its paint/hit-test consumers, owner links, ShowWindow and
window teardown are unchanged.

Microsoft's [IsWindowVisible contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowvisible)
requires WS_VISIBLE on the target and each parent. This is style visibility;
it does not establish unobscured pixels, on-screen geometry or a restored rather
than minimized state. [CreateWindowExA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-createwindowexa)
accepts either a parent or an owner in hWndParent.
[GetParent](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getparent)
can return a popup's owner, so its public answer must not be used as the
visibility walk. The existing internal walk follows the separate parent field;
public CreateWindowEx already stores top-level ownership separately. These are
documented contracts used for Win98 emulator compatibility, not measurements
from a real Windows VM. No numeric Win98 LastError is inferred.

`test/test-iswindowvisible-public.js` loads a generated PE into the whole
canonical module, resolves public imports, and executes guest x86 PUSH/CALL/RET
through actual RegisterClass/CreateWindowEx/ShowWindow and guest WNDPROCs. Its
44 cases (639 guest calls) cover all eight three-level style combinations,
independent target/ancestor transitions, hidden top-levels, owned popup and
overlapped windows, a child of an owned popup, native children, real zero-proc
rows, minimization, NULL with empty/partial/full registries, unknown/destroyed
handles, slot and numeric HWND reuse, actual host retirement reentry, registry
precedence over the renderer mirror, and the supported renderer-only path.
Every query checks BOOL, stdcall ESP, nonvolatiles, caller-frame integrity,
absence of host effects except the expected read-only fallback, unchanged
registry/lifetime/damage/queue/timer state, callback count, focus/capture,
main/quit and current last-error state. Pending paint is explicitly retained.
Renderer-only cases exercise the existing mirror contract, without extending
that fallback into a new cross-registry ancestry policy.

`test/test-iswindowvisible-win16.js` loads a generated NE with real far
USER.41/42/49 calls. The existing USER.49 bridge delegates to the same handler.
Thirteen cases cover ancestor transitions, an owned popup and destroyed handles,
with AX BOOL, far Pascal stack cleanup and nonvolatile registers. Both fixtures
destroy their windows and verify empty registries/renderer publications.

Evidence: `scratch/runs/iswindowvisible-ancestors-20261211T3112/`.
The original full module was compiled and reproduced before the production edit.
The final controlled pair uses canonical compiler options and identical inputs
except this exact handler: original **33 PASS / 11 FAIL** becomes **44 PASS**;
Win16 **10 PASS / 3 FAIL** becomes **13 PASS**. Input SHA inventories and module
hashes are retained. The final baseline module is byte-identical to the initial
pre-edit module. Initial fixture errors (retirement-hook ordering, a nested API
before saving outer context, and cleanup after an expected assertion) are kept
in separate logs; the corrected pair has no guest exceptions. A WS_MINIMIZE
literal collided with the region-address gate, so the final test uses actual
ShowWindow(SW_MINIMIZE) instead.

Nine focused suites passed: deferred visibility, parent/owner lookup, HWND
validity, invalid destruction, timer retirement, parent/child paint ordering,
Win16 window positioning, EnumThreadWindows creator filtering, and owned-popup
clipping. The extra **untracked** `test-owned-popup-visibility-restore.cjs`
probe reports 4 PASS / 13 FAIL on an identical extracted module before and after;
it does not include this handler. Its assertions were preserved, not repaired
or counted as passing. The untracked `test-iswindowvisible-ancestors.cjs` was
inspected and left untouched. Its useful eight-style-bit oracles are exercised
independently through real public calls; its full-table NULL/host behavior and
cycle/retirement seams are not promoted into Windows contracts. Node 24 locked
full builds pass. No game route, Wine reference, snapshot or performance run was
used.
