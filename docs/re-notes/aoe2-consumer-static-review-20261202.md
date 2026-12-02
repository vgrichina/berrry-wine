# AoE II guest consumer and wake contract: static review, 2026-12-02

The current source retains the already demonstrated
**AOE2-HOVER-PUMP-STARVATION-20261202** mismatch: native queue exhaustion is
required to admit a coordinate press, although the original game can process
hover without exhausting that queue. Wake scheduling does not supply the
missing acknowledgement. No additional confirmed defect or safe production
fix was established by this static review.

This is emulator compatibility engineering: guest mouse messages and Windows
API inspection explain how the emulated Windows game receives unit-selection
input. This does not capture host input. No game, browser, controller, build,
emulator test, replay, profile, dependency install or worker was invoked. Prior
results and retained disassembly were read as text; their runtime claims are
historical evidence, not new execution or independent image review.

Evidence: `scratch/runs/20261202-aoe2-consumer-static-review/`.
`source-manifest.json` records exact reviewed file hashes and historical inputs
at HEAD `26cb33783bd478eea7ddfd1f8381c9164b0a2c11`; `relevant.patch`
retains relevant shared WIP against that commit. Line references below describe
those bytes, not a clean-tree or tested-module claim.

## Source contract and causal boundary

| Boundary | Actual contract and source citation |
|---|---|
| Move delivery | [`takeInput`](../../lib/renderer-input.js#L4198-L4212), lines 4198–4212, records pointer arrival when dequeuing WM_MOUSEMOVE. The pending state captures the exact event, window object, native-pump flag and native generation. This is delivery, not completion of guest hover work. |
| Coordinate DOWN | [`takeInput`](../../lib/renderer-input.js#L4174-L4195), lines 4174–4195, chooses the pending move as the hold and requires both `hold.polled` and the elapsed floor. For native moves the held poll explicitly leaves `polled` false. Later events stay behind the head. |
| Native completion | [`nativeInputPumpIdle`](../../lib/renderer-input.js#L4281-L4296), lines 4281–4296, sets `polled` only for matching memory, current native owner thread, window object, visibility, live process and generation. These checks protect ownership; they do not prove application cursor-state completion. |
| USER notification | [`GetMessageA`](../../src/09a5-handlers-window.wat#L6215-L6225), lines 6215–6225, emits idle only on its unfiltered no-message park. [`PeekMessageA`](../../src/09a5-handlers-window.wat#L6663-L6709), lines 6663–6709, returns due timers before its unfiltered empty notification. A successful periodic timer retrieval does not notify idle. |
| Host forwarding | [`input_pump_idle`](../../lib/host-window.js#L1320-L1323), lines 1320–1323, forwards current memory and thread, refusing an exited lifetime. [`guest-rpc`](../../lib/guest-rpc.js#L836-L855), lines 836–855, batches/deduplicates actual notifications; it does not manufacture an idle notification when every peek succeeds. |
| Callback return | [`DispatchMessageA`](../../src/09a5-handlers-window.wat#L6982-L7000), lines 6982–7000, rewrites the API frame into WNDPROC arguments and the original caller return word, then redirects EIP. The real guest RET reaches that caller directly. Handler exit is not the callback's return or a subsequent consumer commit. |
| Cursor sample | [`GetCursorPos`](../../src/09a-handlers1-user.wat#L919-L925), lines 919–925, writes POINT, sets BOOL success and removes its stdcall frame. It has no application consumer-completion acknowledgement. |

Consequently, a timer-rich native pump can repeatedly return TRUE while the
queued DOWN never leaves the host. Expiring 30 ms cannot help: the condition
is `!hold.polled || left > 0`, not a deadline alone. The code implements a
queue-exhaustion gate, not the broader semantic consumer-return contract sought
by the previous investigations.

The completed original-game evidence matches that exact branch. The
[hover note](aoe2-hover-starvation-fix-20261202.md#reproduction-and-validation)
and its `input-analysis.json` report 43 unfiltered successful peeks, including
36 WM_TIMERs, zero empty peeks, zero guest button dispatches, and the original
DOWN/UP still queued with `nativePump=true`, `pending=true`, `polled=false`.
The prior worker reviewed visible villager hover text. This supports the known
host admission failure, rather than a conclusion about rejection of a delivered
selection command. This review does not establish that the current checkout
reproduces it at runtime or that it is the only selection/movement problem.

The retained `pump-static-entry.txt` separates the original Dispatch caller
continuation at original VA `0x41cef3`, which loops, from the FALSE branch at
`0x41cef8`, which calls the object's `+0xd0` method. The retained cursor listing
shows further coordinate writes at original VAs `0x48a5b2` and `0x48a5b8`.
These are historical original guest addresses, not emulator region bases or
production release predicates. They provide no invocation-level runtime proof.

## Wake, scheduling and DirectPlay findings

[`_armHoldWake`](../../lib/renderer-input.js#L4254-L4264), lines 4254–4264,
requests another wall-clock slice; with `_inputNowMs` it instead relies on the
host's guest-clock deadline. [`inputHoldDeadlineMs`](../../lib/renderer-input.js#L4267-L4278),
lines 4267–4278, reports the time floor. Neither sets native `polled`.
[`_wakeMessageWait`](../../lib/renderer-input.js#L1331-L1351), lines 1331–1351,
publishes pending state and invokes wake hooks. Waking execution cannot satisfy
the independently missing queue-empty condition.

The CLI's [held-input idle advance](../../test/run.js#L12407-L12421), lines
12407–12421, applies to service-clock parks 7/1 and advances to a future time
floor. It does not acknowledge hover. The browser's
[`_parkedSleepMs`](../../host.js#L7685-L7726), lines 7685–7726, bounds sleep
using recent wakes, waits and timers; it likewise does not change `polled`.
No additional missed-wake defect explaining the historical nonempty pump was
confirmed. These mechanisms cannot be counted as consumer receipts.

In particular, DispatchMessage's `$steps=0` is insufficient evidence of an
extra host batch after each callback. The [dispatch macro](../../src/04-cache.wat#L2626-L2652),
lines 2626–2652, uses it to return to the WASM `$run` loop after redirecting EIP.
That [outer loop](../../src/13-exports.wat#L654-L670), lines 654–670, separately
checks block budget and yield; [lines 900–911](../../src/13-exports.wat#L900-L911)
reset `$steps` and continue internally. Removing that redirection control is
not a justified timer-starvation repair.

DirectPlay has a separate completion domain. [`dpn_poll`](../../src/09d4-dplay-net.wat#L147-L160),
lines 147–160, pumps the wire on its owning thread. The
[EnumSessions implementation](../../src/09d4-dplay-net.wat#L935-L991), lines
935–991, distinguishes STOPASYNC, immediate ASYNC report and synchronous
network waiting. [`Receive`](../../src/09a8-handlers-directx.wat#L14539-L14544),
lines 14539–14544, polls then queries the DirectPlay queue;
[`dp_receive`](../../src/09a8-handlers-directx.wat#L13352-L13383), lines
13352–13383, returns `0x887700BE` for no matching message and supports retained
peek/buffer-too-small results. None of those boundaries is USER pump idle or
cursor-consumer completion. The CLI's [network-wait service](../../test/run.js#L12073-L12107),
lines 12073–12107, re-enters a parked network handler after yielding to the host
event loop. No DirectPlay-to-hover completion link was found in these paths.
The [provisioning result](aoe2-directplay-provision-20261202.md) already separates
successful startup/keyboard training from unqualified mouse selection.

## Focused test coverage read, not executed

The [native hover unit](../../test/test-disciples2-native-hover-pump.cjs#L96-L170),
lines 96–170, covers filtered and sibling refusal, PM_NOREMOVE retention,
actual callback execution and lifetime controls. The
[callback readiness unit](../../test/test-disciples2-native-callback-readiness.cjs#L96-L155),
lines 96–155, distinguishes nested and outer returns, retains exact DOWN
through a returned timer callback, and admits it after real owner exhaustion.
Its timer is a posted message; the retained consumer-return pair adds real
periodic SetTimer/KillTimer and post-sample helper returns.

The [completed pair](aoe2-consumer-return-contract-20261202.md#the-additional-distinction-under-test)
and `pair-comparison.json` record equal 121 host imports, 15 invocation frames
and 15 actual returns, but five authoritative commits in the positive and zero
in the deferred negative. Both retain DOWN until real KillTimer and a real
empty owner query. Thus callback/helper return plus matching POINT does not
identify semantic completion. The previous observer-unit failure remains a
reported failure, not a passing check in this review.

The read DirectPlay queue/STOPASYNC/4W tests cover their queue, ABI, identity
and callback domains, not the renderer's hover-completion barrier.
`test/test-cli-tick-ms-input.js` covers clock rebasing and production trace-hook
wiring; its source-only mock shifts input directly and cannot validate the
native `takeInput` gate. No test result is claimed from reading these files.

## ONE bounded next assignment: preserve the counterexample as a tracked test

Create one self-contained authored-x86 contract regression, using the existing
callback fixture's maintained imports and real SetTimer/KillTimer, from the
positive/deferred pair described above. Put its fixture and assertions in the
tracked test itself; do not read `scratch/runs/`, execute historical modules,
depend on game binaries, or modify renderer/USER readiness in this assignment.

The single test must check equal public import/return histories for the two
cases, different fixture-owned authoritative completion, exact original DOWN
retention through periodic callbacks, then admission after actual KillTimer
and unfiltered owner exhaustion. Keep nested-return and window-lifetime
association assertions. Use a fixed callback count and instruction cap, not
elapsed-time admission. The retained pair already bounds five helper returns
and 1,000 instructions per caller execution.

Done means that one tracked test passes on a freshly built maintained module
and documents this limitation without claiming a repair. This is a proposed
future assignment, not work executed here. A production fix remains unjustified:
neither timer activity, a successful cursor sample nor an arbitrary authentic
return distinguishes the pair. No new generic completion rule is proposed.

No source or test was edited. Runtime selection, movement and performance
remain unqualified. No rejection was retried, rephrased or rerouted; no
input-filter/hit-test action was attempted. No benchmark box was created;
box ID/state/expiry/create/delete/stop receipt are all null.
