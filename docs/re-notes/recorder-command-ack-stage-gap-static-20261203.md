# Recorder command-to-ACK diagnostic gap, 2026-12-03

**The remaining seam is CLI invocation identity and lifecycle publication,
joined to the existing recorder descriptor before synchronous work begins.**
Recorder stages alone cannot say whether stdin delivered a command, its
handler ran, its step waiter resolved, or stdout accepted its reply. Add a
small host-only command journal and one independent reader; reuse the
recorder's existing stages. No recorder/scanner repair follows from this
finding. GTA2 ctl-10 admission, completion and END remain **UNKNOWN**.

This is Windows 98 emulator recording-tool reliability work. This assignment
only read source and prior notes and produced this proposal; no source/test
edits, tests, fixtures, build, guest execution, replay or timing occurred.
Evidence: `scratch/runs/20261203-recorder-command-ack-stage-gap-static/`.
`identity.json` pins the exact inputs at HEAD
`3a99ba01110e319b9fd1992f2b491614f35ffd82`; `relevant-source.diff` preserves
relevant working-tree changes against that Git baseline. Line numbers below
refer to these pinned read-time working files. The released three-file scanner
WIP was read and preserved, not adopted or edited. At final readback another
owner had changed record.js and scan-worker.js for bounded startup; review.json
discloses that drift. Git plus the retained diff recovers this review's earlier
bytes; this note does not review or qualify that later implementation.

## Actual path and the uncovered boundaries

| Source | What it establishes statically |
| --- | --- |
| [`test/control-session.js:113–158`](../../test/control-session.js#L113) | Client serializes an ID, installs its waiter/deadline, then writes stdin. Successful write callback is not server admission. |
| [`test/run.js:8726–8747`](../../test/run.js#L8726) | Readline parses a line and appends each item to `stdinCommands`. Actual handler invocation happens later in the serialized `.then`. `new Promise(r => r(handleControlCommand(one)))` catches synchronous throws and adopts returned promises. Neither queue entry nor handler entry has a receipt. |
| [`test/run.js:8371–8384`](../../test/run.js#L8371) | Handler admission wraps `executeControlCommand`; the native-observation mode has its own gate. WARP recording requires the cooperative path and rejects CLI observation/real Workers at lines 5581–5590. |
| [`test/run.js:8628–8645`](../../test/run.js#L8628) | Step validation precedes credits/wake; the executor synchronously installs `controlStepWaiter`, then returns its Promise. Waking schedules continuation; source does not establish a lost wake. The waiter currently carries counts/functions, no invocation ID. |
| [`test/run.js:8827–8853`](../../test/run.js#L8827), [`8944–8947`](../../test/run.js#L8944) | Snapshot hook, then recorder `mark`, then intervening host/service work precede `finishPreviousControlBatch`. Resolution is later than the preceding guest batch, and can be delayed by next-loop recorder work. |
| [`test/run.js:8083–8109`](../../test/run.js#L8083) | Count reaches zero, waiter is cleared and `resolve(value)` is called. This call does not prove execution of the Promise fulfillment callback that emits ACK. |
| [`test/run.js:8744–8747`](../../test/run.js#L8744) | Fulfillment/rejection serializes JSON and calls `process.stdout.write`. There is no write callback receipt. An exception in either response callback is outside the inner handler rejection handler. This identifies a distinct unobserved path, not an observed failure. |
| [`test/control-session.js:65–81`](../../test/control-session.js#L65) | Client parses `[ctl]`, enforces elapsed deadline, matches ID, deletes its pending entry and resolves/rejects. Late replies after terminal timeout do not restore success. |

Two different recording starts must remain explicit:

* WARP: [`test/run.js:5533–5580`](../../test/run.js#L5533) calls
  `tools/wasm-replay/record.js.create` during setup; it supplies no `progress`.
  The first native instance follows at line 5590. Loop-top `mark(1,batch,...)`
  activates SNAP at FROM in [`record.js:647–650`](../../tools/wasm-replay/record.js#L647),
  then does boundary work and possibly finish at lines 654–674. There is no
  WARP `action:'record'` start command. A step may drive that boundary, but
  startup/automatic boundaries can have no request owner.
* Video: [`test/run.js:8647–8682`](../../test/run.js#L8647) implements
  `action:'record', mode:'on'` using `new CliVideoRecorder`, then `summary()`.
  Its synchronous constructor includes `spawnSync(ffmpeg,['-version'])` in
  [`lib/cli-recorder.js:90–125`](../../lib/cli-recorder.js#L90).
  `record off` returns `finish().then(...)` at run.js:8655–8660.
  These are distinct from WARP and are not explanations for ctl-10's step.

The retained controller actually uses `startControlSession(args,
{ackTimeoutMs:180000})` in
`scratch/runs/20261203-gta2-presenting-driving-2708-capture/controlled.cjs:6`.
The [earlier diagnosis](gta2-2708-recording-ack-static-diagnosis-20261203.md)
already establishes ctl-9 success and no ctl-10 ACK/end proof. This task did
not reparse the WARP or reopen the failed endpoint.

## Smallest proposed implementation

Add a CLI-only helper/reader pair (proposed paths
`lib/cli-command-progress.js`, `lib/cli-command-progress-reader.cjs`) and hook
the exact CLI seams above. Enable recorder `progress:true` only with a new
explicit `--control-command-progress=PATH` option. Keep recorder/progress v1,
scanner protocol and controller ACK/deadline behavior unchanged. Expose one
structured-cloneable envelope containing the command SAB and the existing
recorder descriptor. Do not copy recorder stage machinery or use WARP output
as a diagnostic transport. Document the option in `docs/tracing.md` in that
future implementation task.

Finite IDs below are a **new command namespace**, not changes to recorder's
stage numbers. Events carry `enter`, `complete` or `throw` as appropriate;
point receipts have only `complete`. Each carries invocation, operation,
batch (or unknown), bounded status codes and a monotonic publication sequence.

| ID/name | Exact publication point and meaning |
| --- | --- |
| 1 `queued` | In readline's per-item loop, before appending `.then`; parsed item is queued, not semantically accepted. |
| 2 `dispatch` | Immediately before calling `handleControlCommand`; complete means its direct JS call returned a value/Promise, throw means synchronous exception. Neither means asynchronous success. |
| 3 `waiter-installed` | After assigning the step waiter; store this invocation token on that waiter. |
| 4 `recorder-create` | Around WARP `create`, owner 0 (setup); no internal recorder descriptor until it returns. |
| 5 `record-start` | Around actual `new CliVideoRecorder` only; subtype video. Constructor return does not include subsequent summary success. |
| 6 `recorder-boundary` | Around each existing WARP `mark` call; includes first SNAP and possible finish. This covers the WARP window-start call without guessing whether activation was reached. |
| 7 `waiter-resolve` | Before/after the actual `waiter.resolve` call in `finishPreviousControlBatch`, using its saved token, not a current global command. |
| 8 `waiter-reject` | Around actual reject calls at run.js:8612 and :8251, same token; no manufactured rejection on diagnostic shutdown. |
| 9 `result-settled` | First statement of the existing success/error ACK continuation; status fulfilled/rejected. This proves that continuation ran, including adopted asynchronous finish results. |
| 10 `response-encode` | Around constructing the exact existing `[ctl]` JSON line; throw leaves ACK absent. |
| 11 `ack-write` | Before/after the existing stdout.write; retain returned backpressure boolean separately. Return false is not failure or delivery. |
| 12 `ack-callback` | Optional write callback success/error receipt, closure-bound to invocation; success is stream write completion, never client parse/durable delivery. |
| 13 `scope-terminal` | Ordinary CLI/reader shutdown or caught response-path failure with bounded reason. Never synthesizes missing waiter/ACK stages. |

Keep the original Promise adoption and serialized command order. Observe and
rethrow response encode/write failures without introducing recovery, retries,
extra credits, flushes or a replacement ACK. For direct values and video-off
promises, `result-settled` is sufficient; do not invent a step waiter event.
If the video constructor returns but `summary()` throws, dispatch/result show
failure independently of record-start completion.

### Identity through Promise and loop boundaries

Use `(runNonce, invocationSequence)` as the internal key. A fresh nonce is
created once when enabling the diagnostic; invocation integers never wrap or
reuse. Store exact bounded wire ID plus an action enum in a first-admission
identity cell. Never use action name, batch, timestamp or wire ID alone as the
internal key: duplicate wire IDs are possible. Capture the token in stdin
dispatch/ACK closures, the step waiter and write callback explicitly. No
ambient variable left active across arbitrary `await` is sufficient.

For a step, maintain an explicit batch-owner token from consuming its credit
in `waitForControlBatch` through the following loop top and actual resolution.
All N steps retain that token. Clear it only after the final resolution call
returns; reject paths retire it too. Early setup, automatic running and
process-exit finish use owner 0. A boundary is attributed to the step driving
the batch, not to whichever stdin command most recently arrived. A separate
monotonic operation ID distinguishes repeated boundaries within one step.

Avoid changing every recorder event: publish a command **operation anchor**
before calling mark/instantiate/finish. It contains owner, unique operation ID,
kind, batch and recorder sequence
lower bound sampled before entry. Wrap all CLI entry sites: main and cooperative
instantiate (:5590/:6301), loop mark (:8849), and exit finish (:5584).
Nested anchors restore the parent with a fresh publication guard; never reuse
an old guard. Anchors must not span a host event-loop yield. This is caller
attribution, not proof every recorder event was caused by the command, nor a
new per-export instrumentation pass. Outside those explicit synchronous
operations, expose the pending step token separately as context and label
the recorder sample unjoined. This still distinguishes an unresolved step
with synchronous recorder work from a resolved waiter/ACK path; it does not
claim comprehensive per-call ownership for all batch service work. Extending
anchors to all synchronous batch segments is unnecessary for this minimum.

Reader algorithm: read validated anchor A, call existing `progress.read`, read
validated anchor B. Accept a current-stage join only if A/B have identical
nonexhausted publication guards, same operation, and the recorder stage's
entry sequence is greater than the anchor's lower bound. Otherwise report
`uncorrelated/replaced/pre-entry`; do not attach stale last-crossing slots to
this request. Complete/throw stores the ending recorder sequence for later
retained transitions strictly inside the operation's interval. Lost slots,
nested intervals or an uncertain bracket remain explicitly incomplete.
Scanner control is still a separate nontransactional sample. This wrapper
join needs no changes to `record.js`, `progress.js` or scanner WIP.

### Reader attachment and finite resources

Before WARP create or enabling stdin dispatch, start an independent Node
reader with the command SAB in workerData; await its explicit READY message
with a finite startup deadline (proposed 5 seconds). Only then enter create.
After create returns, send recorder.progress via structured clone, await a
second attached receipt **before instantiate, mark or guest work**. JSON cannot
transfer SABs. During create only its command anchor is readable. A startup
failure of the diagnostic prevents the opted-in run from starting, rather
than silently claiming coverage. A main-thread timer is adequate for this
asynchronous attachment deadline, not for observing later blocked work.

Reader owns a separate file, never stdout or the recorder fd. Proposed hard
limits: 128 command transitions, 32 lifetime admission cells, one operation
anchor; 64 bytes per slot, 16-byte header, 128 bytes per wire-ID cell =
**14,416 bytes** command shared storage, plus existing 6,304-byte recorder SAB
and existing descriptor/name tables. No payloads, expressions, paths, guest
memory or video data are recorded. Oversized/non-string IDs are explicitly
unjoinable; do not truncate/hash them and claim exact client correlation.
After the first 32 commands, suppress new identities and count suppression;
continue existing tracked completions, never recycle cells or block commands.
Each cell keeps milestone bits and latest status so ring eviction cannot
erase whether a tracked waiter/ACK milestone was observed.

Use atomic invalidate/fields/publish-last guards and one-pass before/after
validation as in [`progress.js:22–37,78–110`](../../tools/wasm-replay/progress.js#L22).
Expose overwritten, unavailable, suppressed and exhausted; saturate at
0x7ffffffe and invalidate ordering after exhaustion. Do not add writer waits,
timestamps or an unbounded async queue. Reader samples at most 10 times/second,
for at most 10 minutes, writing at most 512 KiB including terminal metadata;
reserve a final-record allowance. On file cap/read deadline, keep the last
snapshot and publish reader coverage-ended, stop sampling, close and join.
An external parent watchdog bounds reader/process teardown if main remains
blocked; main timers/exit handlers cannot guarantee a final dump after kill.
Missing samples after reader termination are unknown, not stalled-main proof.

Disabled must load neither helper nor reader, allocate no diagnostic SAB/token,
take no diagnostic clocks, attach no write callback, emit no new logs or files,
and preserve reply bytes, ordering and existing error/timeout semantics.
Reader errors after attachment become diagnostic-unavailable with a bounded
error counter; they cannot settle a waiter or change recording/ACK authority.

## Future regression matrix (specification only)

Use authored streams/promises and the production CLI seam, not retained runs.
The existing [`test/test-control-session.js`](../../test/test-control-session.js)
already provides fake streams/clock; extend without changing its deadline
contract. Add a focused command-journal test with these finite groups:

| Control | Required distinction |
| --- | --- |
| Parsed second command behind pending first; duplicate wire IDs | queued versus dispatch; distinct immutable tokens, no false ACK join |
| Sync record-start return/throw; summary throw; deferred finish resolve/reject | direct-call completion versus adopted result; failed command emits existing error response |
| One/N step boundaries, WARP FROM/TO, nested crossing, setup/exit owner 0 | owner survives loops; unique operations; pre-entry/previous crossing never joined |
| Waiter resolves but ACK continuation deliberately deferred; each real reject site | resolve-call receipt versus result-settled; rejection not success |
| JSON encode throw, write throw, false return, delayed/error callback | encode, write entry/return, callback separated; ACK callback is not client receipt |
| Independent reader READY before synthetic synchronous Atomics.wait | reader sees pending command plus current recorder stage while main event loop is blocked; finite external watchdog, no synthetic scanner repair |
| Ring/cell caps, concurrent replacement, sequence saturation, reader failure/cap/expiry | bounded loss, no identity reuse or completion invented; finite joins |
| Disabled/enabled byte comparison and client late-ACK/close behavior | unchanged WARP/reply/report bytes and absolute ACK deadline; no default helper/reader allocation |

Existing recorder stage tests in b201086d and exception review d79851ad
already cover recorder unwind/loss. Do not repeat their analysis or the
pre-control scanner bootstrap proposal f7620462. This addition observes the
caller seam; it neither adds scanner READY nor bounds a recorder scan.

An observed queued-without-dispatch narrows a future failure to command
serialization/admission; an active record anchor with joined stage narrows it
to that synchronous operation; waiter-resolve without result-settled separates
Promise continuation; result-settled/encode/write/callback separates response
emission. None alone proves why execution stopped, client receipt, END,
filesystem durability or guest/game success. No new runtime observation was
made here. No Boat box exists: ID/state/expiry/create/delete/stop receipt null.
Evidence is capped at 1 MB; hash readbacks and result.json seal follow note-only
publication. Disk-floor samples are discrete in this shared checkout.
