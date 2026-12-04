# LF2 S input consumption boundary, 2026-12-04

**HOST DEQUEUE AND FOCUS ROUTING PROVEN; GAME ATTACK CONSUMPTION UNKNOWN.**
This is Windows emulator guest input compatibility, never real-user input
capture. Evidence: `scratch/runs/20261204-lf2-attack-input-consumption-diagnosis/`.
No concrete input defect is established, so no production repair is justified.

The retained `20261204-lf2-reviewed-single-attack/stdout.log` is stronger than
its ACK summary. The 11 commands/11 successful ACKs and 14 completed batches
include S down queued at 1139, two held batches to 1141, S up queued at 1141,
two released batches to 1143, then two more to 1145. Between these ACKs it logs:

```
[input] keydown vk=83 at batch 1139
[check_input] msg=0x100 wParam=0x53 lParam=0x1f0001 packed=0x530100
[check_input_hwnd] keyboard → focus 0x10001
[input] keyup vk=83 at batch 1141
[check_input] msg=0x101 wParam=0x53 lParam=0xc01f0001 packed=0x530101
[check_input_hwnd] keyboard → focus 0x10001
```

These are balanced WM_KEYDOWN/WM_KEYUP candidates with S scan code 0x1f,
repeat count 1, and release previous/transition bits. Both reached the host
input import and were routed using the polling guest's focus. The earlier
`20261204-lf2-live-child-gated-single-attack` sent zero key edges after missing
its cutoff; it supplies no negative test of S handling. Existing visual review
reports no captured swing, unchanged sampled health-bar pixels and uncontrolled
Com motion. Those observations cannot establish either attack rejection or a
completed swing between captures.

## Production path and exact limit

Current source was read and pinned, including foreign WIP, without editing it.
The retained run pins its actual consumed JS separately; current WAT is an
implementation explanation, not a reconstruction of its retained module.

1. `test/run.js` `executeControlCommand` parses ordinary `keydown:83`/`keyup:83`
   into `scheduledInput`. Frozen `{queued:true}` returns immediately, before
   renderer injection. Step grants credits and ACKs completed batches; neither
   ACK is a game-input receipt.
2. The scheduled action calls `renderer.handleKeyDown/handleKeyUp` and logs
   `[input]`. `lib/renderer-input.js` publishes physical key state at that call
   (`pokeKeyDownState`), sets the independent press latch on down, and queues
   the Win32 key message. GetAsyncKeyState follows physical down/up and consumes
   the independent low-bit latch. This publication occurs when the queued
   control action executes, not when its frozen ACK arrives.
3. This CLI uses its own `test/run.js` `h.check_input` override, not the browser
   `host.js` implementation. It calls renderer.checkInput → takeInput when
   higher-priority CLI queues are empty. takeInput advances the host queued
   key view; the exact retained check_input lines above prove successful
   candidate return, followed by focus routing. Browser host dispatch was also
   read to distinguish it; it must not be substituted for this CLI route.
4. Native USER may cache, filter or route the candidate. In current
   `src/09a5-handlers-window.wat`, PeekMessage advances per-thread
   `input_sync_note` on PM_REMOVE, while PM_NOREMOVE preserves it; GetMessage
   advances it on delivery. `src/09a-handlers3-sync.wat` GetKeyState and
   GetKeyboardState use this thread's removed-input keyboard timeline.
   A host dequeue/focus log alone does not establish that transition.
5. DispatchMessage entry, completed wndproc processing, any polled key result
   used by LF2, loaded action binding, and LF2's attack acceptance are absent
   from this run's trace. Neither the ACK nor check_input is that evidence.

Maintained coverage already addresses these implementation questions:
`test/test-keyboard-message-lparam.js` checks ordered key messages versus
physical release; `test/test-getkeystate-queue-sync-keyboard.js` checks actual
message removal, PM_NOREMOVE, per-thread scalar/snapshot state and independent
async state; `test/keyboard-physical-buffer.test.cjs` covers physical/buffered
edges; `test/test-input-consumption-state.js` checks production parked CLI
observations. Read only: none were run or duplicated. No uncovered question
required a new Node control (zero used).

## Retained controls are not loaded controls

Read-only installed `data/control.txt` is 140 bytes, SHA-256
`9eaaa91e12f747ddd5338126298e05239a8decf3190967957af84298bb853160`, matching
the acquisition inventory. Row 2 is:

```
0 87 88 65 68 83 9 192 0 1 3
```

This matches the existing documented P2 W/X/A/D, S/Tab/backtick mapping.
The original readme names Attack/Defend/Jump actions; the local file and its
media pin establish available bytes, not that restored LF2 loaded or retained
those values in its control table. No loaded-controls witness, config-read
trace or binding-screen capture was found in the scoped retained run.
Actual loaded S→P2 attack mapping remains UNKNOWN; no defaults are promoted
to runtime fact. The restored VFS/guest state was not executed or decoded here.

## One minimal next observation

In a separately authorized scope, obtain **one S WM_KEYDOWN DispatchMessageA/W
entry observation** using existing `--trace-input-dispatch` on the same
qualified single-pulse route, retaining the intervening dequeue/route record
and exact MSG hwnd/message/wParam/lParam. This task does not run that route.
The supported trace is documented in `docs/cli-run.md` and implemented by
`test/input-consumption-trace.js` plus the main API-entry logger in
`test/run.js`. It works with quiet API output. A matching `[dispatch-input]`
would move the boundary to LF2's message-dispatch entry; it does not prove
completed wndproc execution, unique command provenance (the trace explicitly
reports `correlation=unavailable`), polling consumption, binding or an attack.
Absence is only a trace-window result, not proof LF2 never polls S.

Only this note is published. Original binary disassembly, probes, builds,
tests, WASM/game/browser runs, downloads, media copies, repeated attacks,
workers and Boat boxes: zero. Prior evidence and foreign WIP remain untouched.
Box ID/state/expiry/create/stop receipt: null. Evidence validation and Git
publication receipts precede result.json, written last; release and stop.
