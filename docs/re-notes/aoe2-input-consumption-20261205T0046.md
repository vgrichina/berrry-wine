# AoE II right-button consumption boundary, 2026-12-05

The original RIGHT DOWN/UP are blocked **before native USER retrieves them**.
This is original Windows 98 game input compatibility engineering; no guest
state, game instructions, player values or reference-Wine behavior were patched.
Evidence: `scratch/runs/aoe2-input-consumption-20261205T0046/`.

## Exact causal chain

The qualified predecessor's ordinary tree order is preserved in diagnostic2701,
SHA-256 `19068a8d146ebbfae8cf87f0930d8ba2abc206fceeb685199b5d011dee80db43`.
Its renderer FIFO contains HWND 65551, RIGHT DOWN `0x204`/wParam 2 followed by
RIGHT UP `0x205`/wParam 0, both lParam 13631768 and native point (280,208).
The preceding move record is pending=true, polled=false, nativePump=true,
generation 15, with the same saved visible window. The predecessor's reviewed
frame has a selected villager and the wood tooltip; its stocks are wood 200,
food 150, gold 100, stone 200. Those facts establish selection and hover,
not right-button retrieval or gathering.

1. `lib/renderer-input.js::takeInput` finds this DOWN as the eligible FIFO head.
   `_buttonOfDown(0x204)` identifies a press; the per-HWND pending move becomes
   `moved`, then `hold`. CLI sets `_buttonHoldFloorMs=-1`, but independently
   sets `_coordinatePressHoverMs=30`, so scripted UP timing does not disable
   this coordinate-press gate.
2. `!hold.polled` enters the hold branch even after the elapsed floor passes.
   Since `moved.nativePump` is true, the branch deliberately does **not** set
   `hold.polled`. It returns null **before** `q.splice(idx,1)`. The DOWN stays
   original and UP remains behind it; no routing or filter rejection caused
   this particular hold.
3. `test/run.js::h.check_input` consequently clears `lastInputEvent` and
   `_activeInputEvent`, and returns packed zero. It does not record a dequeue
   or supply this DOWN's hwnd/lParam to native USER.
4. `src/09a5-handlers-window.wat::$handle_PeekMessageA_fetch` receives that
   zero before `$pending_input_packed` caching, `$input_route_to_owner`, mouse
   activation, MSG output and native return confirmation. USER continues
   checking its other message sources. The predecessor's bounded 2250–2320
   trace has 36 successful unfiltered removing Peeks, including 32 timers,
   but zero empty Peeks and zero right-button dispatches.
5. Only an exhausted, unfiltered native Peek, or the corresponding parked
   GetMessage path, calls `host_input_pump_idle(current_thread_id)`.
   `lib/host-window.js::input_pump_idle` forwards the memory and thread to
   `renderer.nativeInputPumpIdle`, which validates memory, owner, window
   identity, generation, visibility and retirement before setting polled.
   A host zero followed by native WM_TIMER therefore cannot acknowledge this
   gate. A later host poll would release DOWN only after that acknowledgement.

This identifies a host hover-admission starvation boundary, rather than a
missing right-button encoding or failed guest DispatchMessage. The original
edges have not reached the point where a guest consumer could process them.
An independent callback return is still not an application-consumer receipt.

## Repair constraints and validation

No safe production repair is qualified. The protected original
`test/test-aoe2-consumer-contract.cjs` distinguishes authoritative work from
deferred staging despite equal public calls, invocation frames and actual
returns. Its original assertions require holding the exact DOWN until real
KillTimer and owner exhaustion. Releasing on timer count, elapsed time,
GetCursorPos, MOVE dispatch or an associated callback return would change
that protected behavior. No such bypass or private game predicate was added.
This is a bounded limitation of the inspected contract, not a proof that no
future input contract or repair can exist.

All five original native-input controls match published `030e0e839`
byte-for-byte; all six frozen inputs and all 96 media pins pass. The 249
predecessor host pins show no changes since the prior run. The locked full
build (`timeout 300 flock -w 120 /tmp/wine-build.lock bash tools/build.sh`)
passes and produces the exact retained module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
These are shared-checkout facts, not a clean-HEAD provenance claim.

The separate fresh control-test scope ended with SIGTERM before slot
acquisition or test output. No terminal supervisor receipt exists; its
launcher/supervisor/slot-waiter PIDs were subsequently absent. Its result is
**UNKNOWN**, not a passing regression. It was not retried. The prior passing
consumer witness remains historical evidence only.

## Runtime and closure

The first preparation scope acquired one weighted slot, then failed before
guest startup: the run-local `--require` observer was inherited by the desktop
Worker and collided with its own exclusive output file. Its observer summary
has zero polls, zero idles and zero deliveries; native exit 1/leaked=false is
retained. A main-thread guard fixes only that task-local observation harness.
The failed scope was closed before a separate fresh finite admission, and
none of its endpoints was contacted.

The fresh `ordinary2` scope's single 300-second weighted-slot admission
expired with exit **200 before guest startup**. Its empty log contains no
slot-acquired marker; native exit 200/leaked=false and disk receipt are
retained. The planned 2701→3201 continuation did not execute. No new
ordinary order, gathering, delivery, stock increase, save or normal restore
is claimed. No second admission or restore was attempted after expiry.
The predecessor's normal2707 restore remains historical restore evidence,
not gathering progress. The predecessor's final screenshot was personally
reviewed; there is no fresh gameplay screenshot from this task.

No production code changed and no new passing regression is claimed. Only
this note and the canonical game's append-only pointer are published. All
current qualified and pinned inputs remain in place; none was replaced or
archived. Recovery uses the exact predecessor diagnostic/module paths and
settings retained by `run.cjs` and the command JSON. Relevant Git binary
diffs and source hashes are retained, without a source-tree snapshot or
media copy.

All owned native launch scopes and the finite board watcher are closed;
no slot, guest, endpoint or temporary box remains. The reservation is
100 MB within the 2700 MB fleet allocation, with a sampled actual /home
floor at least 8,804,446,208 bytes (above 6 GB). New evidence is below 5 MB. No WARP or CPU claim is made.
Box ID, state, expiry and stop receipt are all null. `result.json` is
published last after ownership release and evidence validation.
