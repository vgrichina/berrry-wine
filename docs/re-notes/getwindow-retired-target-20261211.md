# GetWindow retired target admission

Win98 emulator guest USER hierarchy compatibility, not real input collection or
security research. Evidence: `scratch/runs/getwindow-retired-target-fix-20261211T3316/`.

The Microsoft [GetWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
defines relationship queries relative to the supplied window: FIRST/LAST/NEXT/PREV
select siblings for a child, OWNER selects ownership, and CHILD examines immediate
children. It returns NULL when the relationship does not exist. The
[window destruction description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#window-destruction)
states that destruction invalidates the handle. These are contract sources, not a
measured Windows 98 reference run. No numeric historical LastError is asserted.

Public CreateWindowExA/DestroyWindow calls reproduce an interval in which the
local row is retired but still retains hierarchy, including an interval before
the renderer deletes its publication. GetWindow could return siblings or an owner
from that row, or stale top-level relationships from the renderer. The regression
observes existing host teardown calls and registry deletion; it never sets the
retirement bit or manufactures the target row.

Only `handle_GetWindow` changes: an explicitly retired local target returns zero
and consumes its two-argument stdcall frame before relationship lookup. The
read-only `wnd_lookup_retired` helper distinguishes retirement from absence and
returns false for NULL. This preserves current NULL/desktop enumeration,
renderer-only publications, unknown-target behavior, live teardown callbacks,
and reused numeric handles. Shared parent/owner/sibling helpers, z-order loops,
retirement timing, global host registration and Win16 adapters are unchanged.

The complete production module executes a loaded PE, resolved public thunks and
real x86 WNDPROCs. The test checks exact ESP, nonvolatile registers, one caller
continuation, code/stack canaries, unchanged hierarchy/queue/timer/paint regions,
renderer state and read-only host calls. Independent controls cover public child
SetWindowPos order, owned popups versus geometry parents, hidden/custom/native/
zero-procedure windows, host-only windows and two actual module instances using
the same renderer. NULL is checked empty, partial, full and emptied; desktop is
checked empty, partial and emptied. Actual WM_DESTROY/WM_NCDESTROY queries remain
live, and a WNDPROC can destroy itself, create a same-HWND replacement and query
the replacement before its outer SendMessage returns.

| Check | Result |
| --- | --- |
| Original public module | 1,221 PASS / 57 FAIL, 1,486 calls |
| Candidate public module | 1,278 PASS / 0 FAIL, 1,486 calls |
| Only this guard disabled | Exact original public observations and 57 failures |
| Changed returned HWNDs | 31, all retired-target answers become zero |
| Actual NE USER.262 / USER.230 | 34 cases PASS, original and candidate |
| Focused regressions | 15 PASS |
| Node 24 locked builds | Baseline, candidate and final PASS |

The NE guest uses relocated far USER calls, actual RegisterClass/CreateWindow/
DestroyWindow, mapped narrow HWNDs, live far destruction callbacks and Pascal
stack/nonvolatile checks. USER.230 retains its existing NEXT/PREV-only policy;
USER.262 retains its existing mapping and result narrowing. This makes no new
historical Win16 parity claim. Run with
`node test/test-getwindow-retired-target.js [module.wasm]`; `--public-only` and
`--win16` select the two execution paths.

Binary comparison isolates one changed code body (ordinal 2423 within the code
section) between candidate and guard-disabled modules, with every non-code
standard section equal. A concurrent GetDlgCtrlID change accounts for the other
body difference from the earlier baseline; its patch and compiler-input hashes
are retained separately. The disabled module reproduces all 288 original query
observations exactly. The final own locked build equals the tested candidate.

Disclosed fixture corrections: the first public run assumed a manually published
host-only window had an owner, although createWindow had not assigned one. Its
oracle now preserves the actual baseline host policy. The first NE run wrongly
expected USER.230 to accept FIRST/LAST/OWNER/CHILD; the corrected oracle preserves
the explicitly implemented restriction. Original logs remain in the run.

An extra existing **untracked** `test-getwindow-enabled-popup.cjs` reports
31 PASS / 11 FAIL in JS host/desktop enabled-popup selection. It never reads this
WAT handler, and both production JS imports exactly match the baseline Git
versions. Its new-file patch and dependency hashes are retained; no command or
host-selection redesign is included here. An initial provenance audit attempted
`git show` for that untracked test and failed; the corrected audit records its
untracked status explicitly. CI status is recorded separately in the run.
