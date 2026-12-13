# Dungeon Keeper: executed software-cursor consumer controls, 2026-12-13

Run: `scratch/runs/dungeon-keeper-software-cursor-consumer-cause-20261213T4640/`.
**Original hand/Imp failure remains UNKNOWN; zero original launches, no emulator
fix.** This is Win98 guest message, cursor and semaphore compatibility work.
Guest disassembly and read-only observations describe what the emulator must
implement; there is no host input capture or external target.

## Qualified authored execution

All runtime source is pinned to published
`39a7a6a7ad2c7d4d035275587624c2899d7585b0`, with retained module SHA-256
`57f5f0a1ad0ea2263d324edd245e4399df3e2c3ac8685f6dbbc00a1e2f6a414d`.
All 160 compiler input hashes match that commit. Foreign profile API WIP and
the current generated module were not used. No production observer was added.

The run-local PE uses the canonical checked loader, 16 real guest threads,
public window ownership, normal PeekMessage/DispatchMessage, a genuine x86
WNDPROC, public SetCursorPos, and a public semaphore. Trusted Chromium mouse
events traverse the pinned production DOM bridge and renderer. The fixture's
algorithm is independently specified, **not an implementation of the game's
algorithm**: subtract the last virtual point, wait 5 ms, update an authored
hand accumulator on success, then optionally recenter to (320,240). A separate
control explicitly queues a center WM_MOUSEMOVE through PostMessageA and
suppresses its contribution once. This explicit message is not attributed to
production SetCursorPos.

Read-only existing API/EIP trace adapters record mapping publication, renderer
dequeue, callback entry, calculation, actual guest callback return to the
DispatchMessage caller, wait result, cursor request and host completion. A
dedicated diagnostic atomic ordinal orders copies across Workers and host;
there is no shared hit bank, guest write, forced callback or extra event pump.
The observer caps records, trace callbacks and API nesting and closes on
overflow. It alters diagnostic execution cost; timing equivalence to an
unobserved game is not established.

**API-exit is not callback-return proof.** In this execution path,
DispatchMessageA's API-exit trace occurs *before* actual WNDPROC entry. The
qualified records pair 26 actual callback entries with the subsequent guest
caller continuation, matching the saved return address, RET16 stack change
and authored LRESULT. Queue publication and API exit alone would falsely
claim consumption.

| Executed control / owning TID | Physical second move | Consumed second physical point | Calculated Y delta | Final authored hand | Wait results |
| --- | --- | --- | --- | --- | --- |
| Recenter / 16 | up 7 CSS px | (384,434) | +194 | (448,635) | 0, 0 |
| No recenter / 1 | up 7 CSS px | (384,434) | -7 | (384,434) | 0, 0 |
| Semaphore unavailable / 8 | up 7 CSS px | (384,434) | -7 | (320,240) | 258, 258 |
| Explicit queued centers / 15 | up 7 CSS px | (384,434) | +194 | (448,635) | 0, 0 |

The initial physical point is (384,441). Actual Fit output geometry is
597×537 with a 597×448 image at vertical offset 44. Recenter resets the last
virtual point to (320,240); the next genuine physical point therefore gives
434−240=194 despite physical upward motion. Queued centers are consumed by
the actual WNDPROC and suppressed twice, without double motion. The timeout
negative control consumes both moves and returns normally without changing
the accumulator. All four qualified controls consume and return from balanced
left/right down/up messages, finish all-up with no pointer lock, and reject
the driver's closed-scope operation before endpoint access.

At SetCursorPos host completion the renderer queue contains no automatic
WM_MOUSEMOVE in these controls. A bounded stationary interval also observes
no additional move while the actual guest pump continues. This is a bounded
production-path observation, not a Windows contract or a proven defect. A
real Windows VM reference is needed before changing warp-message behavior.

## Original boundary and retained failures

Fresh read-only disassembly agrees with the historical notes: the original
WM_MOUSEMOVE path calculates relative movement and checks clip-edge guards;
it calls SetCursorPos **before** entering the semaphore-protected hand update.
That update waits 5 ms and skips its work on timeout. This order differs from
the authored fixture. Its timeout/recenter result cannot be transferred to
the game. No original owning-TID callback/RET, guard values, wait history,
synthetic consumption, hand trajectory or camera trajectory was recorded in
this task. The original-specific bounded observer is not qualified, so the
conditional original allowance was not used. No Imp hover, pickup or drop
claim follows from these controls; DirectInput/pointer lock remain irrelevant
to the retained original route.

Development evidence is preserved: one thread-readiness failure, one geometry
failure, and a preliminary completed scope whose presentation backing was
541 high instead of 537. The latter is not counted as qualified despite its
initial driver pass marker. An explicit-center scope failed a driver assertion
that confused the latest synthetic point with the preceding physical point;
its separately named corrected scope passes. None is an emulator RED.
The intentional eight-record overflow closes its scope and is never retried.

All ten native scopes report no leaks; 285 recorded PID references are absent.
All browsers exit 0 with both pipes at EOF, servers close, temporary profiles
are removed, and Stop reports memory released. Separate Worker retirement,
render and audio ACKs remain null. No original game rendering/audio was tested.
The 179 files sealed from 4288/4292 retain their hashes. The LoadPE caller gate
passes under Node 24. This notes-only change does not rebuild foreign WIP.
No Boat box was created; ID/state/expiry/create/delete/stop receipt are null.
