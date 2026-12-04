# SetWindowPos insertion sibling destroyed in CHANGING

This is Windows 98 emulated USER window/message compatibility for games.
Run: `20261204-refill-1406-windowpos-sibling-destroy-callback`.

The original retained probe lives in
`scratch/runs/20261204-refill-1346-windowpos-reentrant-sibling-destroy/unready-probe.patch`
(the requested shorter directory spelling does not exist). It previously
stopped before the destruction callback on a traversal prerequisite failure.
The existing uncommitted `handle_GetWindow` repair from run
`20261204-refill-1358-window-sibling-zorder-consistency` is preserved, not redone.
No equivalent public destruction-callback test was found; sibling resize and
min/max target destruction tests exercise different transitions.

## Contract and probe audit

[WM_WINDOWPOSCHANGING](https://learn.microsoft.com/windows/win32/winmsg/wm-windowposchanging)
receives a WINDOWPOS pointer before commit; a consuming procedure returns zero.
[SetWindowPos](https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines the insertion handle, parent-client coordinates and SWP flags.
[DestroyWindow](https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-destroywindow)
retires the window and its resources. These modern Microsoft documents do not
specify the final order when an insertion sibling is destroyed inside CHANGING.
No Windows VM or Wine reference run was made. The oracle here is emulator
public/compositor consistency, with literal geometry and lifetime checks.

The retained callback compares `[esp+8]` against 0x46; `je +5` skips the
five-byte quiet `xor eax,eax; ret 16` path. `push ebp; mov ebp,esp` anchors
hwnd/message/wParam/lParam at +8/+12/+16/+20. Nested DestroyWindow receives
one pushed HWND and uses stdcall cleanup. EBP is restored before `ret 16`.
The probe checks outer and nested ESP/EBX/EBP/ESI/EDI, four nested upper
guard words, the complete callback frame, all seven proposal DWORDs before
and after nesting, and untouched record tail. It checks every allocated
output's 32-byte prefix/suffix, authored code bytes, public HWND/resource
cleanup, focus and capture. It consumes CHANGED without DefWindowProc, so
no derived WM_MOVE/WM_SIZE order is assumed.

## Reproduction and narrow repair

The unchanged original probe on module
`c4cbfa15da29dfeea5332d15646d0ecb71c4f3b1a4f0566450db14a36a415559`
passes explicit initial public/rendered order `[65540,65539,65538]`, then
destroys insertion sibling 65538 inside target 65539's CHANGING callback.
After 113 public calls the final public order is `[65539,65540]`, whereas
the compositor retains `[65540,65539]`. All preceding rectangle, callback,
ABI, guard and cleanup assertions pass; the final consistency assertion fails.
The supervisor records exit 1 and `leaked:false`.

`wnd_z_set_after` already raises the child when the insertion HWND is missing
(its parent lookup is zero, unlike the surviving child's parent). The host
z-order import ignores the retired insertion HWND. Thus the public rank
changes without the corresponding renderer order change.

The only owned production edit is the host insertion argument in the ordinary
Win32 child branch of `set_window_pos_core`, immediately after
`wnd_z_set_after`. A positive non-special insertion handle that no longer has
a live WND slot is published as HWND_TOP, matching WAT's existing decision.
It does not rewrite the guest WINDOWPOS or change target validation,
notification dispatch, native live sibling handling, top-level handling,
NOZORDER, or the Win16 single-commit guards. This is a consistency repair,
not evidence that Windows 98 chooses this fallback order.

## Verification

Both `flock /tmp/wine-build.lock bash tools/build.sh` invocations pass.
The tested fixed module and compiler-facts artifact hash agree:
`a704709e36d1b782940d7dec3e84f4892f2870d771bd220e1dfc70fa54d50329`.
The focused sequence runs serially under one weighted emulator lock:

- Unchanged retained original probe: PASS, 113 public calls, destruction
  reached, both surviving orders `[65539,65540]`.
- `test/test-windowpos-sibling-destroy-callback-1406.js`: PASS, 128 calls;
  same original probe plus literal FIRST/LAST/NEXT/PREV/parent rows.
- `test/test-windowpos-reentrant-sibling-1337.js`: PASS, 112 calls.
- `test/test-window-sibling-zorder-consistency-1358.js`: PASS, 223 calls,
  six explicit traversal checkpoints.
- `test/test-child-position-final-z-commit.cjs`: 26 passed, zero failed,
  including live native insertion and the existing Win16 commit guards.

The final rows `[hwnd,FIRST,LAST,NEXT,PREV,parent]` are
`[65539,65539,65540,65540,0,65537]`,
`[65540,65539,65540,0,65539,65537]`, and
`[65538,0,0,0,0,0]`. The parent screen/client rectangles are
`[100,80,420,320] / [0,0,320,240]`; target rectangles are
`[131,117,171,147] / [0,0,40,30]`; spectator rectangles are
`[105,180,124,197] / [0,0,19,17]`. During the callback the target remains at
`[110,92,150,122]` until the outer move commits. Both surviving procedures,
styles, parentage, visibility, enabled state and userdata remain intact.
The destroyed sibling has no renderer record. Public cleanup leaves no HWNDs,
renderer windows, main HWND, focus or capture; all authored allocations are freed.
Both runtime receipts record `leaked:false`.

## Retention and limits

The mixed production file and dependent test remain uncommitted per the task
instruction. Only this note is committed. `implementation.patch` is the minimal
own production change (verify with `git apply --reverse --check --unidiff-zero`);
`new-test.patch` retains the owned new test. An in-memory reversal restored the
exact pre-edit production-file hash, proving foreign bytes were preserved.
The initial reverse check omitted `--unidiff-zero` and failed; the corrected
check passes. Runtime logs, receipts, compiler input hashes and relevant binary
Git diffs are retained in the run. No module, source-tree or media copies.

The recorded initial module hash and successful build are known; no frozen
complete baseline compiler-input manifest was retained before the next build.
The fixed module has matching compiler artifact/input metadata. Shared unrelated
source may change during this task; there is no whole-tree exclusivity claim.
The prior unrelated hidden-popup/control failures are not accepted as passing
and were not part of this focused sequence. No browser, game, performance or
native Windows acceptance is claimed. No remote box or worker was created;
box ID/state/expiry/stop receipt are null. Final evidence/resource status is in
`result.json`, written last after publication and ownership release.
