# NFS II SE demo: throttle consumer investigation

The browser throttle failure remains unresolved. No production input change,
new original run, altered binding or speculative regression was made.
Evidence: `scratch/runs/nfs2se-browser-throttle-consumer-cause-fix-20261212T4404/`.
The earlier [browser attempt](nfs2se-default-browser-first-driving-20261212.md)
remains HUD 0→0; the earlier CLI result remains HUD 0→3.

## Identity and visible control state

All 73 original payload hashes and the browser manifest still match the
retained CLI3692 and browser4392 records. Both use the registered
`nfs2se_glide_demo`, original `NFS2SEA.EXE` SHA-256
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`
and `THRASH_DRIVER=1`. This is the public 3Dfx demo, not the software II demo,
retail SE or NFS III. Its shipped `README.TXT` says the demo supports keyboard
controls only and explicitly maps Up to Accelerate, Down to Brake, A/Z to
shift up/down, and Esc to pause. No alternative binding is justified.

Direct inspection of the retained CLI after-view and browser persistent-view
shows gear **1** in both HUDs. Neutral transmission is therefore not an
explanation supported by those images. Both show race position 8/8, lap 1/2,
and advancing race time. The browser's two neutral views show stationary
player ground while opponents depart. The automatic/manual selection itself
is not established by these images or the README. No menu, attract-mode,
transmission-setting or configuration override was introduced to test it.
CLI used cooperative threads and browser used Workers; their scheduling and
clock observations are distinct even though media and bindings match.
Archive reverification and native installer acceptance remain unknown.

## Identified static input path

Static inspection is solely to learn required emulated Win98 behavior.
Original executable addresses below identify this pinned executable, not
emulator memory-layout constants:

| Original address | Static behavior |
| --- | --- |
| `0x47959a–0x4795d1` | Registers `0x47a020` for WM_KEYDOWN/WM_SYSKEYDOWN and `0x479fd0` for WM_KEYUP/WM_SYSKEYUP. |
| `0x47a020` | Extracts `(lParam >> 16) & 0x7f`, optionally translates through a table, and sets the corresponding key-state byte. |
| `0x479fd0` | Extracts the same scan-code index and clears that byte. |
| `0x4701e0`, `0x470250` | Read the maintained key-state array; the first also admits separate control flags for navigation keys. |
| `0x4798aa–0x479904` | GetMessageA, optional TranslateMessage, then DispatchMessageA in the message-pump path. |
| `0x479c9d` | Identified GetAsyncKeyState call queries VK_CONTROL in a keyboard hook. |
| `0x498853` | Identified GetKeyState call services lock-key toggle handling. |

This establishes a scan-code/message-maintained held-state path in the
original. It does **not** establish when the active race invokes its table
reader, whether an optional translation table is active, or every dynamically
resolved API call. In particular, successful GetAsyncKeyState or DirectInput
controls cannot substitute for observing this race's actual consumer.
No game-owned state was read or changed at runtime in this task.

## Authored public-API scheduling control

A run-only authored PE creates a real window and x86 WNDPROC, receives normal
PeekMessageA/DispatchMessageA traffic, derives scan code `0x48` from lParam,
and samples its own held state after draining the queue. It also calls
GetAsyncKeyState and GetKeyboardState. It runs in the actual browser guest
Worker through the ordinary DOM adapter. The comparison route calls precisely
`renderer.handleKeyDown(38)` / `handleKeyUp(38)`, the numeric methods used by
the retained CLI controller; this is not a new original CLI run.

Both routes deliver down `0x01480001` and up `0xc1480001`, with real callbacks
and completed guest continuations. Sampling while held yields authored
held-state 1, async high bit set, and keyboard-state byte `0x80`. Sampling
after release yields 0 for each held predicate. Both routes also pass the
adversarial scheduling control: enqueue both edges while the fixture's
consumer is gated, drain both callbacks, then sample. The consumer sees 0
although both callbacks executed. No emulator defect is required for that
outcome. This is a causal demonstration of the evidence gap, not a
reproduction of NFS's unexplained failure or an emulator RED/GREEN.

The passive observer forwards the same built-in input calls exactly once
with their receiver, arguments and result, recording actual check_input,
check_input_hwnd and check_input_lparam returns. The fixture verifies the
routed HWND and exact lParam. API-entry forwarding supplies the Worker's
actual copied stack arguments. A DispatchMessage argument is a pointer:
reading its MSG later from the page is not an at-entry snapshot or callback
receipt because API logs are batched. The final observer deliberately makes
no such claim. Authored callback completion is proven separately by its own
continuation/state output.

The first two authored observer preflights failed because TextDecoder was
given a SharedArrayBuffer view. The broker caught the observer exception;
consumer-state assertions passed, but API records were absent. Copying that
API-name view before decoding repaired only the run-local observer. Those
failures remain retained and are not production REDs. An initial unavailable
slot admitted no process. No production observer or input source was edited.

## Missing observable and stopping point

The retained browser trace proves a host dequeue for each edge, not its final
HWND/thread dispatch, lParam at the original callback, callback completion,
or the race table reader's return. The authored fixture qualifies the public
transport and demonstrates why both edges alone cannot prove held-state
sampling. It does not repair the missing original evidence.

The remaining required observation is the original race control reader's
scan-code selection, executing thread and sample instant relative to the
completed DOWN/UP callbacks and a gameplay update. The permitted public
input/API forwarding does not observe an internal table read. A new original
run with only those observers would still leave that causal link unknown;
no original diagnostic was consumed. No longer hold, extra pulse, guest RAM
oracle, register forcing, clock/CPU/RAM change or configuration substitution
was used. There is no demonstrated missing Win98 API semantic to fix and no
basis for baseline RED/candidate GREEN/exact-reversion claims.

Existing input, DirectInput and clock controls plus the LoadPE caller gate
were checked separately. No production code was changed, so no new full-build
or original post-fix acceptance is claimed. No FPS, hardware-GPU or audible
quality claim is added. No Boat box was created; its ID/state/expiry/stop
receipt are null. Publication and CI status are recorded in the run.
