# DispatchMessage inactive diagnostic extraction (5536)

This repairs the maintained authored compatibility test for emulated Windows
guest DispatchMessage and its own callbacks. It does not capture physical input
or change production dispatch, game behavior, or the default-off diagnostic ABI.

The unchanged `test/test-dispatch-null-message.js` passed all 38 public synthetic
PE cases, then failed when its genuine `.cjs` companion compiled the extracted
DispatchMessage body: `$nsm_enter` was missing after the independent
[5508 selected-message implementation](native-user-selected-message-mode-5508-20261214.md).
The [5520 report](native-tab-full-text-5520-20261214.md) described the same failure.

The extraction now explicitly includes the actual `nsm_enter`, `nsm_ret`,
`nsm_active`, match/copy/row/frame/emit/failure helpers and `native_user_event`.
It resolves their referenced mutable globals from unique current production
declarations, preserving their initial values. It does not synthesize missing
functions or zero-valued globals. Compile failures report the compiler error.
The newly required clock import has its production zero-argument/i32-result
signature and throws if reached. The existing pump-observer seam also throws.
Fixture entry points explicitly reject armed observers. Armed selected-mode
qualification remains in `test/test-native-user-selected-message.cjs`.

Both actual selected entry and return helpers exit through `nsm_active` when
unarmed. New A/W checks compare copied memory and diagnostic globals, exercise
inactive entry with an invalid MSG address, retain the exact normal callback
frame, and model RET 16 with a full-width result. The public PE still executes
real x86 callbacks and RET 16; every existing MSG, result, continuation, stack,
register, nested, native, timer, dialog and subclass assertion remains. Its
38 cases additionally require inactive diagnostic status before and after each
dispatch. A low-memory extraction control independently exercises the existing
null-MSG guard without treating address-zero contents as a callback request.

Evidence is `scratch/runs/dispatch-default-diagnostic-contract-20261214T5536/`:
baseline, repair, controls, focused checks, source/module pins, process closure,
sampled limits and `result.json` written last. An initial enlarged extraction
exhausted the Node heap because declaration text was joined separately for
each global; sharing one declaration source fixed that harness allocation.
That initial probe was admitted as a small one-slot extraction before its
enlarged allocation was understood; its heap exhaustion exceeded that memory
class. That failed scope and nonblocking admission misses remain recorded.
Final bounded extraction RSS measurements are retained separately.

Final validation passes all 38 public cases and 70 extracted cases through both
the default test compilation and the pinned built module. The default module
matches the unchanged baseline SHA; its non-custom sections exactly match the
built module. Seven causal controls fail as intended: exact harness reversion,
missing callback return-address frame, missing null-MSG guard, inactive-return
EAX clobber, missing inactive-entry guard, unknown function seam and missing
selected callback-return diagnostic. The last uses the independent selected
fixture, without changing production files.

Node 24.18.1 PATH-locked full build, load-PE caller classifier, native-control
markers, 47 retrieval groups, worker-input receipts, selected observer contract
checks and one actual selected-mode CPU Worker case pass. The latter records
the real Worker join and child EOF/PID closure; the unchanged real 30-second
expiry test was not repeated. Publication outcomes are recorded in the sealed run.
The shared physical tree contains foreign changes; this is not a clean-module,
Windows-reference, game-progress, CI or performance qualification. No remote
box was created: box ID/state/expiry/create/delete/stop receipt are all null.
