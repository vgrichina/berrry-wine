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
