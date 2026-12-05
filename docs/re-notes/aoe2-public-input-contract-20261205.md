# AoE II public move identity and completion contract, 2026-12-05

Evidence: `scratch/runs/20261205-aoe2-public-input-contract/`.
No production repair is justified by the inspected contract. This is original
Windows 98 game emulator input compatibility engineering; no real-user capture,
guest patch, cheat or Wine reference run is involved. The
[published predecessor](aoe2-native-hover-delivery-20261204.md), commit
`030e0e839d4544cae97637803b45efccfbc0bd86`, and original consumer controls
were read before edits. This task adds a source-level association audit, not
another timer, cursor-sample or nested-empty experiment.

## The association that exists

`lib/renderer-input.js`, `takeInput`, retains the exact originating JavaScript
event in `_pointerMoves[hwnd].event`, alongside coordinates, window object,
native generation and pending/polled flags. This record starts at host dequeue,
before successful native retrieval or any DispatchMessage call. A same-position
move in the same window does not replace that record. Host event identity is
therefore more specific than the HWND/coordinates, but the record is not an
invocation record. `_activeInputEvent` is transient host-poll metadata, not a
completed callback association.

There is already a separate native retrieval identity path. The guarded CLI
uses `cli-guarded-input.js`'s event-keyed token map; `test/run.js` supplies that
token through `check_input_token`. Unarmed host imports return zero. USER
preserves tokens through its cached/filtered delivery, then
`$input_confirm_return` checks successful API return, stack balance, owner
thread and message proof through `host_input_consumed`. The guard verifies
the bound actor, memory and exact edge. Its receipt explicitly means
`owner-user-return`; PM_NOREMOVE can confirm that boundary without removal.
It does not mean WNDPROC completion. A token for a coordinate DOWN is also
not automatically a token for the preceding synthetic MOVE.

In contrast, `input_pump_idle` has only one native argument, thread ID. The
host adds its memory buffer. `nativeInputPumpIdle(buffer, threadId)` checks
window object, native owner, generation, visibility and retirement, then sets
the matching window's move flag. It receives no originating event/token,
retrieval invocation, dispatch invocation, parent/root, removal proof or
callback-return record. It visits all matching windows on that memory/thread.
The two USER call sites are unfiltered empty Peek and parked GetMessage;
neither supplies a dispatch identity. These are concrete limits of the
interface, not evidence that native thread ownership is wrong in AoE II.

The Worker RPC path batches this void notification, collapsing consecutive
identical thread notifications, and flushes before a blocking call. Under
the current idempotent thread-id contract that preserves observation order.
No Worker ordering defect is demonstrated here. If an invocation/event ID
were introduced later, that batching assumption would need review; merely
adding an ID at the renderer would not recover provenance already omitted
by the sender.

## The public dispatch boundary

Microsoft's [DispatchMessageA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-dispatchmessagea)
accepts a pointer to valid MSG values and returns the window procedure's
result. It does not specify a later application cursor-consumer commit.
[MSG](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-msg)
describes message values, posting time and cursor point; it supplies no
documented application-consumer completion identity. The reserved/private
fields are not a public completion contract. These current API references
are specification evidence, not an independently observed Windows 98 oracle.

The maintained ordinary x86 DispatchMessage path reads the supplied MSG,
looks up the WNDPROC, saves DispatchMessage's original return address, pops
its frame, pushes the four WNDPROC arguments and that return address, and
redirects EIP. The WNDPROC returns directly to the original caller. The
handler's return to the interpreter is consequently callback *entry*, not
callback completion. The handler has no input-token lookup or token transfer
to that guest frame. The opt-in USER observation stores dispatch arguments
and a dispatch sequence, but its latest completed API can be a nested Peek;
it is not a stack of completed WNDPROC invocations. CLI diagnostics already
label tuple-based dispatch correlation unavailable.

For example, copying a retrieved MSG to a second application buffer and
dispatching that copy preserves its public dispatch meaning. Dispatching the
same valid MSG again creates a second invocation. A pointer-keyed lookup
would miss the copy; a tuple-keyed lookup cannot establish unique event
provenance for duplicates. This is a specification-level example, not a new
executed fixture or a claim that AoE II performs either operation. A future
invocation tracker could safely report the particular callback it entered
and actually returned from; that alone would still not report the semantic
consumer boundary required by the existing controls.

## Why stronger ownership still does not select a safe acknowledgement

The preserved `test/test-aoe2-consumer-contract.cjs` already checks exact
originating event object, current move-record object, visible window object,
memory, native owner thread and generation at every instruction in its
bounded callback/consumer execution. Its equal invocation frames include
`id`, `kind`, `parent`, entry PC/ESP, return PC and expected ESP. Its equal
actual returns include the resulting PC, ESP and EAX. This is stronger
association evidence than an unmatched callback counter.

The retained passing result has 161 equal host calls, 15 equal invocation
frames and 15 equal actual returns, but authoritative commits **5 versus 0**.
The deferred fixture writes staging state after the same sample and helper
return. The exact original DOWN must remain held in both until real
KillTimer and unfiltered exhaustion. Those assertions and fixture bytes are
preserved. Adding the missing move/owner/invocation linkage cannot make
these already-equal public histories unequal. Releasing after an exactly
associated returned MOVE, after its outer continuation, or after the sampled
helper returns would violate the deferred control. A depth guard could
prevent the predecessor's nested-empty false acknowledgement, but would
still leave AoE II's every-outer-Peek-returns-timer starvation unresolved.

The missing contract is thus **an observable public event tied to this move
and owner that distinguishes completed relevant consumer work from deferred
staging work**. No inspected API promises that event. This bounded result
does not prove that no future contract can exist. A policy change from
semantic hover completion to ordinary input-arrival ordering would require
explicitly revising the protected behavior; this task neither authorizes nor
implements that change. No selective PC, private game memory, cursor counter,
elapsed timeout, fabricated idle or snapshot override is used.

## Verification and limits

The new read-only `audit.cjs` passes. It verifies all five original control
and fixture source files byte-for-byte against published `030e0e839`, all
41 predecessor manifest artifacts, and all six canonical frozen inputs.
It checks the predecessor's retained result rather than rerunning the closed
negative scopes. The publication note itself matches that commit byte-for-byte.

SHA-checking container inspection of exact S2101 passes: decoded memory is
131072 pages of **4096 bytes**, 536870912 bytes (512 MiB), one weighted slot
if executed, 19 host parts, VFS v2. The current module matches retained
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
all 249 retained host-source pins match. This is offline inspection, not a
new restore or a fresh full build. Relevant dirty source diffs and source
hashes are retained; no source tree, module or game-media copy is made.

Runtime admission records 7167016960 free bytes against the required
7800000000: 6 GB actual floor plus 1.4 GB corpus, 300 MB peers and 100 MB own
ordinary forecast. No emulator, slot, endpoint or guest allocation starts.
The causal contract remains missing independently of this resource refusal;
another identical AoE II trace would not resolve it. No original assertion
or production file is edited, so no code build or new runtime test is claimed.

Ordinary selection/gathering, stock increase, an ordinary progress save and
current restore verification, and a new representative strict ten-guest-second
capsule remain unqualified. There are no new original endpoints, full-memory/
crossing comparisons or all-instance mutable-global comparisons to report.
The new nested perf entry is preparation-only; measurement loading refuses
it. No CPU claim or benchmark box exists: box ID/state/expiry/stop receipt
are all null. Ownership and the finite board watcher are released before
`result.json` is written last.
