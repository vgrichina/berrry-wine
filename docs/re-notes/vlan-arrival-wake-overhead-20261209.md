# VLAN arrival wake and browser overhead — 2026-12-09

Run: `scratch/runs/vlan-packet-arrival-wake-and-overhead-20261209T2412/`.
Owner Telegram 1014 asked whether virtual LAN adds lag beyond x86 execution.
This is Windows 98 emulator/Winsock compatibility work; the virtual room does
not expose guest sockets to the host LAN.

## Change

`dd326e1a0` adds a scheduling subscription to `Wire`, separate from its
`onDeliver` diagnostic hook and `onFrame` star-router hook. Queued packets and
synthetic peer-GONE frames notify every attached host. Each `WineAssembly`
unsubscribes on rejoin and stop; loopback, RTC and star endpoint close clear
subscriptions. Invalid addresses are checked before changing the current
attachment.

Arrival cancels an existing delayed step through `_wakeStep`. A single-use
pending-arrival flag also prevents a worker slice's tail from installing a new
park after a packet arrived during that slice. It does not enter guest code
from the delivery callback, create another concurrent worker slice, or unfreeze
agent stepping. Idle parks remain intact when nothing arrives. Jazz2's
game-specific 200ms pacing, stream reliability and datagram queue bounds are
unchanged.

The source-pinned deterministic fixture reproduces **49ms → 0ms** with a
packet arriving 1ms into a 50ms park, including the in-flight worker ordering.
That is simulated-clock evidence, not browser RTT or a CPU measurement.

## Browser measurement method

One owned quiet box, `bx_gtbshc77` (`wine-bench-vlan2412-202612090937`), AMD EPYC,
four exposed cores. Headful Google Chrome 151.0.7922.108 (V8 15.1.206.16), Puppeteer 25.7.0,
Node 24.22.1. Source/module/harness hashes and the actual hardware report are
retained in the run. The canonical module was rebuilt under the build lock
after publishing/merging main; both control and candidate use that same module.
The control loads the initial-main host/wire/RTC/star sources from Git; the
candidate loads the published wake fix. The only WASM differences from the
initial checkout are intervening main changes, common to both sides.

Two real RTCPeerConnections, in one page on one box, use an ordered reliable
DataChannel with no STUN/TURN configuration. Bare 32-byte echo RTT runs without
the emulator scheduler or WASM in the echo path. It is an actual browser
DataChannel RTT on a local path, **not Internet, cross-device or TURN RTT**.

The arrival test sends a 32-byte payload in a 60-byte VLN datagram frame over
that channel. It arms the real host scheduler in a no-timer GetMessage-shaped
50ms park, waits at least 2ms in the Node driver, then sends. Consumption calls
the production WASM Winsock `recvfrom` test export and validates every sequence
number and byte count. The three network host-import definitions are extracted
verbatim from `lib/host-imports.js`, with tracing off. Worker mode uses a real
dedicated Worker and the production GuestRpc imports/broker, with the three
network signatures. No x86 game executes; this isolates the compatibility API
and host wake path from x86 execution, but does not prove a full game's frame
or lockstep latency. A separate WAT regression proves actual WSAAsyncSelect
GetMessage pending-message/FD_ACCEPT and FD_READ re-enabling behavior.

Foreground/background are actual `document.visibilityState` values, obtained
by bringing this page or a cover tab to the front. Puppeteer's three background
throttling-disabling flags are removed. No document visibility property is
overridden. The sender targets 20 request/consume cycles per second; a slow
baseline consumes before the next request, so hidden timer throttling can
reduce the achieved rate. Raw samples retain send, arrival, wake and consume
timestamps; the report gives actual sample counts and achieved rates.
The arrival timestamp is the existing `Wire.onDeliver` diagnostic boundary,
after enqueue and the arrival notification. Dispatch/decoding and the small
amount of synchronous notification work before that hook are excluded; the
separate echo RTT includes channel delivery. Wake means entry to the scheduled
step; consumption means return from successful WAT `recvfrom`.

USER CPU is `/proc/PID/stat` utime summed over the owned Chrome process tree;
renderer USER and SYS are also retained. Five repetitions use 100 received
packets each in front, 50 each hidden. The 100Hz accounting clock has 10ms
resolution per process counter. CPU includes WebRTC, the network API, scheduler,
CDP-driven fixture work and browser background work; it excludes the Node driver
and x86 execution. It is a contextual browser cost per received packet, not an
isolated `net_frame_peek` cost or an emulator/game CPU percentage. Five-second
idle controls are retained separately; their CPU is not subtracted. These are
not WARP/interpreter optimization benchmarks, and no FPS improvement is claimed.

## Results

All eight timed cases completed, native exit 0, null signal and no tracked
process leaks. Each row has 100 separate bare-RTT samples; consumption has
500 samples in front (5 × 100) and 250 hidden (5 × 50). Values below are
nearest-rank p50 / p95 in milliseconds. Control and candidate are sequential
on one quiet box, not randomized; no confidence interval is claimed.

| Version | Scheduler | Visibility | Bare RTT p50 / p95 | Arrival → wake p50 / p95 | Arrival → WAT consume p50 / p95 |
| --- | --- | --- | ---: | ---: | ---: |
| before | cooperative | visible | 1.23 / 1.99 | 46.10 / 46.94 | 46.20 / 47.02 |
| before | cooperative | hidden | 1.07 / 1.92 | 992.46 / 994.15 | 992.54 / 994.21 |
| before | worker | visible | 1.45 / 3.49 | 45.13 / 46.11 | 45.88 / 46.89 |
| before | worker | hidden | 0.99 / 1.74 | 992.15 / 993.79 | 992.82 / 994.41 |
| after | cooperative | visible | 0.88 / 1.32 | 0.05 / 0.12 | 0.11 / 0.22 |
| after | cooperative | hidden | 1.67 / 3.53 | 0.04 / 0.13 | 0.10 / 0.22 |
| after | worker | visible | 1.10 / 2.05 | 0.05 / 0.15 | 0.46 / 1.00 |
| after | worker | hidden | 0.87 / 1.44 | 0.06 / 0.24 | 0.75 / 3.08 |

CPU below uses the actual middle receipt of five, sorted by Chrome USER per
received packet. Renderer USER comes from that same receipt. These totals
include the fixture work described above and are not an isolated host-import
cost. Achieved rate is the median of five repetitions; hidden control and
candidate rates differ because the control waits on the throttled park. That
prevents a matched-throughput background CPU improvement claim.

| Version | Scheduler | Visibility | Chrome USER ms/packet | Renderer USER ms/packet | Received packets/s |
| --- | --- | --- | ---: | ---: | ---: |
| before | cooperative | visible | 5.50 | 3.20 | 18.30 |
| before | cooperative | hidden | 6.80 | 4.60 | 1.00 |
| before | worker | visible | 5.80 | 3.50 | 18.47 |
| before | worker | hidden | 7.80 | 5.00 | 1.00 |
| after | cooperative | visible | 3.60 | 1.90 | 19.88 |
| after | cooperative | hidden | 3.60 | 2.00 | 19.88 |
| after | worker | visible | 4.20 | 2.50 | 19.88 |
| after | worker | hidden | 7.80 | 4.40 | 19.79 |

Every CPU receipt retained its observed process identities; none lost a
process during its accounting interval. The raw per-process USER/SYS ticks,
all five packet receipts and idle controls are retained. Across the 40
five-second idle controls, total Chrome USER ranged from 0.00 to 39.90 ms/s;
no idle subtraction is applied.

The confirmed additional delay is the parked scheduler waiting after the
packet is already queued. This fix removes that named wait in the tested
conditions. It does not establish Internet or TURN RTT, a full original-game
lockstep latency, or isolated per-import CPU. Those need an instrumented
cross-device/game run or a dedicated low-overhead CPU harness, respectively.
Full distributions (including p99 and maxima), actual rates and source pins
are in the run’s summary.json; individual timestamps and CPU receipts are in
browser-results.json.

## Validation and operational limits

The required `test-browser-park-sleep`, `test-browser-step-scheduler`,
`test-vlan-rtc`, `test-vlan-star` and `test-vlan-getmessage-wake` pass.
`test-vlan-arrival-wake` additionally covers timer cancellation, in-flight
worker arrival, GONE, diagnostic exceptions, rejoin, invalid rejoin, shared
instances, stop, all endpoint close paths, frozen mode, routing and dropped
datagrams. `test-host-stop-terminal` and the snapshot refusal allowlist pass.
Locked builds passed before commit and after merging/publishing main.

The optional `test-worker-thread-scheduler` passed its nested scheduler case
but failed its worker retry-protocol fixture; this task did not establish the
cause. **Correction to
dd326e1a0's commit message:** this optional test did not pass. The separate
worker-address VM fixture lacks `RenderWorker`; the Liquid War loopback test
cannot load the absent `test/binaries/candidates/liquid-war/LW5/lwwinsrv.exe`.
Neither fixture produced a game compatibility result.

The first build was blocked by 21 dormant, untracked callback-review overlays
left from older source work. Tracked reviews alone matched current source
apart from the new host hash. Those overlays retain their exact bytes in place
under `.inactive-vlan2412` names; the inventory records original paths and
SHA-256. No tracked review or gate was disabled. The new host lifetime review
and snapshot wiring classification are committed with the fix.

Early remote attempts are retained as failures, not qualifying measurements:
one supervision packaging attempt lacked `cli-child-observation`; one browser
setup lacked tweetnacl; a stale-module diagnostic completed one foreground
case before its mixed-version fixture failed cleanup; and an initial worker
smoke used graphics signatures without the required graphics transport. Their
process scopes closed and were not reused. The corrected current-module smoke
passed all eight cases with native exit 0, null signal and no tracked leaks.

All browser work uses the owned quiet box, finite native supervision and an
independent box watchdog. No game binaries or complete repository are copied;
temporary transfers contain only the required runtime/harness inputs. Git,
owned patches, input hashes and the retained tested module provide recovery.

The eleven final evidence files were retrieved, SHA/byte verified and fsynced
before removing the remote task runtime and temporary source transfers.
`bx_gtbshc77` is **archived**: stop `stop_93e3f21b042527dc` completed at
2026-12-09T10:10:23.179Z, unforced, before its 11:37:36.777Z expiry. The
independent watchdog is disarmed after this verified closure. No box was
deleted; archived is the permitted normal end state. The other worker's box
was not touched. `recover-inputs.cjs --verify` confirms all 18 runtime inputs
can be recovered exactly from Git, the retained module and run harness.
