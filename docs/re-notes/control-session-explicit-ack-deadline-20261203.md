# Explicit stdin-client ACK deadline — 2026-12-03

Run: `20261203-control-session-explicit-ack-deadline`. This is a shared host-client change for future independently authorized Wine Assembly emulator correctness routes. No game, WASM execution, browser, closed-route contact/retry, timing measurement or guest semantics change was performed. The two closed failures discussed in [the static diagnosis](route-advance-ack-deadline-static-20261202.md) remain caller-side fixed-30-second expiries during incomplete advances; neither a CLI ACK bug nor a guest failure was established.

## API

```js
const session = startControlSession(args, { ackTimeoutMs: 60000 });
```

`ackTimeoutMs` is an optional positive finite JavaScript number in milliseconds, captured and validated synchronously **before spawn**. Zero, negative, nonfinite and nonnumber values throw `TypeError` without spawning. Omission or `undefined` retains the existing no-client-deadline behavior. There is no environment setting, per-send override or automatic allowance increase. Existing IDs, NDJSON framing, matching reply routing, `send`, `step(n)` and `quit` return contracts remain intact. This option is separate from step guest-tick cadence and HTTP transport behavior.

Each request's allowance starts immediately before its stdin write, after payload serialization, and covers write completion/backpressure, queue/admission, all command work and matching-reply delivery. A monotonic elapsed clock governs the total allowance. Logs, unrelated IDs, partial lines and progress never reset it. A matching reply processed at or after the deadline also expires even if the event-loop timer callback was delayed. Node's maximum timer delay is handled in bounded chunks against the original elapsed allowance, rather than overflowing into a 1 ms timeout. Timers depend on the caller's event loop and cannot preempt synchronous work.

Expiry rejects the request with its ID, command, configured millisecond deadline and **completion UNKNOWN**. It latches the session's terminal error, rejects/removes every pending request, clears their timers, and refuses future sends without writing. Late replies, write callbacks, subsequent errors and exit code 0 cannot convert the expired request into success or retry it. Successful replies, remote errors, serialization/write failures, stdin/spawn errors and actual process close leave no corresponding pending timers. Expiry itself neither signals the child nor ends stdin, cancels guest work, fabricates an ACK or resolves `exited`.

Callers still predeclare and own an independent finite native lifetime and cleanup reserve, CLI limits, termination policy, and actual child close/stdio EOF collection. Select the ACK allowance before launch within that budget; do not extend or retry an expired request. A quit queued behind a stalled step cannot preempt that step. After terminal expiry, `quit()` sends no command and still waits for actual close; its returned exit code describes process closure, not ACK or guest success. Do not rely on `quit()` to bound cleanup. The `exited` promise continues to resolve on child `close`, after output drainage, independently of request failure.

## Validation and evidence

The focused command is `node test/test-control-session.js`. Its authored streams and fake monotonic clock cover invalid-before-spawn configuration, captured configuration, successful matching and fragmented replies, malformed/unmatched lines, total expiry with write completion outstanding, progress without rearm, pending teardown, late replies, terminal future-send refusal, delayed timer dispatch, timer-limit chunking, remote/serialization/write/stdin/spawn failures, exit-0 unanswered rejection and unchanged default behavior. Existing synthetic JavaScript children cover framing, IDs, signal/spawn/exit handling and final stdout drainage, with an additional configured successful child. No tracked test reads retained run evidence.

Both active route owners explicitly released before shared edits; `wine-build.lock` was then acquired and held through focused checks, the full ordinary `bash tools/build.sh`, and the own-path commit. Focused tests and the final full ordinary build passed. The first build failed because the timeout-literal gate misclassified the fake-clock timer-overflow fixture as a real test lifetime; naming the Node timer-limit arithmetic clarified that fixture without changing the real 10-second test guard. The failed build log is retained.

Evidence in the named ignored run directory retains logs, base/committed Git identities, relevant dirty/owned patches and hashes; `result.json` is written last. Evidence stays below 10 MB and free `/home` space above 6 GB. No box was created: box ID/state/expiry/create/delete/stop receipt are all null. No workers or additional acceptance task were used.
