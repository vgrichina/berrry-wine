# AoE1 completed Granary: food-delivery continuation, 2026-12-04

Food collection and delivery remain **unverified**. The completed Granary
checkpoint restored normally, but shared-disk pressure closed the ordinary
continuation during villager selection. A separate, materially changed perf
admission actually started the previously unrun source-seed policy, then also
closed on disk pressure. Neither closure demonstrates an emulator defect.
No maintained code change, guest patch, cheat or admission override was used.
Guest input serves Windows 98 game compatibility only.

Evidence: `scratch/runs/20261204-aoe1-granary-food-delivery/`.
The retained playable snapshot is the predecessor's `fresh/playable.wasnap`,
batch **2452**, SHA-256
`23e4fbb19a6171d30f54db1d9c6befb90b17e2a2f9fab979c2f312d1150279d6`.
Its exact base module remains
`scratch/runs/20261204-aoe1-bounded-granary/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Offline hashes match all **129 originals**. Matching execution settings were
retained; no current-build substitution was made.

## Ordinary continuation and causal boundary

The detached, file-stdio native scope checked all three global flock slots
with a finite **1200-second admission** inside a **3900-second native bound**.
It held no build lock. Admission succeeded on slot **3**. The CLI restored
all **19 parts and two instances** without override. Personally viewed
`01-restored.png` shows the selected **Hatti Granary 350/350**, food **300**,
wood **130**, matching the predecessor's completed state.

Ordinary mouse movement, down and up at **(350,220)** were queued to select
the nearby villager. Last confirmed batch was **2456**; the subsequent
four-batch step did not acknowledge. The disk guard fired at
**23:53:06.980 UTC**, sampled free space **5,992,390,656 bytes**, below its
**6,000,000,000-byte** threshold. Shutdown reached batch **2458**. CLI child
exit **0** and both EOFs were observed; the controller correctly reports
failure, native exit **1**, termination `disk low space`, `leaked:false`.
There was no food-target order, demonstrated carrying, delivery, stock
increase, or new playable checkpoint. That closed scope was never contacted
again or retried.

The assignment supplied a specific new-scope 4 GB operational floor with
1.4 GB corpus reserve, and repeated a stricter 6 GB actual-space requirement
later in the same request. This worker conservatively retained the stricter
6 GB guard. This explains the stop despite remaining above the 4 GB forecast
floor; it is a resource-policy boundary, not a game compatibility finding.

## Perf: incomplete, excluded prefix

The predecessor's two deliberately closed calibrations remain excluded and
were not retried. Its final seed policy had never run because a slot-2-only
240-second wait expired. This task materially corrected admission to the
all-slot bounded detached policy above and used the **completed 2452 state**.
The separate scope acquired slot **1** immediately. Its saved preflight
budget subtracted the **1.4 GB corpus reserve**, **200 MB own output** and
**200 MB peer allowance**, forecasting **4,264,283,648 bytes** remaining.
The stricter actual 6 GB guard remained enabled throughout.

The proposed calibration scans the source-derived 128 KiB seed, exact-module
host scratch/GPU regions, and future allocations proved by both mapping
endpoints. Only the predecessor's proven-empty MIDI stream-service scan is
bounded away; other import writers and pure probes retain full coverage.
Full memory, every crossing, and every mutable global of all instances at
both original endpoints are mandatory in the prepared strict oracle. This
policy is **not validated** by the partial capture.

The CLI restored 19 parts/two instances and emitted its initial JS boundary
at batch **2452**, guest clock **122550 ms**. Before a complete calibration,
the guard fired at **23:59:51.304 UTC**, free **5,996,019,712 bytes**. Native
exit **1**, `disk low space`; remaining leaf SIGKILL was recorded and
`leaked:false`. The persisted **58,720,256-byte** WARP prefix ends inside
initial SNAP page data, with **no durable MARK, crossing or END**. It was
never replayed. Full strict replay, source-seed coverage, endpoint checks,
and the requested **200-batch / 10000 ms** gameplay window remain unverified.

After all tracked processes were absent, the prefix was losslessly gzipped
to **19,587,241 bytes** with verified roundtrip and raw/compressed SHA-256
receipts. No unique input or original audio fixture was removed. Frozen
canonical recipes are preserved. The new nested entry under
`scratch/perf-suite/aoe1/granary-food-delivery-20261204/` is preparation only,
explicitly excluded from measurement and quiet-box queues.

All owned tracked PIDs are absent; no slots, endpoints or build locks remain.
No benchmark box was created: box ID, state, expiry and stop receipt are null.
There are no final CPU figures. Recovery, source pins, original command
journals, budget and native receipts are retained in the evidence directory.
