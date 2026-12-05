# Total Annihilation strategic-order investigation, 2026-12-04

Evidence: `scratch/runs/20261204-ta-strategic-order/`. Guest input and
read-only inspection are Windows 98 emulator compatibility engineering for
the original game. No guest patch or cheat is used. This investigation starts
from the retained current checkpoint, not a replay of the opening.

## Correct memory and slot interpretation

The retained `20261204-ta-battlefield/patrol.wasnap` passes a full WASNAP
read: every payload is decompressed, its raw length and SHA-256 checked, and
the trailer is checked through exact EOF. Its SHA-256 is
`2091bfc3f708168b31757a5fbe5213c568e9d5a22a2a1354ff6a9ab9596d33e6`.
It names batch 7113, base module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
19 host parts, VFS version 2, and main/coop-1/coop-2 instances. The retained
base module and all three original media pins match.

The memory codec header says **131,072 pages of 4,096 bytes**, or exactly
**536,870,912 bytes (512 MiB)**. The actual batch-7113 payload stores 9,308
nonzero codec pages; its bitmap population and sparse body length agree.
These are not 64-KiB Wasm pages. The decoded memory is 8,192 Wasm pages, shared
by the three instances, so ordinary gameplay needs **one weighted emulator
slot**. The previous note's inference of two slots from a stored-page count
was conservative but incorrect. Its quoted 9,301 count is not the actual
batch-7113 MEMM header.

The saved GLOB has all 4,410 base mutable globals for each of three instances
(13,230 values). The snapshot twin adds the invariant run-depth global, for
4,411 mutable globals per actual runtime instance. A new strict WARP must
check all of these, full decoded memory, and crossings at both original
endpoints; the static inventory is not a replay or restore proof.

The exact saved fingerprint is `--app=total_annihilation_demo
--batch-size=20000 --repaint-every=20 --screen=640x480
--tick-ms-per-batch=16`. Container/module/settings checks do not replace the
ordinary loader's host-schema admission or a runtime restore proof.

## Frozen history and current qualification

The frozen parent corpus remains historical. Its 35 root files are inventoried
without changing any recipe, input, module, snapshot, focused assertion or
replay. The old batch-5000 module `c7d901a1…` and VFS version 1 remain offline;
no override or restore is attempted. The previous two-slot queue terminated
before guest/endpoint creation remains closed. This assignment uses a new
finite admission with decoded-byte weighting and an additive storage budget.

## Terminal resource blocker (2026-12-05 UTC)

This task's opening paragraph specifies a 4-GB floor, but its appended worker
rules explicitly require 6 GB. Clarification was requested; no answer arrived
during this task. The stricter 6,000,000,000-byte floor was retained, with an
additive 1,400,000,000-byte corpus-collector reserve, 400,000,000-byte peer
forecast and 100,000,000-byte ordinary-run forecast: **7,900,000,000 bytes**
required before acquiring any emulator slot or launching a guest. The latter
forecast does not authorize a WARP capture; that needs a separate capture
budget while preserving the same floor and reserves.

The new bounded admission ran from **00:07:44.690 to 00:17:45.450 UTC**,
December 5. All 120 samples were below that threshold: minimum
5,912,895,488 bytes, maximum 7,177,924,608 bytes, final 6,795,530,240 bytes.
It expired **REFUSED before guest creation**, without acquiring a slot,
starting native supervision, or creating an endpoint. This is a storage
admission blocker, not evidence of an emulator defect. The low global samples
occurred with this task allocating only small metadata and no guest/corpus
output. Other owners' unique files were not removed.

Consequently, no ordinary strategic action, continuing patrol/contact,
construction/resource consequence, current runtime restore, new progress
save, or current strict approximately-ten-guest-second WARP is established.
Only historical images were inspected. The run-local controller and strict
capture utilities were syntax-checked, **never executed**; their assertions
are not passing runtime evidence. Original focused assertions are preserved.
The current 7113 checkpoint and exact base module remain at their predecessor
locators, hash-verified and untouched, for a separately admitted continuation.

The separate entry
`scratch/perf-suite/total_annihilation_demo/strategic-order-20261204/suite/total_annihilation_demo/recipe.json`
is **game-preparation only**. Its loader accepts preparation and refuses
measurement; it supplies no fabricated snapshot/replay/guest-time hashes or
denominators. The frozen parent remains the historical strict 10,000-guest-ms
capsule. No CPU/FPS claim or benchmark box was made: box ID, state, expiry and
stop receipt are all null. All owned admission/watch processes are closed;
guest/native/child scopes, emulator slots and endpoints were never created.
