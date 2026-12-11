# Surviving SetWindowPos target after insertion-sibling destruction

Emulated Win98 guest API callback compatibility only. Evidence:
`scratch/runs/windowpos-sibling-destruction-20261211T3056/`.
No real input capture, game investigation, Wine reference, Windows VM imitation,
performance work or public deployment.

## Contract and limits

Microsoft's primary [SetWindowPos reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines the insertion predecessor, positioning constants, geometry/flags and
BOOL success/failure. [WINDOWPOS](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowpos)
contains the proposal. [WM_WINDOWPOSCHANGING](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-windowposchanging)
allows the procedure to change that proposal, except documented immutable flags,
and specifies zero for a handled message. That callback result is distinct from
the enclosing positioning API's BOOL. [DestroyWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow)
retires the specified window and its descendants; [IsWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow)
distinguishes existing handles and warns that handle identity is not a permanent
lifetime guarantee. [GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
and [GetWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
describe the direct-child and sibling Z-order relations.

These references do not specify the final order or failure outcome when the
insertion sibling dies during CHANGING. Their current minimum-client tables
also do not establish native Win98 parity. No such parity is claimed here.
The retained probe's literal `[target,spectator]` fallback and its corresponding
literal relation rows are therefore replaced with independent surviving-set,
public/render agreement and relation-consistency assertions. Only that
unsupported literal-order expectation is removed. All lifetime, rectangles,
ABI, callback-frame, output/stack guards and teardown oracles remain. Returning
success and completing the move in this stale-insertion case is explicitly
project policy, not a documented Windows requirement. Explicit live insertion,
TOP/BOTTOM mutation and NOZORDER still have literal expected orders.

## Reproduction and cause

The ordinary child setup repaired in `09d3087` now passes unchanged:
BOTTOM sibling, TOP target, TOP spectator gives `[spectator,target,sibling]`
in both public queries and the renderer. The original ignored 1406 probe was
run against the published `d4c76b998` canonical module (SHA-256
`b2de1403667d17fbc9261b4e62838b4cf7e263e4afd29f8e7ab73262ff0ceb34`).
The changing callback calls the loader-resolved public DestroyWindow thunk on
the same-parent insertion sibling and returns zero; the target survives.

After SetWindowPos returns 1, the public chain is `[target,spectator]` but the
renderer chain is `[spectator,target]`. The sibling is absent from both. The
parent stays at screen `[100,80,420,320]`, target moves from
`[110,92,150,122]` to `[131,117,171,147]` with client `[0,0,40,30]`, and
spectator remains `[105,180,124,197]`. Parent/spectator state, focus/capture,
all outer and nested ABI/guard checks and public guest cleanup pass before
the coherence assertion fails. A second baseline run with the unsupported
literal-order assertion removed still fails the independent coherence oracle;
this is not an assertion-only repair.

`set_window_pos_core` reads the mutated WINDOWPOS and already rejects a target
retired during CHANGING. That check succeeds here. `wnd_z_set_after` sees the
retired insertion sibling's parent as zero and applies its existing child TOP
fallback. `host_set_window_zorder` cannot find that sibling and returns without
updating the renderer. The demonstrated fault is inconsistent interpretation
of a retired insertion handle, not stale target geometry, corrupt callback
stack, a linked-list cycle, or reuse of the outer WINDOWPOS slot.

## Repair and validation

Only the Win32 child Z-order commit in `set_window_pos_core` changes. After
reading callback mutation, with NOZORDER clear, a nonconstant insertion handle
missing from the live registry is normalized to TOP before the registry,
retained DC clip refresh and renderer publication. This preserves existing
registry fallback policy and publishes the same insertion to both authorities.
The final CHANGED proposal also carries the effective insertion. The special
constants, live insertion, callback mutations and Win16 path keep their existing
routing. Cross-parent insertion and handle recycling are not newly specified.

The maintained `test/test-windowpos-sibling-destroy-callback-1406.js` loads an
authored synthetic PE into the complete canonical module; no test-only WAT
exports or private rank writes are used. Five scenarios run in one runtime
with distinct live guest allocations until teardown:

- Destroy insertion sibling while the target survives: independent coherence.
- Keep insertion sibling alive: ordinary explicit insertion order.
- Destroy sibling then mutate insertion to TOP or BOTTOM: literal mutation orders.
- Destroy sibling then set NOZORDER: unchanged surviving order.

Every public x86 call has a finite bound, exact stdcall ESP, nonvolatile
registers, no unexpected yield, callback depth and caller-stack guards. The
callback records every argument and all 28 WINDOWPOS bytes across the nested
public operation, its ESP/nonvolatiles, four upper guard words and untouched
callback frame. Guarded outputs and authored code bytes remain intact. All
parent/target/spectator public rectangles and renderer rectangles are checked,
as are target state, sibling retirement, public FIRST/LAST/NEXT/PREV/parent
rows, focus/capture and complete public resource cleanup. The renderer oracle
here inspects the actual host compositor's ordered window records; the adjacent
ordinary child suite independently checks real painted overlap pixels and DC
clip refresh.

The published baseline fails the destruction scenario while all four controls
pass. The repair passes all five. Whole-module negative controls remove the
normalization or incorrectly validate the original argument instead of the
callback-mutated insertion. The first must fail destruction coherence; the
second must fail BOTTOM mutation. All other scenario controls must pass.
Recovery uses the recorded Git source plus `negative-controls.cjs`; generated
negative modules are hashed and removed after their processes close.

Focused validation covers ordinary child queries/render/clip pixels, positioning
mutation/minmax/notifications/client geometry, Win16 positioning, callback
tokens/lifetimes, invalid/foreign-thread destruction and creator query behavior.
All fourteen focused suites and the final Node24 canonical locked build pass.
Exact commands,
results, module/input identities and any nonpass are in the run folder, with
`result.json` written last. No separate qualification or publication chain.
No remote box was created: box ID/state/expiry/stop receipt are all null.
