# GetWindowLong shared-desktop named-field batch

This is internal Windows 98 emulator API compatibility, using authored public
PE imports, independent emulated desktop clients and allocated window records.
There is no external target, real input collection, Wine run or Windows VM
measurement. Evidence lives in
`scratch/runs/getwindowlong-foreign-api-batch-fix-20261211T3524/`.

The [GetWindowLongA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlonga)
identifies STYLE, EXSTYLE, ID, HINSTANCE, USERDATA and HWNDPARENT. The paired
[SetWindowLongA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga)
provides owner updates and previous values. The test compares independent
creation arguments and owner writes with separate owner and observer public
A/W calls. HINSTANCE uses supported creation arguments, not an unimplemented
setter. Existing local parent-then-owner getter behavior is the authority for
this emulator; no historical Windows outcome after clearing WS_CHILD is claimed.

The completed named-field original reports **5,802 PASS / 184 FAIL**:
112 foreign STYLE results and 72 foreign HWNDPARENT results. Owner queries,
setter old values, EXSTYLE, ID, HINSTANCE and USERDATA pass. After an owner
SetWindowLong(STYLE), the owner reads the new USER value but a foreign query
reads the renderer's older style. Clearing WS_CHILD also makes the foreign
parent selector choose zero, although the unchanged local getter still returns
the stored parent. The independent original uses the exact f9ea62b67 module
and both original JS files loaded from Git without changing the worktree.

The fix changes one GWL_STYLE fallback selector from 0 to 33. Selector 33 reads
live USER style, published separately as windowStyle for ProcessDesktop;
selector 0 and general renderer style remain unchanged. Without live USER
authority, the shared-renderer route keeps the established renderer-only STYLE
fallback, including the inherited process-retired retained-surface behavior.
Local known-retired rows still return zero before consulting any host route.
Selector 19 now mirrors the local getter's parent-then-owner calculation;
GetParent, GetAncestor, hierarchy storage and creation are unchanged. No setter,
registration, storage, import/export or Win16 bridge changes are made.

The locked candidate passes **5,986 / 0**. Disabling selector 33 by restoring
renderer selector 0 produces **5,874 / 112**, all STYLE failures. Disabling
selector 19 produces **5,770 / 216**, all parent failures; this deliberately
disables ordinary parent queries too, rather than claiming the original's exact
72-failure pattern. Existing f9ea62b67 GetClassLong selectors 29/30/32 are
untouched and its entire 6,217-check public batch still passes.

The new fixture covers all six fields, A/W classes and creation, independent
socket clients and a shared renderer, hidden/visible builtin/custom windows,
zero/nonzero/high-bit values, owner updates, clearing WS_CHILD without changing
stored hierarchy, child/owned/unowned top-level windows, reverse observations,
zero creation instances, windows without surfaces, live destruction callbacks,
local retirement, numeric reuse and process retirement. Unsupported foreign
WNDPROC remains zero. NULL/unknown/host-only policies and STYLE's established
renderer fallback remain explicit controls. Queries check read-only state,
stack/code guards, callee-saved registers, callback depth and continuations.
Fixture thread IDs are actual supported IDs 1 through 16; PE loads use
checkLoadPeEntry.

## Extra-byte reference boundary

Normal RegisterClassA/W reserves 16 window-extra bytes. Normal owner
SetWindowLongA/W writes and reads are checked at every documented valid LONG
offset 0 through 12, including overlapping unaligned writes and independent
byte-model values. The first mixed public probe also asserted equal foreign
results and retained **5,146 PASS / 986 FAIL**. Nonzero foreign extra reads
returned zero; named-field failures and an incorrect process-retired STYLE
expectation were mixed into that early total. That log remains evidence and is
not a passing extra-byte compatibility claim.

Cross-process extra-byte behavior needs an owner real Windows VM reference
before extending this emulator's current local-only route. The request is a
small A/W owner/observer executable pair using RegisterClass(cbWndExtra=16),
CreateWindow, owner writes at 0/4/8/12 (zero and opaque nonzero scalars), and
observer reads at all offsets 0 through 12, with explicit LastError sentinels
and destruction/reuse observations. No pointers need dereferencing. No foreign
extra transport, new allocation policy or dialog-extra contract was added.
The tracked named-field test explicitly claims only local extra-byte checks;
the earlier foreign discrepancies remain unresolved, not relaxed into passes.

The Node 24 flock build and focused Get/SetWindowLong lifetime, extra bytes,
GetClassLong batch, parent, EXSTYLE, ID, USERDATA, HINSTANCE and Unicode suites
pass. The lifetime suites include eleven actual NE USER.135 and fifteen
USER.136 cases. Original and candidate ABIs match and only code body 4942
differs; the locked build matches every candidate ABI section and code body.
157 raw compiler inputs, Git recovery, evaluated JS hashes and explicit staged
blob proofs are retained with the tested modules. The initial nested-callback
fixture mistakenly expected depth zero; the corrected oracle requires the exact
entry depth to be restored. Its failed scope remains retained. The first build
hit the region ratchet because the WS_DISABLED flag numerically equals an
allocated base; spelling the same flag as 1 << 27 preserves its value and passes
the fresh build. No prior failure or value/lifetime oracle was discarded.

The actual existing three-OS-process desktop regression also passes, taking all
three emulator locks. Its first admission expired without starting any guest;
the separate fresh scope waited for game work to release the slots and passed.
The earlier mutable-build equality assertion failed when a peer rebuilt its
compiler WIP; that diagnostic is retained. The captured locked module, its raw
input manifest and the staged Git reconstruction remain byte-verifiable.
