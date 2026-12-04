# Pharaoh Nubt food progression: interrupted current opening, 2026-12-04

Evidence: `scratch/runs/20261204-pharaoh-food-evolution/`.
This task implements and tests Windows 98 emulator compatibility. Ordinary
guest input was used only inside Pharaoh; no guest patches, memory/resource
edits, cheats, Wine reference, workers or public deployment were used.
The historical rejected GetCaps action remains closed and was not retried.

Food delivery and further housing evolution remain **unobserved**. The sole
authorized current opening ended before the city: the native supervisor
received **SIGTERM at 23:28:15 UTC**, before its deadline and without a disk
guard trigger. Its sender is unknown. This is an interrupted execution scope,
not evidence of an emulator defect or of a broken food economy. No production
change was justified. The closed scope was not restarted or contacted again.

## Inventory and restore decision

All **308 distinct original media paths** were present, hashed in place and
checked against manifest sizes. The executable SHA-256 remains
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.
No media were fetched or copied.

The genuine watered-housing capsule remains intact at
`scratch/perf-suite/pharaoh_demo/working-well-current/pharaoh_demo/`.
Its snapshot container passed chunk hashes during inventory. However, the
retained module layout stamp is `b4dcd0a277a29ac5`; the current production
host mirror requires `fdcc71c454050a29`. Its VFS HOST version is also 1,
whereas the current VFS part registers version 2. Restoration under the
current host would violate compatibility checks. No restore was attempted
and no admission override or historical-host substitution was used.

The current retained base module is **2,636,446 bytes**, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Its stamp matches the current mirror. Inventory Git HEAD was
`974d1273a6b8f29b5e11ed3366db8fed5f1b3e22`; the shared tree was dirty.
The module is retained as `current.wasm`, with Git binary/new-file patches
and runtime pins. This task did not build it and does not claim that inventory
HEAD alone reproduces its bytes. The CLI successfully instantiated it and
loaded the original guest DLLs. No tracked code was edited.

Postflight matched all 308 media pins, all 15 top-level frozen-capsule files
and the retained current module. One of 2,320 source/runtime pins changed:
peer-owned `tools/wasm-replay-profile.cjs`. Both hashes and the supplemental
Git diff are retained. Per-process require timestamps were not journaled;
the pins describe observed disk state, not exact load-time bytes for drifting
peers. That profiling helper was not invoked by this gameplay route.

## Actual opening and closure

A first immediate slot check exited **75** without spawning the game,
`leaked:false`. A distinct admission scope waited at most 120 seconds and
acquired weighted slot **3**. It allowed CLI 1,400 seconds, native 1,450
seconds, cleanup 1,460 seconds and enforced a sampled **6 GB** free-disk floor.
Pharaoh used default 512 MiB, one weighted slot, cooperative threads,
800×600, 100,000 blocks/batch and a deterministic 5 ms batch clock.

Personally reviewed captures:

- `01-title.png`: intro animation at batch 2,000, not a city or menu.
- `02-escape.png`: ordinary Leave the Kingdom dialog after Escape.

No was clicked at `(435,337)`, with separate DOWN/UP acknowledgements.
The last completed command acknowledged **batch 2,616**. The following
128-batch step has **unknown completion**. The requested later screenshot
does not exist. No housing, Well or food input executed in this opening.
The current task saved no new gameplay checkpoint.

The active native scope and outer tool both ended **143**; the supervisor
reports `terminated: "supervisor SIGTERM"` and `leaked:false`.
Both tracked driver/game PIDs and all supervisor-tracked PIDs were checked
absent after closure. Driver termination prevented a child close/EOF receipt;
actual guest exit status and both EOFs are **unknown**, not inferred from
PID absence. The selected slot's owning driver is absent. No claim is made
that other workers' slots are free. The minimum sampled disk free was
**7,013,011,456 bytes**. No benchmark box was created: box ID, state, expiry
and stop receipt are all null.

## Preserved gameplay performance and recovery

The frozen well capsule was not modified. A fresh read-only suite validation
reports **one validated measurement**. Its original strict SNAP/END/EOF,
full-memory and all-global replay proofs remain historical evidence, not
new executions in this task. Its ordinary Well at `(239,135)` and same-house
ground query `(208,180)` establish Large hut with 7 occupants requiring local
bazaar food; they establish no food delivery.

The preserved measurement covers batches **8,811–8,861**, exactly **10,000
guest milliseconds**, **22 presentation events**, module SHA-256
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`,
replay SHA-256
`6b966b2d24a512cd8e591798c43bcc9f1ad33f3c1ae7ab58e3e58c048e3fd41e`.
Its `recovery.json` binds original Git commit, patches, inputs and media;
use its matching historical host/module to recover that historical state.
Do not pass the old snapshot to today's host or rebuild its module from
unqualified current source.

A distinct current **preparation**, with an explicit execution blocker and
hash-bound historical recovery locator, lives at
`scratch/perf-suite/pharaoh_demo/food-evolution-20261204/pharaoh_demo/`.
It is not a new strict gameplay measurement. Existing recipes used by the
active corpus collector were preserved byte-for-byte. No CPU timing, FPS or
final performance numbers were measured on the busy ops box.
