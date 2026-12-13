# SimGolf Worker startup investigation — 2026-12-13 (4864)

The upstream startup stall remains unidentified. No production correction was
justified, and no original was launched. The conditional terrain/tee route was
not entered. Evidence: `scratch/runs/simgolf-worker-startup-cause-20261213T4864/`.

This is Windows98 game compatibility work inside the WebAssembly emulator.
4856's terminated original scope was never restarted or contacted. No original
private RAM, stack, opcode, disassembly, assets, input or terrain was inspected.
EA/local-only restrictions, pending Reference4614 and frozen rejection paths
remain unchanged. Other workers' source and tests were untouched.

The audit reviewed published `6f5c3fce4`, 4856's events/served/server/Worker-source,
pins, browser controller, selector, original helpers and stop receipt. The actual
readiness implementation is `lib/guest-thread-host.js:WorkerLink.start`;
`lib/guest-threads.js` does not exist. The Worker, host, browser shell and index
source bytes still matched 4856's served `41ff2191` during the audit. Recreating
4856's transformed Worker from its helper matched the retained served hash.
The canonical retained module SHA-256 is
`4d4741d7441ebf0e319ebcee79125e03350ee5b811cd25ac8e0c2b00120987b6`.

The 676-byte `ne-load-error.js` helper is present in `served.json` with SHA-256
`c4ef6991b40b903833dedbf8fff5d214b882b194dbbca7eb9259dd1c67b800fa`.
That sole serve is index45, before Worker source index156. The Worker startup
sequence records thirteen subsequent dependency serves, ending with
`dll-registry.js` at index169; no second helper serve follows. These rows are
written before `writeHead`/`end` and lack request, finish and abort timestamps.
They establish neither a missing file/404 nor successful Worker delivery.
Optional build-info, bundle, icon and TLB lookup 404s do not establish this fault.

At 07:44:58.998Z the original reported the 20-second readiness timeout and
cooperative fallback; at 07:44:59.011Z it reported the helper importScripts
NetworkError. The production host awaits startup-owner retirement before
fallback. There is no retained Worker termination timestamp, request trace or
startup-stage trace to determine the original cause. During the preceding
19.5 seconds, 372 retained controller/page startup polls have at most 63 ms
between delivery timestamps. A continuous 20-second polling event-loop block
is inconsistent with those receipts; intermittent contention and network or
interception stalls remain possible. The later explicit primary SIGTERM at
07:45:39.838Z closed that failed scope and remains separately recorded.

Four finite authored browser scopes used the actual 4856 server factory,
Git-pinned bootstrap, transformed Worker helper and bounded initial-render
observer, with the original-denying explicit authored selector. Browser launch
retained default viewport null, ordinary Worker/512 MiB/audio/clock/CPU/mapping
and run VFS. Each authored PE load used `checkLoadPeEntry`. Added observations
record server request/status/finish/close times, browser and Worker network
requests/responses/errors, Worker creation/termination/destruction, existing
opt-in startup stages, guest PID/TID/endpoint and native Chrome/controller PIDs.
No raw process graph, per-triangle stream or terminal observer was used.

Three ordinary controls passed without startup faults: script-entry to ready
was 218.59, 128.46 and 86.66 ms. Each reached guest PID1000, real TID1, slot0,
endpoint1, observed 240,000 nonblack computed stores, three cache copies and
converted public green `[0,255,0,255]`. Both page and Worker helper requests
completed HTTP200. The preloader observer remained bounded and error-free;
no original media was fetched.

One explicitly injected negative withheld only the second helper request's
Puppeteer interception continuation. The server still records the first
676-byte helper serve, but receives no second request. The unchanged production
20-second timeout then calls Worker termination, produces network
`ERR_ABORTED`/`canceled:true`, reports the same helper importScripts NetworkError
14.145 ms after termination, and falls back with endpoint null. Normal Stop
then releases memory. This reproduces the specific timeout/termination/error
ordering and shows that cancellation can produce the reported NetworkError.
It does **not** show that 4856 lost an interception continuation, nor justify
removing interception, increasing a deadline or changing the Worker importer.
No natural RED or causal production RED/GREEN/reversion exists.

The exact remaining startup boundary is the historical Worker's second helper
request: browser issuance → Fetch pause/continue → network delivery → server
receive. 4856 lacks receipts there. The reason for that missing delivery must
be isolated in an authored failure before making a root correction or using
the conditional fresh-original authorization. Initial GL stores → RGB555 cache
copy/invalidation/selection → chosen-DIB conversion → public presentation and
the first tee remain unobserved by this task.

All four supervised scopes exited0 without signal, fatal error or leaked
processes. Stop acknowledged memory release without pins; each Chrome exited0
with stdout/stderr EOF, each server closed and each owned disk-backed profile
was removed. All 113 recorded runtime PIDs were absent on final verification.
Render/audio-specific acknowledgements and separate native-stream EOF receipts
are unavailable, rather than inferred from memory release. The Node24
`check-load-pe-callers` gate passed. No tracked code changed, no fresh locked
full-build claim is made, and CI is unverified. No Boat box was created:
ID/state/expiry/create/delete/stop receipt are all null.
