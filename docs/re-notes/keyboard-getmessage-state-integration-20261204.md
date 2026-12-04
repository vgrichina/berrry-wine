# Authored Worker keyboard integration — 2026-12-04

Stopped before keyboard injection on an observed startup stack discrepancy.
No keyboard-state integration PASS, production fix, or LF2/gameplay claim is
made. This task concerns emulated Windows keyboard/message compatibility for
original games, not real-user input capture.

The maintained tests cited in `keyboard-state-message-removal-20261204.md`
cover production Worker message confirmation and synchronous keyboard state
separately. Neither contains the requested combined ordinary A down/up case.
An authored case was prepared with production renderer key producers,
`WineAssembly.getImports()` input handlers and the real RPC broker/Worker.
It uses public USER thunks and a tiny x86 wndproc; no posted key-shaped
messages, keyboard state setter, input import override, games or downloads.

## Observed stop

`CreateWindowExA` returned to EIP zero with ESP **0x51002c** rather than
**0x510034**, the expected entry stack 0x510000 plus return and twelve
arguments (52 bytes). The log reports creation of HWND 0x10001, but the
stack assertion fires before the returned HWND assertion, startup drain,
ready signal or any input production. This establishes a startup discrepancy,
not its root cause or a keyboard API defect. Retained module/source coherence
and callback continuation behavior require investigation before attributing
the cause. No production edits were attempted.

The first attempt failed in the harness because the VM lacked `require`.
After fixing that fixture setup, `focused-2.log` records the stack failure
with a zero-return wndproc. Returning TRUE from the wndproc in a separate
fresh process (`focused-3.log`) gave the identical stack failure. Both
failed process scopes exited; no endpoint was reused. No further runtime
investigation followed. The unready test was removed from the maintained
test tree and preserved exactly as `authored-test.patch` in evidence.

## Recovery and evidence

Evidence: `scratch/runs/20261204-keyboard-getmessage-state-integration/`.
It includes initial HEAD, relevant foreign production binary diffs, source
hashes, the exact tested module and compiler facts, failed logs and the
owned test patch. Recover the test from that patch at the repository root;
its module selector is `WA_TEST_WASM`. Run it under a free emulator slot with
an external 25-second timeout. The Worker itself has a 15-second deadline.
The tiny fixture needs one 512 MiB shared memory and one slot.

The intended keyboard oracle (unreached) asserts literal HWND/message/
wParam/lParam and BOOL for PM_NOREMOVE then GetMessage removal of both A
edges, with GetKeyState/GetKeyboardState checkpoints before and after each.
Time is bracketed by actual GetTickCount calls and checked against
GetMessageTime. Point is checked against GetMessagePos: production
`msg_store_input_tail` retains last message position for keyboard messages,
and obtains ticks on retrieval. No deterministic timestamp or invented
cursor value is assumed.

Production dependencies, native fixture/harness and foreign WIP were left
read-only. Only this diagnosis note is committed; no code commit or locked
full-build PASS is claimed. Disk remained above 6 GiB. Emulator processes
and their slot locks closed. No browser, original game, performance run,
Wine reference, worker agent or Boat box was created. Box ID/state/expiry/
stop receipt are null. `result.json` is written last after publication and
ownership release. This assignment stops under its explicit defect rule.
