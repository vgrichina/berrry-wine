# VLAN: Worker RPC per packet, net_wait parking, inbox wait (2026-12-09)

This note follows `vlan-arrival-wake-overhead-20261209.md`. That fix made a
parked scheduler wake when a packet arrives. Its measurements left three
costs unexplained:

- Worker mode cost 7.8 ms of Chrome USER CPU per packet; cooperative mode cost
  3.6 ms.
- Arrival→consume p95 was 3.08 ms in a hidden Worker tab against 0.22 ms in
  cooperative mode.
- Nothing measured a real game's latency.

All numbers below are counts (RPC round trips, slices, batches, guest ms),
not wall time. They were taken on a loaded laptop.

## 1. Every net import from a Worker was a blocking round trip (55d3ae0c6)

A guest thread in a Worker reaches `net_frame_peek`, `net_frame_commit` and
`net_frame_send` through `lib/guest-rpc.js`. Each call is a postMessage, a
page task and an `Atomics.wait`. That applies to every CreateThread thread,
and to the main thread in the browser's Threads mode.

`$vsock_pump` peeks the wire on every socket call and on every
Get/PeekMessage, so almost all of those round trips were for an empty inbox.

Census of the Blobby two-process DirectPlay match, game thread T1, taken with
`test/test-blobby-vlan.js` and `--threads --rpc-census`:

| seat | sync RPCs | peeks per frame received | commit RPCs per frame | sends |
|---|---|---|---|---|
| host, before | 163,130 | 14.0 (150,645 / 10,745) | 1 | sync |
| host, after | 8,521 | 1.01 (8,506 / ~8,411) | 0 | async, no wait |
| guest, before | 58,289 | 26.5 (45,798 / 1,725) | 1 | sync |
| guest, after | ~1,390 | 1.007 (1,368 / 1,359) | 0 | async, no wait |

The runs are bounded by wall time, so compare the ratios, not the totals.
Evidence is in `scratch/runs/20261209-vlanperf-blobby-census-{before,after}`.

How it works now:

- **Inbox depth in shared memory.** The page publishes the inbox depth in the
  published RPC block as `SLOT.NET_DEPTH` (words 59–62). It updates the depth
  from an arrival listener on the wire and after every consumption. A Worker
  that sees an empty inbox answers itself. It asks the page anyway every
  250 ms, which covers a wire that was swapped without a republish.
- **Deferred commits.** A consumption is counted in `NET_COMMITS`.
  `lib/host-imports.js` applies the owed commits before anything on the page
  reads the inbox again. No reader sees a consumed frame twice, whether it is
  the page's own instance, a sibling thread or the next Worker peek.
- **Wire swaps.** Commits counted against a replaced wire are discarded.
  `joinVlan` calls `broker.refreshNet()`.
- **Fire-and-forget sends.** Datagram (VLN DGRAM/ICMP) and DirectPlay frames
  are posted without waiting, because the guest never uses their send
  verdict. Stream frames still wait, since the send window depends on the
  verdict. A wire with no `addArrivalListener` keeps the old one-round-trip
  path.

Test: `test/test-vlan-worker-rpc.js`. It drives the real WAT Winsock through
the real broker (`test/vlan-node.js` `workerNet`) and counts round trips.

## 2. net_wait was retried by a timer or a spin (cd9f61725)

A blocking socket call parks with yield 8, and the host clears the yield and
re-enters the call.

**Worker mode, guest threads.**

- The page awaited `setTimeout(0)` before the next step whenever a thread
  had net-waited. In a hidden tab that is about 1 s per step, and no frame
  could cut it short.
- In free-run the parked thread re-dispatched itself at once. Each retry was
  a slice plus `clear_yield` plus `vlan_pump`: three Worker round trips per
  retry, for as long as the call blocked.
- `waitForWorkerSlice`'s idle timer was also about 1 s in a hidden tab, and
  arrivals could not wake it.

**Worker mode, guest main.** It was re-sliced immediately.

**Cooperative mode.** The step was rescheduled through the MessageChannel at
once. That is a full-CPU spin, and it returned before any guest thread got a
slice or anything was presented.

What happens now:

- `ThreadManager` sets `netWaitUntil = now + NET_WAIT_RETRY_MS` (4).
  `_workerSkipReason` returns `'net-wait'` until then, and `freeRunParkBound`
  is bounded by the same deadline.
- The wire arrival listener in `host.js` `joinVlan` (and in `test/run.js`)
  calls `netArrived()`. That clears the deadlines, free-run dispatches the
  released threads and ends any `waitForWorkerSlice`.
- A frame that lands during the slice leaves the thread runnable.
- The main thread in either mode parks for `NET_WAIT_PARK_MS` (4) instead,
  and arrivals cancel the park through `_wakeStep`.

The 4 ms interval only bounds wake sources that are not frames: the call's
own guest-clock timeout, and the pipe, menu and DDE waits that share yield 8.

Tests: `test-worker-thread-scheduler.js` (deadline, skip, arrival release,
in-slice arrival, idle-wait wake) and `test-vlan-arrival-wake.js`
(cooperative park and its cancellation).

No local real game exercises this path. Blobby's T1 shows `waitPolls=0`
because it polls DirectPlay and never blocks. The win is the hidden-tab and
blocked-recv case. It needs the quiet-box browser harness to put a number on
it (see below).

## 3. Inbox wait in a real game: `--vlan-latency`

`lib/vlan-wire.js` `attachLatencyProbe(wire, clock)` stamps each frame when
it lands and records the difference when the guest commits it. The stamps
use the receiver's own clocks (batches and guest ms), so the measure is
immune to load. Turn it on with `test/run.js --vlan-latency`.

Blobby match, CLI cooperative, `BLOBBY_{HOST,GUEST}_ARGS=--vlan-latency`:

| seat | frames | batches p50 / p95 / max | guest ms p50 / p95 / max |
|---|---|---|---|
| host | 10,550 | 16 / 28 / 29 | 17 / 28 / 266 |
| guest | 1,951 | 1 / 1 / 1 | 0 / 3 / 192 |

Evidence is in `scratch/runs/20261209-vlanperf-blobby-latency`.

**Why the host seat waits.** Only the DirectPlay pump thread drains DPL
frames (`$dpn_pumps_here`), and only when it calls into DirectPlay. Blobby's
host does that once per game frame. The wait is uniform over 0 to about 30
guest ms, which is the game's own poll cadence (about half a frame on
average) and not an emulator scheduling delay. A real Win98 machine queues
these frames in DirectPlay the same way.

In the CLI, frames also enter the inbox only on event-loop turns
(`--vlan-pump-every`, default 64 batches, or on a net_wait). That sets a
floor for the CLI measurement that the browser does not have.

## 4. Jazz Jackrabbit 2's 200 ms send pacing (38c329897): still needed

The stall is in the game's client record reader. During the connect phase it
parses one record per `recv` that returned data (see `jazz2-demo.md`). The
server makes two back-to-back `send()`s within one guest slice, so both
frames are on the wire before the client next reads. The arrival-wake fix
changes when the receiver wakes, not whether the two frames land together,
so it cannot fix the stall.

The pacing applies only to small TCP sends on port 10052, which is the join
and chat traffic. Gameplay is UDP and never held, so the pacing adds nothing
to in-game latency.

A principled replacement would be real Nagle for every app, ACK-clocked and
bypassed by `TCP_NODELAY` (`setsockopt` already sees the option at
`09d-winsock.wat` ~2915). The earlier notes record two failed attempts:

- a blanket 200 ms hold desynced LF2 and made SimCity 2000 Net lose its
  server;
- releasing the hold on the peer's reply left Jazz at 2/4 joins.

That replacement needs a quiet-box join series per app, so it is left open.

## 5. Copies and the star hop

**Copies per frame.**

- Send: one `slice()` out of guest memory. An async Worker send adds one
  structured clone, which is cheaper than the blocking round trip it
  replaces.
- Receive: one copy from the inbox into the guest buffer.
- `Wire.commit` is `Array.shift`. Inboxes are bounded at 512 datagrams, so
  that cost is small next to the RPCs removed above.

**Star hop.** Member→member frames are forwarded by `StarOwnerWire._route`
in the owner page's DataChannel `onmessage` task. They wait for the owner's
current step, not for the owner guest's poll. This was not changed.
Measuring it needs a three-seat browser room on the quiet box.

## Quiet-box confirmation (not run; wall time here is not evidence)

Rerun the harness from `vlan-arrival-wake-overhead-20261209.md` on the owned
quiet box at `cd9f61725` against its `d3a2c1bbc` baseline, using the same
modes: cooperative/worker × visible/hidden. Compare USER ms per packet and
arrival→consume p50/p95.

Expected, from the counts:

- worker visible and hidden: USER per packet down, because empty-peek and
  commit round trips are gone;
- worker hidden with a blocking-recv thread: arrival→consume falls from about
  1 s to milliseconds.

Also run the Blobby census on the box to confirm the ratios there:

```
BLOBBY_HOST_ARGS="--threads --rpc-census --vlan-latency" \
BLOBBY_GUEST_ARGS="--threads --rpc-census --vlan-latency" \
  timeout 500 node test/test-blobby-vlan.js
```

## Quiet-box timing (2026-12-10)

Run: `scratch/runs/20261210T0141Z-vlan-quietbox-ab-claude/`. Box
`bx_n7zs55xb` (ascii.dev, AMD EPYC, 4 vCPU, load ~0, one workload at a time),
headful Chrome 151.0.7922.108 on the box's display, Node 24.22.1.

Arms:

- **A** = `ee32596c7` (`55d3ae0c6~1`; contains `dd326e1a0`).
- **A2** = the same commit, separate tree, compiled again. The module is
  byte-identical to A's, so A2 measures run-to-run noise.
- **B** = `a226aa7ac` (origin/main; contains both fixes).

The harness is the Boat's from `vlan-arrival-wake-overhead-20261209.md`: two
real RTCPeerConnections in one page, the production WAT `recvfrom` fed by the
arm's own `net_frame_*` imports (and, in B, the shared-depth prelude), the real
Worker and GuestRpc broker, real visibility, and `/proc` USER summed over the
Chrome tree. Changes from the Boat run:

- each arm is served from its own checkout;
- one repetition per browser launch, and the arm order rotates per round;
- 200 packets per repetition at 20/s;
- 10 repetitions per arm per case (two passes of five rounds);
- a **poll** workload. The Worker guest calls a non-blocking `recvfrom` every
  2 ms (about 24 polls per packet), the way `$vsock_pump` peeks on every
  socket call and Get/PeekMessage. The one-shot workload consumes once per
  arrival, so it barely has empty peeks, which are what `55d3ae0c6` removes.

Medians over 10 repetitions (min–max). Arrival→consume is pooled over 2,000
samples.

| mode, consumer, tab | arm | Chrome USER ms/packet | renderer USER | arrival→consume p50 / p95 ms | RPC msgs/packet |
|---|---|---|---|---|---|
| cooperative, one-shot, visible | A | 2.60 (2.20–3.30) | 1.35 | 0.08 / 0.17 | 0 |
| | A2 | 2.45 (2.20–3.70) | 1.30 | 0.08 / 0.19 | 0 |
| | B | 2.50 (2.35–3.35) | 1.35 | 0.07 / 0.17 | 0 |
| cooperative, one-shot, hidden | A | 2.50 (2.10–3.05) | 1.25 | 0.07 / 0.17 | 0 |
| | A2 | 2.45 (2.00–3.10) | 1.25 | 0.07 / 0.17 | 0 |
| | B | 2.35 (2.15–2.90) | 1.20 | 0.07 / 0.16 | 0 |
| Worker, one-shot, visible | A | 2.95 (2.50–3.30) | 1.60 | 0.35 / 0.56 | 3.0 |
| | A2 | 3.10 (2.55–3.65) | 1.70 | 0.37 / 0.62 | 3.0 |
| | B | 2.80 (2.40–3.30) | 1.60 | 0.28 / 0.43 | 1.0 |
| Worker, one-shot, hidden | A | 2.80 (2.60–3.35) | 1.55 | 0.35 / 0.72 | 3.0 |
| | A2 | 2.90 (2.35–3.25) | 1.60 | 0.35 / 0.64 | 3.0 |
| | B | 2.70 (2.65–3.15) | 1.50 | 0.28 / 0.44 | 1.0 |
| Worker, poll 2 ms, visible | A | 4.30 (3.75–4.85) | 3.05 | 1.18 / 2.18 | 25.1 |
| | A2 | 4.30 (3.65–5.20) | 3.00 | 1.25 / 2.22 | 25.2 |
| | B | **3.15** (2.85–3.75) | 1.80 | 1.17 / 2.15 | 1.0 |
| Worker, poll 2 ms, hidden | A | 4.25 (3.80–5.30) | 2.95 | 1.19 / 2.20 | 25.1 |
| | A2 | 4.10 (3.65–5.05) | 2.95 | 1.20 / 2.19 | 25.1 |
| | B | **2.95** (2.60–3.45) | 1.70 | 1.23 / 2.10 | 1.0 |

What the table shows:

- **Worker poll: B costs 27% less CPU per packet visible and 31% less
  hidden.** The A/A2 noise band is 0% and 3.5%. RPCs fall from 25 to 1 per
  packet, and renderer USER from 3.0 to 1.8 ms. With the poller running and no
  packets, the tree idles at 50–60 ms/s on A and 20–25 ms/s on B. Latency
  does not change, because the 2 ms poll period bounds it.
- **Worker one-shot: B is faster.** The consume takes 1 RPC instead of 3,
  arrival→consume p50 drops from 0.35 to 0.28 ms, and p95 drops from 0.56 to
  0.43 ms visible and from 0.72 to 0.44 ms hidden (A2 0.64). CPU is 4–5%
  lower, which is inside the ±5% A/A2 band.
- **Cooperative: no change**, as expected. `55d3ae0c6` only changes the
  Worker path, and `cd9f61725` only changes cooperative mode on yield 8.
- **B is not slower than A beyond noise anywhere.** No fix was needed.
- **The d3a2c1bbc baseline did not reproduce.** That run had Worker-hidden
  at 7.8 vs cooperative 3.6 ms per packet, and a Worker-hidden p95 of 3.08 ms.
  On this box arm A gives 2.80 vs 2.50 and p95 0.72. The method differs (one
  launch per repetition, 200 packets, no 5 s idle before each repetition), and
  the cause was not established. Compare arms within one run, not across runs.

**Blocking recv (yield 8, `cd9f61725`): not measured.** No harness or test app
drives a blocking socket call:

- The microharness consumes through a non-blocking socket and has no guest run
  loop to yield from.
- Blobby polls DirectPlay (`waitPolls=0`).
- No corpus game is known to block in `recv`.

The fix's only evidence is still its unit tests
(`test-worker-thread-scheduler`, `test-vlan-arrival-wake`). Timing it needs a
guest that blocks in `recv`/`select`, for example a small Winsock test EXE.

**Blobby census on the box.** `test/test-blobby-vlan.js` ran with both seats
`--threads --rpc-census`, 5 A and 5 B runs in alternating order, plus one B run
with `--vlan-latency` (A predates the probe). All 11 runs passed 18/18 checks.

| | A (5 runs) | B (5 runs) |
|---|---|---|
| host T1 sync RPCs | 93,169–109,440 | 7,765–10,627 |
| host peeks per frame received | 8.6–10.4 | 1.01 |
| guest T1 sync RPCs | 41,685–57,278 | 1,424–1,819 |
| guest peeks per frame received | 21.7–24.0 | 1.00 |
| frames the host received per run, median | 9,447 | 9,470 |
| USER+SYS for the whole test, median | 205.5 s | 204.5 s |
| SYS | 12.2–13.7 s | 10.2–11.6 s |
| host T1 `guestMs` (thread census) | 69.8–70.1 s | 67.1–67.3 s |

- The ratios from the laptop census hold on the box.
- Total CPU is not a cost measure here. The match is wall-clock bound and the
  game paces itself with a GetTickCount spin, so both seats use a core each
  whatever the per-call cost. Only the mix moves: SYS falls about 16% (the
  `Atomics.wait` futexes) and USER rises by the same amount of spinning.
- Host T1's `guestMs` is about 2.8 s lower in B. That is consistent with A
  spending it blocked in ~100k RPC round trips (about 28 µs each), but this
  was not measured directly.

`--vlan-latency` on B in `--threads` mode:

- host seat: p50 1 batch / 20 guest ms, p95 1 batch / 43 guest ms;
- guest seat: p50 2 batches / 8 guest ms, p95 2 batches / 12 guest ms.

In batches the host waits 1 (p50) here, against 16 in section 3's run. That
is not a before/after: section 3 was cooperative CLI on the laptop. The
guest-ms wait is still the game's own DirectPlay poll cadence, as section 3
explains.
