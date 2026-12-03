# Heroes III MIDI RPC lifecycle review — 2026-12-03

Owner task T-44b9e20f. Evidence: `scratch/runs/20261203-heroes3-midi-rpc-dedupe-lifecycle-review/`.
This is Windows API compatibility engineering for the emulator. No guest,
game, browser, historical capsule, replay or benchmark was executed.

## Finding and correction

Timestamp equality does **not** prove that `midi_stream_service` is redundant.
The Worker memo introduced by `b772f81aefd42409ec6e9006849e39fa34b1b035`
suppresses observable work and can suppress errors. The narrow correction
removes that memo while preserving the dedicated blocking MIDI route and its
window-rectangle cache exception. It does not change the host service budget,
MIDI scheduling, RPC protocol, WAT import signature or error transport.

Three production-code witnesses discriminate the bug:

- `createAudioHost` accepts an authored header containing 129 zero-delta NOP
  events. Its first service at 100 advances 128 events and leaves flags 18
  (`PREPARED|INQUEUE`). Before correction, the second Worker call at 100 is
  dropped: position stays 128 and flags stay 18. A direct host call at 100
  advances the last event and returns the header with flags 3 (`PREPARED|DONE`).
  After correction, the second Worker call itself completes that work.
- A host import that throws, or a transport `post` that throws, is invoked
  twice at 200. Before correction only the first call throws; the second
  returns normally without trying. The memo was assigned **before** the
  request completed. After correction both attempts throw. Normal emulator
  execution stops on an import throw; the witness establishes the wrapper's
  failure semantics if a caller catches it, not a claim that H3 recovers.
- Two import factories share one production host table and RPC memory. A
  service at 400 finds no new work; the sibling factory then opens, prepares,
  queues and starts a zero-delta stream at 400 through the broker. The first
  factory's second service at 400 leaves that new header at flags 18 before
  correction. It completes to flags 3 after correction. Sibling generic
  imports do not invalidate the first factory's memo.

Only production functions are loaded. The controls supply fake scalar clocks,
RPC delivery, memory and event data; they contain no copy of service or broker
implementation. The maintained `test/test-guest-rpc-midi-service.js` retains
these regressions and rectangle-cache checks. Scratch controls also exercise
manual broker Promise completion/rejection without creating a Worker.

## Source-backed lifecycle analysis

| Boundary | Original behavior and compatibility consequence |
| --- | --- |
| Same clock value, no intervening generic call | Memo is one unsigned `now` per `createWorkerImports` closure, initially -1. Equality skips the entire RPC, including pending async-log flush, render publication fence and host error path. This is safe only when *all* those omitted effects are already redundant. Time equality alone does not establish that. |
| Bounded host service | `_midiService` iterates all running devices, up to 128 loop iterations **per device per invocation**. An event or header completion consumes an iteration. A future deadline breaks early. A second same-time invocation can consume more due events/headers even with no mutation between calls. It does not simply reproduce the first result. |
| Empty/paused/future-only stream | An empty device table or a fully serviced unchanged table has no additional MIDI event work at the same time. A paused stream is skipped. These are potential elisions, but the void Worker response carries no idle/completed-generation certificate. Keeping the last time is insufficient to identify them. |
| Header completion | Host service changes `pos`, `pending`, `due`, fractional remainder, tempo, queue membership, `_midiPending`, header flags and notification queues. Completion delivery may still await a callback pump. A clock timestamp says nothing about either queue's completion. |
| Different times | 100→101→100 calls all reach the original broker. Coercion is unsigned DWORD; -1 equals `0xffffffff`. No elapsed-time threshold is used. A full clock wrap to the remembered value also compares equal unless something invalidates it. |
| Distinct clocks/instances | No module-global timestamp or process-wide coalescing exists. Separate import factories have separate memos, including factories sharing a memory/broker. Two logical clock domains fed through one factory have no domain key. Browser clocks are published through slot 0; `advanceGuestTime` and `publish` do not explicitly invalidate the MIDI memo. |
| Distinct streams | There is no stream handle argument: service scans the entire table for the calling slot. A generic blocking MIDI mutation clears the calling factory's memo. Another factory or host-side mutation does not clear it. Browser mode uses one host table for slots; CLI may resolve distinct per-slot tables. A shared table can gain same-time work without the cached caller observing a generic import. |
| Other imports | Only the final generic blocking wrapper resets the original memo. Specialized paths return earlier; neither published GEN changes nor input/rectangle cache refresh resets it. There is no general “every blocking call” guarantee. MIDI open/header/property/control/reset take the generic route, so same-factory guest mutations normally invalidate it. |
| Throws and rejection | Host throws become `STATUS_ERR` and a Worker error naming the import; the original stack stays on the broker side. `post` failure resets the control word to IDLE and rethrows. A rejected Promise responds with `STATUS_ERR` before calling `onError`. Original memo assignment precedes all these outcomes, so it cannot mean successful completion. |
| Pending service | Broker `pending` prevents duplicate service of a slot while a returned Promise is unsettled. It is per-slot pending-request protection, not successful-call coalescing. A real Worker remains in its existing synchronous wait; no next guest instruction runs before response. The production MIDI service is synchronous today. Promise tests cover broker response status only, not a real asynchronous Worker wait. |
| Stop/reset/close | `_midiDrain` detaches the old queue, clears running/deadline/remainder/pause state and completes old buffers; close removes the handle first. These generic imports invalidate the original caller's memo, but there is no queue-generation binding. Stop/requeue in another caller or externally is not covered. |
| Worker/session restart | Memo is not serialized and has no explicit reset API. `guest-worker.js` handles `init` by constructing fresh imports; a fresh factory starts cold. `guest-thread-host.js` retirement clears MIDI registrations, rejects pending command promises and terminates the owning Worker; `host.js` drops guest/runtime references after retirement. Reusing an old factory across a broker/session replacement retained the old memo. No reuse certificate existed. |

After correction, each invoked MIDI service reaches the existing synchronous
broker, with unsigned clock normalization and a void JS return (`undefined`).
Host writes and completion enqueuing precede guest continuation. Throws remain
throws; the change adds no swallowed error or recovery policy. Pending/Promise
settlement and worker retirement machinery remain unchanged. The rectangle
exception still avoids invalidating cached geometry merely for MIDI service:
this service queues notifications rather than invoking a guest function
callback inline or changing window geometry. Ordinary generic calls and GEN
changes retain their existing rectangle invalidation.

The generic Promise response closure itself has no endpoint-generation or
teardown check: it writes back to its captured slot when settled. This review
does not qualify late asynchronous completion after endpoint retirement or
slot reuse. Production MIDI service returns synchronously, so that is a
boundary for a future asynchronous MIDI implementation, rather than a
demonstrated current MIDI failure requiring a general RPC redesign here.

The WAT `handle_timeGetTime` comment also calls service idempotent while
describing its separate spin-park policy. This review demonstrates that the
comment is too broad. That WAT scheduling policy is outside the narrow JS
repair and was not changed or qualified here.

## Validation and limits

Source pins record before/read/after hashes and relevant binary Git diffs,
including foreign uncommitted `host-audio.js` changes. Initial exploratory
reads preceded those pins and are disclosed. The original commit and its test
were read directly from Git; no historical source was restored or executed.
The host service at the original commit also has the 128-iteration bound;
the false idempotence premise predates today's unrelated audio working edits.
The original test used a recording no-op service, so it established suppression
and rectangle retention but could not establish MIDI idempotence or failures.

Validation outcomes, exact commands, final source pins, patch hashes and the
published commit are in the run's `result.json`. No source-tree copy, game
media, approximate 648a6b87c module or historical capsule was prepared.
The amended maintained MIDI test fails on the unchanged memo implementation
and passes all six groups after correction. The separate scratch controls
record all three defects before and after the edit, plus successful Promise
completion and rejected-Promise status propagation at the manual broker
boundary. Existing import-throw checks and 21 error-observer groups pass.
The full ordinary `bash tools/build.sh` passes under the held flock; its log
is `full-build.log`. Code edits, checks, build and publication use one continuous
normal `wine-build.lock` lease after the preceding worker's explicit release.

Same-build browser timing remains **UNKNOWN**. No FPS, ms/step, throughput,
wait-share, audibility, actual H3 MIDI usage or gameplay result is inferred
from authored controls or RPC counts. Removing unsafe coalescing can increase
RPC traffic; its browser impact needs a separately authorized same-build
investigation. The original commit's laptop smoke figures are historical
claims, not evidence for the current source or this correction. The missing
standard-data `stdole32.tlb` fixture and existing exact laptop sync request were
left alone; no game retry or recovery search was attempted.
