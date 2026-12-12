# BG1 interactive demo: browser worker startup timeout, movement unverified

Run: `baldurs-gate1-default-browser-first-movement-runtime-fix-20261212T4364`.

The requested Candlekeep first movement is **unverified**. One fresh default browser launches registered `baldurs_gate_interactive_demo`, reaches a gray `Baldur's Gate` window, and closes after secondary guest Worker slot 1 fails its existing 20-second readiness deadline. No menu, character creation, Prologue, Candlekeep, or game input is credited. No emulator code changes or second original run are made because the authored controls do not establish a causal fix.

This is Win98 emulator compatibility engineering. Input preparation concerns guest API delivery only; there is no host user input capture. No new terms are accepted, media recovered, guest patch added, save imported, snapshot used, or runtime setting overridden.

## Fixture and registered bypasses

The selected candidate is `baldurs-gate-interactive-demo`, version 1.0.0, executable `test/binaries/candidates/baldurs-gate-interactive-demo/installed-extracted/MinimumData/BGDemo.exe`, SHA-256 `ed7f1efd9df8d9a62c1a32f2598e8cc19e5dc601689aeebb72a3bc835db343d9`. All 304 registered payload entries are present and unchanged after the run. This is the interactive BG1 preview, distinct from the rolling presentation, Chapters I–II build and BG2. The source remains the manifest's Forgotten Realms Archives Silver Edition BG demo ZIP from archive.org, SHA-1 `df6c2f77e4879bd25955a63d40e9b3a5bbc4c1b7`. No source package is downloaded or independently reauthenticated in this task.

**This is not unpatched-original acceptance.** Both existing byte-verified executable compatibility wait bypasses are preserved and logged before execution: `bgdemo-new-game-transition` at `0x0058c6d6` replaces `a1 f0 cb 89 00` with `e9 33 00 00 00`; `bgdemo-area-transition` at `0x005876d3` replaces `8b 15 f0 cb 89 00` with `e9 33 00 00 00 90`. They affect the loaded executable, not the original media file. No further guest modification is introduced.

## Preparation and observed failure

Node 24.22.1 runs the locked full build successfully, plus keyboard focus/held-state, batch clock, cooperative deadline clock, host terminal stop tests and `tools/check-load-pe-callers.js`. These are preparation results, not gameplay acceptance; `test/test-baldurs-gate-demos.js` is read for its fixture pins and documented route, not run as an additional original.

Before launch, authored browser checks exercise page/display capture without serializing renderer backing objects, unchanged viewport/focus/clock, balanced trusted mouse/key edges, release after a failed down delivery, refusal before stale endpoint contact, controller loading/readiness predicates, primary lease cancellation/deadline/disk checks, and exception collection. Each browser control holds weighted slot 2. Source/media HTTP preflight, required support aliases, range serving and unchanged default-viewport attachment also pass. The local controller permits observing initialization while requiring running guest memory before input.

The only original invocation is at 19:12:00 UTC on 2026-12-12. Its first window is created; live observations show the ordinary Worker backend, 512 MiB memory and repeated yield 15 with no trap. The window has no DirectDraw frame layer. Three guest thread creations are logged. Secondary Worker creation is observed at 19:12:05.089; it never reports ready. At 19:12:25.097 the actual scheduler logs `worker 1 did not become ready in 20s`. Worker termination is observed at 19:12:25.092, followed by a NetworkError naming the synchronous import of `dll-registry.js` at 19:12:25.103. That ordering does **not** establish a missing file as the cause: its preflight and first-Worker requests returned 200, and the error follows termination. The reason the secondary bootstrap failed to finish remains unknown.

The controller treats the worker error as terminal and closes the process scope. A later attempted read-only diagnostic refuses locally, before connecting to the closed endpoint. No primary SIGTERM is observed. No stale endpoint, blind input, retry, global watchdog change or frozen review action is used.

## Authored investigation and limits

An initial authored control mistakenly waits for a response to an unrecognized message. All nine cases time out because that message has no reply; this is an invalid readiness criterion and supplies no causal evidence. Its source and results are retained.

The corrected read-only `readExports` control makes three production-script Workers per variant, with request interception enabled, disabled and exactly restored. All nine respond after importing the actual production dependency graph. A module-transfer control also reaches the initialization handler in all nine cases, then intentionally incomplete signatures produce the expected TypeError; this proves imports completed, not successful initialization. Finally, a control supplying the real module, shared memory and actual generated import signatures receives **ready from all nine Workers**, including the exact reversion. No guest executable runs in these controls.

Thus neither interception removal nor immediate module transfer supplies a meaningful RED/GREEN/reversion fix. These controls do not reproduce the original's active guest/thread-spawn conditions. No production defect, API correction, DDraw correction or input correction is established, and the conditional post-fix original is not authorized by these results. The requested stationary-player/NPC comparison and single ground click remain unperformed.

## Identity, rendering and closure

The browser verifies module SHA-256 `f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5` (2,797,924 bytes). Preparation records initial HEAD `5a005efdd3ceefeec821a8231e5d4cc102b4eea9` plus the foreign WIP binary diff. All 2,183 selected tracked source pins, including 158 compiler inputs, subsequently match published `7e59bcf301c5ac6b4fa1fd801225b81653a19311` exactly. This includes the other worker's CompressedFileSize change; this task neither edits nor claims that fix. Actual served response pins match their preparation pins. The retained module and source/media recovery metadata identify what ran without copying a source tree or media bundle.

The fresh profile retains default DDraw/audio/threads/clock/CPU settings and is removed at close. The UI requests WebGL; Chrome reports ANGLE with Mesa llvmpipe. No guest DirectDraw presentation is established, so its eventual rendering path is unknown. No hardware GPU, FPS, performance or audio-quality claim is made.

Original native exit is 1, signal null, leaked false; the browser exits 0 with both output streams at EOF. The normal host stop path reports stopped, memory released and no pinned memory. The guest retirement result is null: complete nested guest/render endpoint acknowledgement remains unknown. The collector flushes all 12 observed records before browser close, with no flush exception, but complete cross-endpoint coverage is not claimed. Server/profile cleanup completes, all recorded native child PIDs are absent and owned locks are released. The original's sampled free-disk minimum is 3,851,767,808 bytes. No Boat box is created: ID, state, expiry, creation/deletion times and stop receipt are all null.

Only this note and its narrow index link are committed and published. Evidence, exact invocation/controller sources, logs, selected startup screenshots, binary diff, source/media/served pins, native receipts and publication identity remain in the ignored run folder; `result.json` is written last. CI status is reported separately in that folder and is not inferred from local checks.

## Active guest bootstrap investigation (4376)

Run: `bg1-worker-bootstrap-active-guest-cause-20261212T4376`. Root cause remains **UNKNOWN**; no scheduling/resource/readiness fix is established and no fresh original BG1 is run. Both registered hash-checked wait bypasses and the original source/media pins remain unchanged.

The retained chronology narrows the evidence gap. Secondary Worker creation is observed at 19:12:05.089; its script has a server finish record at .110, followed by versioned dependency finish records through `dll-loader.js` at .365. No secondary `dll-registry.js` finish record is retained. The HTTP observer recorded **finish only**, with no request-start, headers, cancellation, browser consumption or request-to-Worker IDs. Consequently neither a missing request nor a missing resource can be inferred. Its source URL is bound to the Worker error, but its request/response timing is not known. Primary-Worker/preflight successes do not fill that gap.

`WorkerLink.start` arms the existing 20-second timer after Worker construction and before posting init. The arm/post instants were not recorded. On timeout, rejection reaches spawn cleanup, which terminates the Worker before the scheduler logs the failed spawn. The retained order is secondary terminate at 19:12:25.092, failed-spawn log at .097, destroy at .102 and import NetworkError at .103. These are asynchronous collector observations, with page `browserTime` retained for local ordering. No secondary ready, script-entry, import-completion, init-receipt or instantiate execution event was retained. The posttermination NetworkError supplies no initial failure cause.

The production browser Worker now supports optional `startupStages=1` on its own URL, for example `lib/guest-worker.js?v=dev&startupStages=1`. Attach a Worker message listener before posting init and retain `t: 'startupStage'` along with host create/init-post/ready-receive/terminate events and HTTP request-start/finish/close IDs. Seven stages distinguish script entry, dependency-import entry/completion, init receipt, instantiate entry/completion and ready send. Records contain Worker execution time (`performance.timeOrigin + performance.now()`), source URL, sequence, and endpoint/slot after init. Compare execution and receipt timestamps to detect delivery delay. Records are capped at sixteen per Worker; default is off. The single batched versioned import, ready protocol and 20-second timeout are unchanged. The observer never awaits a reply, acquires a guest lock, retains guest memory or intercepts a proxy call. It does not identify individual import fetches: request lifecycle evidence remains necessary if import completion is absent.

One finite authored browser matrix exercises the real `GuestThreadHost`/`WorkerLink`, production Worker script and generated signatures, compiled production module and shared 512 MiB memory. An authored PE executes x86 counter increments, real USER32 `PostMessageA` thread-message posts, `OutputDebugStringA` through forwarded host proxy messages and KERNEL32 `Sleep(0)` yield boundaries, while the host schedules slices through a MessageChannel and starts a real TID 1 Worker. `Sleep(0)` sets the interpreter yield flag rather than a nonzero yield reason; each slice resumes immediately after that call. No arbitrary sleep simulates a cause, no game patch or API replacement is used.

All three cases reach secondary ready and actual thread initialization/execution: observation/interception ON, observation ON/interception OFF and observation OFF/interception ON. Each main executes 512 iterations, including 510 slices after secondary creation and before ready; each child increments its own counter once. Each main reports 3,584 asynchronous proxy calls and two synchronous calls. Observed create-to-ready intervals are approximately 224, 144 and 156 ms, diagnostic timestamps only, **not performance measurements**. The finite loop ends before imports complete in these cases; it does not reproduce BG1's sustained asset/music/render workload. Thus active x86 work alone in these conditions does not reproduce the original failure. No causal RED/GREEN/reversion or manager/network/resource attribution is claimed. The observation-off case is a diagnostic negative control, not exact-reversion proof of a runtime fix. Three generic page resource 404 console messages are retained; they did not prevent readiness and their requiredness is not inferred.

Node 24 locked full build passes. Eleven focused checks pass: the new startup-stage contract, bootstrap progress/retirement, Worker scheduler/imports, proxy import throws, slice retirement, forced retirement, retired-stack lease, real shared-memory sparse thread setup and LoadPE caller gate. The additional existing `test-worker-api-batching.js` fails its early exact-stat-shape assertion because actual stats include `waitMs: 0`; an in-memory exact HEAD Worker-source control fails identically before the test reads Worker source. This unrelated assertion is disclosed, not changed or counted as passing. No causal startup regression test is claimed; the new focused test verifies default silence, unchanged batched/versioned imports, failure boundary and bounded diagnostic messages.

The authored browser scope exits normally under native supervision with no leaks; server/profile close and all test scopes are retired. Source/module identities, the finite authored executable and recovery recipe, full request/response records, stages, focused-test logs, native receipts and publication identity remain in the ignored run folder. No Boat box is created (ID/state/expiry/create/delete/stop receipt all null). CI and original readiness-to-gameplay remain unverified. Further original execution requires a concrete tested runtime fix; these diagnostic results do not authorize a retry.

## One newly authorized original with startup stages (4388)

Run: `bg1-original-worker-startup-stage-cause-20261212T4388`. The owner separately
authorized one original to use the newly published optional observations. **That
run does not reproduce the earlier secondary-Worker stall. Its cause remains
UNKNOWN.** No core fix, causal RED/GREEN/reversion, additional guest patch or
second original is made. Readiness in this diagnostic is not evidence that the
observer fixed the earlier failure; the changed observation conditions and
uncontrolled shared-box workload preclude that inference.

The actual observer first passes a browser preflight using the production
`WorkerLink`, production Worker, generated signatures, compiled module and shared
512 MiB memory. It receives all seven contracted stages, in order:
`script-enter`, `imports-enter`, `imports-complete`, `init-received`,
`instantiate-enter`, `instantiate-complete`, `ready-send`, followed by real
`ready`. The compiled module is supplied by the page; this contract has no
separate Worker compilation stage. A deliberately missing authored import
records the import-entry boundary, HTTP 404, Worker error and rejected startup.
A silent authored Worker records the actual unchanged `WorkerLink` timeout at
20,000.93 ms, then normal retirement. These are observer controls, not causal
game regressions. All seven stages are also checked in the successful direct
transport control; the final preflight uses the original run's existing local
request interception policy.

Preparation mistakes are retained honestly: the first authored failure/timeout
routes omitted isolation headers and failed at COEP before the intended
boundaries; a second scope's single long CDP evaluation hit its own 20-second
protocol limit. The final controller starts that authored operation asynchronously
and polls completion, preserving every production deadline. Another preflight
refuses before browser creation when the concurrent SetFileTime worker changes
its owned filesystem source. Refreshed exact source pins and that foreign diff
are retained; no filesystem hunk is edited here. Neither these errors nor the
authored timeout consumes an original invocation.

The sole original launches at **19:43:56.452 UTC**. Worker identity 2, endpoint 2,
slot 1 is created at **19:44:01.349 UTC** and receives init immediately. It executes
import entry at .390, import completion at .852, init receipt at .874,
instantiate entry at .878, instantiate completion at .883, and ready send at .884.
The page receives ready at .896, approximately **547 ms after construction**.
Execution and page-receipt times are retained separately; the secondary's stage
delivery delays are approximately 11–16 ms. These are diagnostic timestamps,
not performance measurements.

All five observed guest Workers (slots 0–4) receive all seven stages and real
ready, each within 548 ms of construction. TIDs 1–4 receive the actual guest
thread initialization messages and report thread readiness. Each Worker's
unique script URL binds its construction, init, stages, ready and termination.
Server request IDs bind its script plus 21 imports using that exact URL and
the import requests' exact Worker Referer. Worker-specific CDP sessions retain
the import request URLs/IDs, start, response headers/status, completion and
failure events. All 110 bound script/import responses are HTTP 200; all 105
Worker-session import requests have responses and completion with no failure.
In particular slot 1's `dll-registry.js` import completes successfully before
`imports-complete`. No resource cause is inferred from server finish time or
from this healthy run.

There is **no predeadline stall to locate in this run**: the bounded observer's
five-second no-progress detector never fires. No Worker startup timeout,
Worker exception, page exception or posttermination import NetworkError is
observed. The observer stops after 55 seconds without sending game input.
Before stop the host is running, TIDs 1–4 are active and its 640×480 window has
a DirectDraw frame layer. The only screenshot is an early black startup
window; it does not prove a menu, gameplay, first movement or visible response.
All Worker terminations occur during the final normal stop, long after ready.
Thus the new evidence supplies a complete healthy startup sequence, but still
does not identify the stalled boundary in the earlier 4364 original. There is
no basis for a runtime repair or another original attempt in this task.

All **304 original media pins** and the complete registered app configuration
match 4364. Both existing byte-checked wait bypasses are logged, with no
additional patch: **this is not unpatched-original acceptance**. The ordinary
Worker backend, 512 MiB memory, clock/CPU/thread/audio defaults, default
viewport and existing 20-second readiness deadline remain unchanged. The
run-only observer appends `startupStages=1` plus a per-Worker observation ID;
the production batched/versioned imports remain unchanged. Its bounded event
listeners acquire no guest locks, read no private guest memory and do not
await, substitute ready or intercept guest proxy calls. Primary cancellation,
native parent death, controller deadline and disk pressure remain terminal;
incidental outer-ancestor/auxiliary-watcher failure alone is not a primary lease.

Node 24.18.1 locked full build and eleven focused Worker/thread/proxy/memory/
retirement checks, including `tools/check-load-pe-callers.js`, pass. No code
regression is claimed without a causal failure. All 225 successful actual
source/module response pins match their prepared runtime pins; module SHA-256
remains `f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5`.
The tested source is recorded as published base plus the exact concurrent
filesystem setter diff, with publication matching checked separately in the
evidence. This task does not claim that foreign API fix. Generic page HTTP 404
records (including unavailable stdole type libraries) and a page-script
`ERR_ABORTED` are retained; they do not prevent the observed Worker readiness.

The original controller/native scope and Chrome exit 0 without leaks; Chrome's
two output streams reach EOF. Normal host stop reports memory released and no
pinned memory. Nested retirement result and voice-count coverage remain unknown;
no complete cross-endpoint acknowledgement or audio-quality claim is made.
Profiles, server and owned emulator lock close; recorded native PIDs are absent.
No Boat box is created (ID/state/expiry/create/delete/stop receipt all null).
Only this append is published. Request/stage timelines, actual served hashes,
authored controls and their preparation failures, selected startup screenshot,
source recovery recipe, native receipts, publication/CI status and final
`result.json` remain in the ignored run folder. CI is not inferred from local
checks. No further original is authorized by this non-reproduction.

## Ordinary UI continuation interrupted by primary SIGTERM (4396)

Run: `baldurs-gate1-browser-candlekeep-first-movement-20261212T4396`.
The owner separately authorized one fresh original to resume the still unmet
character-creation → Candlekeep → first-movement goal. **The run reaches the
Single Player / New Game menu, then receives primary SIGTERM before character
creation is observed. Candlekeep and first movement remain unverified.** No
core change, new guest patch, causal fix or second original is made.

The controller reuses 4388's working server, launch sequence, local request
interception and bounded startup observer. Before the original, its authored
browser check receives all seven startup stages and real ready, observes the
deliberate missing-import failure and the unchanged production 20-second
timeout, and verifies capture, balanced trusted mouse/key edges, release and
local refusal before closed-endpoint contact. Startup-stage and 29-case launch
progress tests plus the LoadPE caller gate pass under Node 24.18.1. No maintained
code changes or new full-build result are claimed.

The sole original launches at **19:54:26.167 UTC** on 2026-12-12. All five guest
Workers receive all seven stages and real ready; slot 1 takes approximately
427 ms from construction to observed ready. These are diagnostic timestamps,
not performance measurements. Each Worker has 22 exact-URL/Referer-bound server
requests. No secondary startup timeout or predeadline stall is observed, so
the earlier startup cause remains unknown.

Reviewed captures show the animated cinematics, then the interactive-demo
Single Player menu after three balanced Escape gestures. One balanced click
opens the visible New Game / Load Game / Back menu. A second balanced click
targets New Game; the subsequent reviewed capture still shows that menu.
Browser trusted-event records and guest input logs retain the key and mouse
edges. No character panel is credited, and the menu observation alone does
not establish an API, DirectDraw or input defect. No further click, blind key
probe, world click, combat or deeper route follows. A later capture request
is refused locally because the process scope is already closed.

At **19:56:01.835 UTC**, actual native supervisor PID 2094522 records incoming
SIGTERM and propagates it to its original target group and tracked descendants.
The original controller also records SIGTERM. The sender is **UNKNOWN**:
Node exposes no sender siginfo, and the outgoing audit identifies only the
supervisor's subsequent propagation. The native deadline is 20:15:13.354 UTC;
its disk guard does not trigger (sampled minimum 3,717,390,336 bytes). Neither
an incidental ancestor nor an auxiliary watcher is used to revoke the lease.
Cancellation is propagated without detaching, ignoring signals, changing
watchdogs or retrying the original.

Native exit status is 143, leaked false. Chrome closes by SIGKILL with both
stdout and stderr at EOF. The attempted normal host stop fails because the
frame has detached; memory release, guest/render retirement acknowledgements,
voice coverage and complete collector coverage are **UNKNOWN**. No normal-stop
or successful memory-ACK claim is made. The server and fresh temporary profile
close, and all recorded native PIDs are absent. No Boat box is created: ID,
state, expiry, creation/deletion times and stop receipt are null.

All 304 original media pins and the complete registered app configuration
remain unchanged. **Both existing byte-verified executable compatibility wait
bypasses disclosed above are preserved; this is not unpatched-original
acceptance.** No additional bypass, save import, snapshot, terms acceptance,
media substitution or runtime flag override is introduced. Actual memory is
512 MiB with the ordinary Worker backend and default thread/clock/audio/CPU
settings. The UI requests WebGL and presents DirectDraw frames; this run does
not retain a GPU-context/fallback query, so the actual GPU/software path is
unknown. No hardware-GPU, FPS, performance or audio-quality result is claimed.

All 225 successful actual source/module response pins match preparation.
The retained module is unchanged SHA-256
`f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5`;
all 158 compiler input pins match before launch. The exact published source
base, relevant diff and response identities are retained; concurrent
FileTimeBias work is preserved and is not claimed as tested by this original.
Only this note append is published. Run-only driver sources, reviewed captures,
network/stage/input records, native signal receipts, recovery metadata and
publication/CI status remain in the ignored run folder, with `result.json`
written last. This interrupted run supplies no authorization for another
original and no causal basis for an emulator repair.
