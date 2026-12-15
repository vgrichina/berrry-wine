# OVERLAPPED event reference allocation (5888)

This is Windows 98 emulator game async-file/event compatibility work. No game
binary, host input capture, Wine reference, or security target was involved.

## Public failure and causal check

Run evidence: `scratch/runs/overlapped-event-handle-20261214T5888/` (ignored).
The authored PE creates two events consecutively, with no padding, and supplies
the second exact returned reference to pending ReadFile, CancelIo,
GetOverlappedResult and WaitForSingleObject. Before production edits, peer
`0xE0000` and target `0xE0001` produced target TIMEOUT (258), peer OBJECT_0 (0),
first assertion 19. Both observations are saved before either assertion. This
is a public behavioral mismatch, not an assertion that opaque handles must have
a particular number. The first runner also expected a debug marker suppressed
by quiet logging; its guest failure and cleanup remain retained separately.

The intentional WAT `hEvent & ~1` selected the neighbor because ThreadManager
issued an odd identity. The same issue existed in recycled and alias allocation,
and the standalone host allocator. The earlier padded 5860/5876 positives did
not exercise this collision.

Final positives cover main and actual public TID 2 in serial and parallel modes:
cancel and finish, exact event signaled, unrelated peer unchanged, payload,
real distinct OpenEvent/DuplicateHandle references, shared named state,
protection, close/double-close, replacement-slot identity and retired aliases.
`hEvent | 1` still selects the intended object. Three deliberately incorrect
semantic expectations (neighbor signaled, signal lost, stale alias usable) fail
at their named public assertions with ordinary finite cleanup.

`final2-exact-allocator-reversion` compiles the original allocator and alias
methods in memory without modifying production files. The **same final PE and
WASM** restore assertion 19, target 258 / peer 0. Typed-close and snapshot edits
remain enabled in this control. Thus the allocation changes are causal.

## Fix and identity boundaries

New sync references reserve both low bits. First-use slots 0..1023 use
`0xE0000 + slot*4`; the remaining slots, recycled slots and distinct aliases
use the existing high pool starting at `0x0E000000`. This preserves 4096 object
slots without crossing the thread base `0xE1000`. Exact maps still resolve
published references; I/O alone decodes its flag. Thread/file/process handle
classes are not renumbered. Native RPC already publishes and forwards the
manager's actual handle, as the real-TID tests exercise.

The high pool stops before `0x0F000000`, rather than wrapping into other classes
or resurrecting a retired identity. Typed CloseHandle classification uses the
saved allocation high-water mark and first-use bitmap. A first post-fix public
run exposed the old permissive unknown-file fallback accepting a closed sync
alias; that failure is retained in `green1`, and the classifier fixes it.
Protection and inheritance flags remain per reference, and named references
retain the original object's lifetime.

Snapshot parts explicitly migrate `threads` 1->2 and `process-references` 2->3.
An old odd reference cannot simultaneously retain its identity and represent an
I/O flag without ambiguity or guest-memory rewriting. Old schemas therefore
fail normal version admission before mutation; there is no new nonhermetic
refusal. New schemas retain counter, generation/first-use state, exact maps,
aliases and flags. Fresh codec restore tests prove live aliases, closed-source
retirement, replacement isolation and subsequent unique allocations. The
current 5876 fresh-process snapshot continuations also pass in both modes.

## Validation and limits

Node 24; locked full build and check-load-pe-callers. Focused checks pass for
pending I/O, synchronous overlapped reads, ordinary IOCP completion, standalone
handle flags, isolated manager named aliases, cross-process named authority,
name/API handling, native alias forwarding, snapshot I/O fill, codec, format,
and refusal allowlist. Current 5860 positives and 5876 save/fresh continuation
pass serial and parallel. The focused 5888 check fills all 4096 slots, checks
thread-range isolation, aliases/flags/retirement, restore and finite exhaustion.
No frozen 5348 multiple-wait function or fixture was edited or run. All 18 files
in the five retained Windows 98 oracle groups match the prior pins.

One existing concurrent-IOCP invocation was mistakenly admitted with weight 1
although it creates three WASM instances. It exited without leaks but is
**excluded from qualified proof**. A separate correctly weighted all-or-none
attempt returned WAIT 75 before guest admission. After another owner's recorded
scope release, one fresh correctly weighted three-slot run passed; its receipt
is retained separately. New public native scopes use weight 2; focused
single-instance checks use weight 1. No partial idle holds,
foreign process termination, deadline increases or stale endpoint retries.
Native receipts, both pipe EOFs, PID/start retirement, and observed actual
Worker exits plus terminate joins are retained for the public proof and
continuations. No remote box was created (ID/state/expiry/stop receipt null).

The existing ordinary IOCP test does not cover low-bit completion-port
notification suppression, so this task makes no new claim about that policy.
The [OVERLAPPED documentation](https://learn.microsoft.com/en-us/windows/win32/api/minwinbase/ns-minwinbase-overlapped)
specifies a valid CreateEvent reference;
[GetQueuedCompletionStatus](https://learn.microsoft.com/en-us/windows/desktop/api/ioapiset/nf-ioapiset-getqueuedcompletionstatus)
documents the low-bit port policy; the
[kernel handle alignment explanation](https://devblogs.microsoft.com/oldnewthing/20050121-00/?p=36633)
describes the modern kernel convention. These are not real Windows 98
measurements. The emulator's existing flag contract and its own valid returned
identity establish this defect; historical extensions would need an owner
Windows reference.

Build provenance is the shared physical tree, including pre-existing foreign
work. Its unrelated host-imports presenter hunk and callback review anchors
were preserved and excluded from this task's staged patch. No clean-module,
CI, performance, browser/game or Windows parity claim is made. Publication
status and the exact local commit are recorded in the ignored result receipt.

Recovery: rebuild with Node 24 and `flock /tmp/wine-build.lock bash tools/build.sh`,
then run `node test/test-overlapped-event-handle-5888.cjs --focused` and
`EVENT5888_EVIDENCE=<owned-directory> node test/test-overlapped-event-handle-5888.cjs`.
The runtime runner performs its own nonblocking resource admission and finite
native supervision. The retained input/module hashes and own diff accompany
the evidence; tests do not depend on retained run directories.
