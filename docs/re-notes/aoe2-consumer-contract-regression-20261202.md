# AoE II consumer contract regression, 2026-12-02

[`test/test-aoe2-consumer-contract.cjs`](../../test/test-aoe2-consumer-contract.cjs)
preserves the positive/deferred counterexample proposed by the
[static review](aoe2-consumer-static-review-20261202.md) and described in the
[return-contract note](aoe2-consumer-return-contract-20261202.md). It documents
a contract limitation, not an emulator repair or a game qualification.
Guest input here implements emulated Windows API compatibility; it does not
capture host input.

Run from the repository root on the maintained build:

```sh
flock /tmp/wine-emu-slot-3.lock timeout 60s node test/test-aoe2-consumer-contract.cjs
```

The self-contained test uses the same maintained native host-import and USER
thunk setup as the callback/hover units. All x86 bytes and assertions are in
the tracked test. It reads no game binary, retained run, historical module,
snapshot or replay. It requires no browser, renderer change or production
completion policy.

Each case dispatches an originating move, followed by four real periodic
WM_TIMER messages from SetTimer. Every outer WNDPROC dispatches an inner
WNDPROC. Both execute nested filtered PeekMessage calls; the actual outer
caller subsequently samples GetCursorPos and calls an authored x86 helper.
The helper transforms POINT (10,20) into 30. The positive writes its private
authoritative value/count; the deferred case writes its private staging
value/count. Only this fixture defines those writes as completion.

The test compares every observed host function call, argument and result,
all 15 invocation frames and all 15 actual returns between cases. Each frame
has a unique invocation ID, parent, saved return PC and expected ESP. Actual
return observation requires that PC and stack balance; an inner return cannot
complete its outer callback. Every execution step also checks association
with the exact originating move object, pending state, memory, native thread,
window object and live native generation.

Both cases retain the exact original DOWN through all five callbacks and
helper returns. The positive has five authoritative completions; the deferred
case has none, despite equal public histories. Real KillTimer still leaves
DOWN held. Only the subsequent real unfiltered empty owner query sets
`polled`, and the following query delivers the original DOWN. The test also
refuses wrong memory/thread, replacement/hidden/retired windows and native
owner/generation reuse, with a fresh-lifetime positive control.

There are five caller executions per case, each capped at 1,000 single-step
run calls, and a bounded startup drain. Timer ticks advance by fixed 20-unit
steps. The renderer clock stays constant and its coordinate hover floor is
zero, so elapsed time cannot admit DOWN. No timer count, return address,
private value or cursor sample becomes a production acknowledgement.

This is the existing queue-exhaustion limitation: a fixture that has already
committed its cursor work remains held while its periodic pump is nonempty.
The paired deferred program shows why an authentic helper return and equal
POINT sample alone do not justify a general semantic-completion rule.

Evidence and validation logs belong to
`scratch/runs/20261202-aoe2-consumer-contract-regression/`; they are not test
dependencies. This regression and the maintained callback-readiness `--unit`
suite pass after a fresh normal full build. Strict provenance verifies all
152 compiler inputs and module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
source/module identities stay unchanged through the focused execution. The
pair has 161 equal host calls, 15 equal frames and 15 equal actual returns.
No historical module is executed. No benchmark box is created; box ID, state,
expiry, create/delete times and stop receipt are null.
