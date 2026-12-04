# AoE1 Homelands: completed Granary, 2026-12-04

The ordinary Homelands Granary is complete: the selected **Hatti Granary**
shows **350/350 HP** and its finished model at **batch 2386**. It remains
350/350 at **2451**. The pre-order checkpoint was restored using its exact
retained module, then the same ordinary placement was reconstructed. No guest
patch, cheat, forced call, admission override or maintained code change was used.
Guest controls serve only Windows 98 emulator game compatibility.

Evidence: `scratch/runs/20261204-aoe1-granary-completion-2323/`. Personally
viewed captures include the restored Build menu, the placed foundation,
**87% / 308 of 350 HP at 2066**, the completed building at 2386, and the
persistent finished building at 2451. The earlier order's 250-to-130 wood
cost and Builder panel are documented in the
[predecessor](aoe1-bounded-granary-20261204.md).

## Restore and ordinary continuation

Offline container/hash validation passed for predecessor `world.wasnap`
SHA-256 `101ea936cffa4505fc952d33f67d6a46eac99f8c0bcf9d0e5dcb7dac6f5a7830`,
batch **1641**, and exact module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The five execution fingerprint settings and all 19 saved part versions match;
all **129 registered original files** match their predecessor pins.
Ordinary restore admitted all 19 parts without an override. The restored
Build-menu PNG is byte-identical to the predecessor's captured tooltip PNG
(SHA-256 `74ddb4ea1bb130c6421fec6ddc50bed89fe837e145c7c3837116d030f5`).
The reconstructed foundation at batch **1737** is also byte-identical to the
predecessor foundation PNG (SHA-256
`daeb006e286593b443c0dde71dc207b4a5a3da84ed6d94efc55941d7da6a67ec`).
This is actual restore/pixel evidence, not a full A/C/R VERIFY claim.

The first restored scope closed after an **external SIGTERM to the native
supervisor**, sender unknown: last ACK 1754, shutdown 1756. Its 1450-second
deadline had not expired and disk minimum was 7,043,121,152 bytes; no disk
trigger fired. CLI exit 0/both EOFs, native signal SIGTERM, `leaked:false`.
Nothing contacted that scope again.

A fresh scope isolated the possible enclosing-session lifetime with a
separate process group and file stdio, while retaining native supervision,
slot locking and the 6 GB free-disk guard. The original controller used
**8-batch chunks**, **10-second request ACK bounds**, and **300-second fixed
advance budgets**, under an **1850-second native total bound**. This changes
the failed predecessor's 640-batch/120-second scope materially. Both
320-batch advances completed with exact ACKs; no successful ACK renewed its
stage allowance. Original controller and control-session tests pass. No
controller defect was demonstrated, so maintained code and tests were unchanged.

## Saved playable state

Fresh scope snapshots: `fresh/placed.wasnap` at **1738**,
`fresh/completed.wasnap` at **2387**, and `fresh/playable.wasnap` at **2452**.
All save statuses acknowledged `done:true`, without refusal. The selected
finished Granary persisted for 65 batches between observed captures. The game
acknowledged ordinary quit, then exited **0 with both EOFs**; the controller
reported `failed:false`. Native resource closure and replay-capsule outcome
are recorded in the final evidence JSON.

Use the predecessor's retained `current.wasm` and `command.json` execution
settings with `--snapshot-load` for these saves; do not substitute the current
build. `RECOVERY.md`, original source patches and actual loaded-source pins
preserve the mixed shared-tree provenance. This is not a clean-HEAD build
qualification. No final CPU performance number was measured on the busy ops box.

A separate ordinary restore of `fresh/playable.wasnap` admitted all 19 parts
at batch **2452**, with no guest batch advanced. Its original 800×600
DirectDraw surface capture was personally viewed: selected Hatti Granary
**350/350**, wood **130**, food **300**. This capture uses the surface's
native dimensions; control captures above use the 640×480 host viewport.
The exit-image path is not a pixel-equivalence comparison across those two
capture methods.

## Perf capture outcome: preparation only

No complete gameplay WARP was obtained. The truthful preparation entry is
`scratch/perf-suite/aoe1/granary-completion-20261204/suite/aoe1/recipe.json`;
its loader validates one preparation, and measurement loading refuses it.
`capture-entry.json` and `quiet-batch-queue.json` beside that suite record
**EXCLUDED / not queued**, with replay hash and measured CPU fields null.

Two one-batch calibrations from the actual placed snapshot at **1738**
were deliberately closed by the author after more than 120 seconds without
a retired calibration batch. The second bounded **only** MIDI stream-service
import scans to zero chunks using the existing CLI options, after offline
original audio HOST data established empty MIDI devices, headers and pending
maps. Other writers and pure probes retained full scans. This did not resolve
the startup cost: the flushed prefix still ended inside the initial SNAP,
with no complete crossing or MARK visible. That observation does not identify
a defective emulator API or prove which scanner phase consumed the time.
Both incomplete prefixes are excluded and were never replayed or admitted.
Their supervisors received author SIGTERM and swept the remaining leaf with
SIGKILL; both report `leaked:false`.

A final, materially different capture was prepared using the documented
128 KiB export seed, module-derived host scratch/GPU ranges, future allocation
endpoint coverage, full non-MIDI writer scans, and an unchanged strict FULL
memory/crossing/all-global oracle. **It never ran**: its finite **240-second**
slot-2 wait ended **exit 75** at **23:45:06 UTC**. All three global slots were
also observed occupied during the wait. There was no admission override,
unchanged retry or final performance measurement. This is the precise final
capture boundary, not a game compatibility failure or a validated seed policy.

Closed prefixes are losslessly gzip-compressed, with raw/compressed hashes
and verified roundtrip receipts. The planned 64 MiB segment compressor's
closed/current-segment behavior passed a synthetic check; it was not exercised
on a complete gameplay recording. Recovery instructions preserve these limits.
The worker created no benchmark box: ID, state, expiry and stop receipt are null.
