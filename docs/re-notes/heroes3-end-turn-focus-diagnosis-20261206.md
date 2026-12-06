# Heroes III: early E differs in delivery timing; focus cause unproved

This is Windows 98 emulator input compatibility engineering for the guest
game, not real-user input capture. Offline evidence:
`scratch/runs/heroes3-end-turn-focus-diagnosis-20261206T011650/`.
No emulator, original, fixture, snapshot decompression, replay or benchmark
was run. No emulator behavior was changed.

The failed ordinary E and successful map-before-E sequences do **not** show
a different keyboard destination. Both dequeue VK69 down/up with lParams
`0x120001`/`0xc0120001`, routing both edges to focus `0x10001`.
The successful run's first mouse-dequeue route reports focus `0x10001`
at1469, before the mouse press is dispatched at1476 but **after** host
mousedown1468. The renderer can request focus during mouse injection, so
1469 is not a pre-click focus sample. Calling the map interaction a
demonstrated Windows focus repair is unsupported; a transient focus change
also cannot be excluded from this trace alone.

## The observed difference

| Retained run | E schedule | Delivery evidence | Visible result |
| --- | --- | --- | --- |
| `heroes3-normal-checkpoint-sea-chest-adventure-20261206T000332` | down1453, up1456 | Both host dequeues occur after completed-control batch1466 and before completed-control batch1471; exact batch and DispatchMessage entry were not traced | day5/gold23000 at2681 |
| `heroes3-map-focus-end-turn-sailing-20261206T002831` | map move1453/down1468/up1472; E down1497/up1500 | E down dequeues and reaches DispatchMessageA entry1499; up does so1501, both to0x10001 | visible blue opponent turn1675, later day6 |
| `heroes3-sea-chest-progress-checkpoint-20261206T004427` | same map/E sequence | Retained schedule/dequeue/dispatch traces independently repeat the successful sequence | day6 and accepted chest reward24500; S2902 preserved |

The failed key was physically released before either edge reached the host
dequeue. The successful down reached DispatchMessageA before release was
scheduled. This is a concrete timing difference, **not proof** that the game
requires a held key or that queue draining caused the failure. The map route
also delays E by44 batches and changes pointer and game interaction state.
These variables were not independently controlled.

The commands use the same ordinary numeric69 edges and three-batch hold.
The controller's ACK means scheduling or stepping completed; its key helper
does not await message consumption. There is no demonstrated malformed key,
unbalanced edge or wrong-window command. A fixed hold measured from enqueue
does not guarantee the same hold measured from guest delivery.

## Focus and state coverage

All three retained immediate-restore reports match the same full-memory
hash and all-instance global hash atS1453. Relevant current production JS
hashes match their retained source pins. The failed run has no
`--trace-input-dispatch`; the successful runs enable it. Absence of failed-run
dispatch lines therefore says nothing about whether DispatchMessage ran.
The successful dispatch diagnostic records API entry arguments, not wndproc
completion or acceptance by the game's end-turn logic.

Failed-run control state is captured only at2769, after both chest clicks.
Successful control states at1675/2425/2901 likewise occur after E. They report the
same single main window/focus0x10001, capture0, modalHwnd0 and no native
dialog. None establishes modal or activation state at the earlier E. Those
records do not expose active HWND, and native modal absence does not rule
out a custom game UI gate. Equal restored global hashes do not identify
unnamed per-instance focus/activation values or their later transitions.

Production routing supports this narrow reading: `test/run.js` schedules
`renderer.handleKeyDown/Up`, obtains a candidate through `renderer.checkInput`,
then resolves its target using `lib/host-window.js:inputEventHwnd` and the
polling instance's focus. `lib/renderer-input.js:takeInput` dequeues ordinary
key edges in order; its mouse hover/release barriers do not hold E releases.
The renderer keeps physical and queued async state separately, so a current
physical-up observation cannot establish what a game sampled earlier.
Current WAT's PeekMessage path caches candidates, applies owner/filter
routing and can retain skipped input; host dequeue alone is not proof of
native message removal or guest dispatch. Current WAT is source context,
not an asserted reconstruction of the older executed module0408.

The missing observables are the failed key's native message-return/removal
and dispatch fate; contemporaneous focus, active/foreground, capture and
modal state; and any game-side readiness or key-state gate at consumption.
No retained trace identifies a particular game handler or a causal gate.
Legitimate game state, a controller timing assumption and an emulator defect
remain distinguishable hypotheses. No precise defect or discriminating
regression fixture is established, so no fix is justified.

## Minimal later ordinary-input experiment

On an adequately provisioned fresh scope, use the exact strictS1453 recipe
and module0408. Keep historical UNKNOWN endpoints and artifacts untouched.
Use the existing bounded `--trace-input-dispatch` window1453..1510; capture
public control/input state immediately after restore and at1497,1500,1505.
If available without new mutation, copy each live instance's existing
focus/active getters and the renderer foreground identity; do not invoke
guest APIs merely to query state. Existing control snapshots omit active
HWND. Broader native-return or API tracing is needed only if ambiguity remains.

Advance44 batches with **no pointer or mouse event**, stopping at1497.
Send ordinary E down, advance3, up, advance25+150, and inspect at1675.
If needed, bounded neutral advancement through2625 checks for the same
opponent/day-six transition. Maintain at most5 TOTAL steps per ACK. This
uses one E attempt, zero map clicks and no forced focus/state change.

Success establishes that map interaction is unnecessary at the matched
later E time in that run; it does not identify an emulator bug. Failure with
both E edges dispatched to the same HWND makes the map interaction a useful
next variable, but still does not prove Windows focus causality. If failed
early-key delivery remains the question, a separate later controlled arm
can hold ordinary E until the down dispatch is observed, under a fixed finite
bound, then release; do not silently change the hold in the wait-only arm.
Any failed/UNKNOWN transport closes its scope without retry.
