# mouse_event guest API batch

The remaining supported-field audit is green: USER wheel payload, opaque
`dwExtraInfo` delivery/lifetime and changed-display-mode motion now travel
through the actual guest input queues. This completes the three findings left
by the separately published DirectInput wheel repair `8fdbd5b8e`.

This is Windows 98 guest compatibility engineering for original games. It
uses public PE imports, real COM calls and the emulator's input storage. No
host OS pointer actions, host input collection, game runs, guest binary
inspection, Wine, performance measurement or external targets were used.

## Contract and limits

Microsoft's [mouse_event contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mouse_event)
describes normalized absolute endpoints, signed relative movement, signed
wheel data and application-supplied extra information. The
[WM_MOUSEWHEEL contract](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mousewheel)
places the signed 16-bit wheel amount in `wParam`'s high word and key/button
state in its low word. [GetMessageExtraInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessageextrainfo)
observes the current thread's extra message information. The emulator's
existing Get/Peek and SetMessageExtraInfo behavior defines the supported
retrieval lifetime tested here: successful retrieval, including PM_NOREMOVE,
replaces that observation; unsuccessful retrieval preserves it. This work
connects the supplied event metadata to those existing observers.

These contracts and tests are not a measured Windows 98 VM reference. Interior
pixel rounding, simultaneous flag ordering, empty-poll lifetime and ordinary
posted-message metadata retain the emulator's established policy; no historical
failure precedence is inferred. Unsupported X buttons/newer flags,
acceleration, multiple monitors, ACLs and LastError are not extended. Arbitrary
concurrent races are not qualified. The five-argument stdcall ABI, void return
and unsupported-input fail-fast path are preserved.

## Root causes and repair

* USER Get/Peek and wait retention reconstructed `wParam` from the packed host
  result, which preserves only its low word. They now cache the existing full
  payload's high word alongside the packed low word at the event fetch. Direct
  delivery, filters, wait retention and owner-thread forwarding use that cache.
  Public wheel bits wrap to the message's signed 16-bit high word; DirectInput
  continues receiving the full signed 32-bit amount in its original FIFO order.
* The renderer already stored full-width `extraInfo`, but USER wrappers always
  published zero. A narrow payload getter uses the existing per-slot broker
  event scope. The pending cache, shared ring metadata plane and overflow nodes
  retain all 32 bits under the existing queue lock. Selection snapshots metadata
  before removal/free; shifting and overflow promotion move it with its event.
  Get/Peek publish it only on successful retrieval, before existing hooks.
  Internal readiness probes cannot overwrite it. Retry staging and thread
  reinitialization clear transient state; ordinary queue publication writes zero.
  No host callback or allocation was added inside the queue lock.
* Injected motion used canvas dimensions after guest display changes. It now
  reads the existing process-shared display-mode observers used by the guest's
  display metrics, with canvas dimensions retained for the inactive desktop.
  The existing clip, warp and capture paths are unchanged.

No new transport or companion public API was added. The existing per-instance
thread observation and process-incarnation input ownership remain authoritative.

## Whole audit and causal evidence

The predecessor frozen audit remains unchanged in the ignored evidence run;
its original assertions are also included in the tracked
`test/test-mouse-event-api-batch.js`. The latter adds public Get/Peek A/W,
PM_NOREMOVE, filtering, posted-message negative controls, wait/probe retention,
80-event shared-ring/overflow ordering, opaque bit patterns, thread reuse and
actual physical Worker same-turn display/input/forwarding checks. All public
calls retain ABI, register, argument and storage canaries. It exercises real
TIDs 1–16 and actual shared storage; successful PE loading uses
`checkLoadPeEntry(e.load_pe(n))`.

| Frozen whole-audit finding | Before this batch | After this batch |
| --- | ---: | ---: |
| USER wheel high word | 128 | 0 |
| Extra information | 224 | 0 |
| Changed-mode point mapping | 4 | 0 |
| Total remaining failures | 356 | 0 |

Before this batch the frozen audit passed 54,714 checks and failed 356. The
candidate passes all 55,070 checks. The earlier DirectInput repair had already
reduced the original 472 failures to these 356; that history is retained rather
than counted as new work. Independent field controls selectively remove the
wheel high word, supplied metadata or active display mapping on the same
candidate core, without changing assertions. The controls fail exactly 128, 224 and 4 assertions respectively. The final
extended batch passes 135,431 checks; the old core fails the same public test.
Exact baseline counts and all module identities are retained in the run result.

`test/test-mouse-event-directinput.js` is unchanged. Its 21,999 checks and
original-producer/sign/order controls preserve the previously published signed
immediate wheel and buffered FIFO behavior. The original 424/sign 424/order 48
failure counts remain explicit.

## Validation and provenance

Current evidence: `scratch/runs/mouse-event-user-fields-api-batch-fix-20261212T3880/`.
The canonical candidate module is SHA-256
`6dcf15ed545ca0c3f20a283c108c3365f31047ad86b6f921b63ed0eec23ffce1`.
The full Node 24 locked build and LoadPe caller gate are required before the
code commit. Callback census changes have a narrow feature-owned review;
the immutable census is unchanged.

All 16 full neighbor batches pass on this candidate, totaling 422,712 checks,
including SetWindowLong 36,480, SetCursorPos 24,810 and ClipCursor 2,617.
Twenty focused scopes also pass against the candidate or its production
source, covering production input, RPC,
physical Worker, native warp, retirement, Worker DLL I/O, PCM611 and
DirectInput. One historical Clip scope passes separately. Each records its
exact module path and hash. The direct/RPC buffered-input and immediate
physical-input fixtures compile isolated production subsets; their actual
runtime modules are separately retained, rather than labeled as
canonical-core executions. Tests requiring diagnostic exports first prove every noncustom runtime section
matches the canonical candidate; their derived modules are separately hashed.
Historical Clip coverage remains a five-file historical overlay on the
pre-batch 85dfdad5 core inputs, with that mixed-source scope stated explicitly;
it does not qualify the new metadata implementation.

The predecessor's 422,712 neighbor checks and 20 supplemental scopes qualified
its earlier `96523c8d` core only; they are not reused as current results. Its
later `85dfdad5` whole/causal results also retain their original scope. The
relative-outside-viewport, four-case pointer-lock replacement and physical-RPC
stale-fixture failures are unrelated controls, not evidence that these fields
remain broken. Their paired outcomes are retained without a DOM renderer
rewrite or fixture-pin refresh.

Development census failures, normal peek-spin fixture continuation fixes and
physical Worker fixture failures are retained. The final lifecycle fixture
seeds an actual retained event, invokes the
existing creator-side queue retirement helper, then initializes the reused
thread. A retained queue is intentionally preserved by init_thread alone;
the omitted creator-boundary development run remains visible.
The final Worker fixture uses the existing renderer queue-depth publisher and correct process lifetime
identity; no polling bypass or fake input import was introduced. Failed scopes
were closed before fresh runs. Publication, bounded exact-commit CI observation,
all failures/limits and native process closure appear in `result.json`, written
last after evidence hashing. No Boat box was created.
