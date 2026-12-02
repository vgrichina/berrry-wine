# AoE II hover completion investigation, 2026-12-02

Tasks T-5c9f3a19/T-797f7d86. **AOE2-HOVER-PUMP-STARVATION-20261202 remains
open. No production repair was justified.** A fresh original visibly consumes
hover, but ordinary DOWN/UP remain behind the host barrier. Evidence belongs to
`scratch/runs/20261202-aoe2-hover-starvation-fix/`.
Original guest/API/input inspection is solely emulator compatibility work.

## First missing ordering boundary

`takeInput` records pointer arrival when it removes WM_MOUSEMOVE from the
host FIFO. For a window previously observed using native USER, a subsequent
press waits for `move.polled`. The intermediate host empty result cannot
complete this barrier: USER can still deliver posted messages, paints and
timers. `nativeInputPumpIdle` scopes the acknowledgement to the real memory,
thread owner, window object, visible lifetime and window generation.

The only production native completion notification is
`host.input_pump_idle(threadId)`, called on an unfiltered empty PeekMessage
or parked GetMessage. `lib/guest-rpc.js` queues this void notification and
flushes it before the next blocking input request. That preserves ordering
of an existing notification; it cannot create one in a nonempty pump.

`$handle_DispatchMessageA` takes the original caller return address, replaces
the API stack frame with WNDPROC arguments, and jumps to the guest procedure.
The guest procedure returns directly to that caller. Native USER's handler
exit/diagnostic export is consequently not a callback-return notification.
There is no general production event proving the subsequent application
cursor consumer completed. GetCursorPos reports a POINT; neither its host
read nor its successful API return proves that the application used it to
update hover state. Timer retrieval and callback entry prove still less.

The original AoE II pump's PM_REMOVE query returns at `0x41ceb5`. A TRUE
result reaches DispatchMessage and its actual caller continuation at
`0x41cef3`, then loops to `0x41ce53`. The FALSE branch reaches `0x41cef8`
and calls the object's `+0xd0` method. Thus callback return and the empty
consumer path are distinct original instructions. These are original guest
addresses for investigation, not production release predicates.

The original cursor reader at `0x48a540` calls GetCursorPos and resumes at
`0x48a564`. It still has to transform the returned POINT and write its device
coordinates at `0x48a5b2`/`0x48a5b8`, followed by further cursor work. A host
GetCursorPos read therefore precedes even these observable original consumer
instructions. The exact static listings and two direct callers are retained;
they do not independently prove a native invocation completed.

The renderer needs a real consumer-completion ordering contract, separate
from native queue exhaustion, to admit input from a perpetually nonempty
pump. It must associate the delivered move and completed consumer with the
same live memory, native thread, window generation and invocation. A timer
count, elapsed deadline, returned arbitrary callback, sampled POINT or
unqualified presentation counter cannot supply that contract.

## Reproduction and validation

The fresh named compile checked all 152 compiler inputs before, on actual
read, and after compilation. All 96 registered media paths matched their
original size/SHA manifest. Admission commit:
`bbe669de112562b0c6e29bab0b1fc83011bbe4f4`, plus retained foreign WIP patches;
this is not a clean-tree claim. Named module:
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
Actual executed snapshot twin:
`803a97010cc5c1a6d9de09547fd44ee1f348c60fd99d0737b8d87525a8bd1f7a`.
The full locked build passed, with its unnamed output identical to this
task's fresh unnamed compile. Actual module/host/media reads were guarded.

`route2-command.json` retains the new from-boot vector: 50,000 blocks/batch,
100 guest ms/batch, seed 42, calendar origin 946684800000, save at 1800.
Snapshot-save-exit precedes the PNG scheduled at that same batch; that image
was not produced. The separate fresh `probe2-command.json` restores only
this task's S and retains the actual input/observation commands in
`probe2/commands.jsonl`:

- H down at 1800, up at 1802; advance to 1818.
- Move to canvas (170,267); observe at 1823.
- Ordinary left down at 1823, up at 1833; observe at 1853, capture, quit.

Both named captures were personally reviewed. `coastal-town-center.png`
shows the original Coastal map and H-selected Town Center.
`held-selection.png` shows the pointer over a villager and the original
hover text **“Click to select this villager.”** The Town Center stays
selected. Thus actual guest hover work occurred; button admission still
failed before the game could handle a button message.

`input-analysis.json` independently checks 43 unfiltered PM_REMOVE peeks,
all TRUE: 36 timers, one key down, one key up, one paint, one move, two
NCHITTEST and one SETCURSOR. There are zero guest left-button dispatches.
The FIFO still contains exact `0x201`/`0x202` edges to `0x1000f`, lParam
27984144, guest point (272,427). The pointer is pending, nativePump true,
polled false, generation 15; memory, owner thread 1, visible window and
generation agree, and the process is live at observation.

Between observations 1823 and 1853, actual original instruction counters
advance by 25 at DispatchMessage's caller continuation, six at the return
from the original frame-drawing call, and 255 at GetCursorPos's caller
continuation. The FALSE branch has zero hits; frame-end and pump-frame
counters each advance 24. These are execution facts, not frame-completion
acknowledgements or per-message correlation. A candidate coordinate-block
counter stays zero; it supplies no absence proof because counters require
executed basic-block entries. No readiness predicate consults these PCs.

`timer-ordering.cjs` is a run-local extension of the authored actual-x86
callback unit, never game code. It uses real SetTimer/KillTimer, unfiltered
PeekMessage and actual DispatchMessage caller instructions. The negative
case returns 32 timer callbacks without consuming a POINT and correctly
keeps DOWN held. The positive authored caller returns from GetCursorPos,
copies (10,20) into its own consumed state outside every callback, and
increments its own consumer counter 33 times. DOWN is still held through
32 returned timer callbacks; its admission assertion produces the expected
**oldFAIL**, with exact assertion and telemetry retained. Both cases admit
the original DOWN after a real KillTimer and real empty owner poll. This
control is diagnostic, not a production repair or a proposed way to run AoE.
There is **no repair/newPASS claim** and no failing tracked test added.

Both requested native hover `--unit` suites pass unchanged, including nested
callbacks, filtered/sibling refusal and native generation/owner reuse.
The additional `--observer-unit` fails in its pre-existing final fault
expectation: `fault` is undefined at line 203. It is recorded separately,
not relabeled as passing and not repaired outside this task.

## First blocker and next dependency

The first causal blocker is still the host's missing acknowledgement of a
completed consumer in this nonempty native pump. Visible hover and actual
returned original instructions now separate this from a game that simply
has not run its hover code. They do not define a safe generic substitute
for native exhaustion. Releasing on timer dispatch, GetCursorPos, or a
presentation count would discard the ordering distinction the negative
controls protect.

The smallest next dependency is an **authentic invocation-owned native
callback-return observation**, carrying the originating move's memory,
thread, window generation and public call frame through the real x86
return, plus association with the subsequent cursor-consumer continuation.
Start with the paired run-local timer cases and their existing nested
callback controls. The current DispatchMessage redirection has no such
completion event. Callback return alone is explicitly insufficient; the
consumer association must be established before choosing a generic input
release rule. Original PCs above are diagnostic anchors only, never a
game-specific predicate. No guessed repair is committed.

## Closure and limits

Three finite native scopes used one global weighted emulator slot each.
Route1 and probe2 exit 0; probe1 exits 1 with no leaks before restore because
`--value-probe` differs from the saved snapshot fingerprint. No endpoint
request/input was made in probe1. Probe2 uses the existing supported
non-execution `--count` option and leaves fingerprint validation unchanged.
Each scope is permanently closed; retired ports are never contacted.
The separate finite disk monitor also closes. Process closure, source/media
pins, exact patches, publication and artifact SHA readbacks are retained,
with `result.json` last.

No production source change, guest patch, bypass, synthetic dispatch or fake
idle was made. No historical module, snapshot or WARP was executed. Ordinary
left selection/right movement, representative gameplay S/A/C/R, all-instance
endpoint globals proof, tiny strict FULL calibration and a complete ~10
guest-second FULL recording remain unqualified. The run-local preparation
and quiet queue explicitly exclude AoE2; no canonical recipe is promoted.
There is no ops-box CPU/FPS claim, quiet benchmark box or deployment. Box
ID/state/expiry/create/delete/stop receipt are all null. Foreign WIP is
preserved. Ownership is released and this single-task worker stops.
