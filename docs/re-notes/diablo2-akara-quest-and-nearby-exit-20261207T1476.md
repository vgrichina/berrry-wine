# Diablo II: actual Akara selection and resumable introduction, 2026-12-07 1476

**Actual Akara selection is verified; quest acceptance and camp exit remain
unverified.** One restored original reaches her, verifies the native **AKARA**
hover name, and opens her introduction with ordinary left-button input. FIRST
now resumes at that meaningful interaction waypoint instead of replaying the
camp approach. The six reviewed-image ceiling arrives at the introduction,
before a Den objective or subsequent quest/menu/exit consequence can be reviewed.
No emulator defect is established. This is Windows 98 emulator compatibility
engineering; no guest patch, forced call, right-button input or Wine reference
was used.

Evidence: `scratch/runs/diablo2-akara-quest-and-nearby-exit-20261207T1476/`.
The [1408 route note](diablo2-encampment-onward-quest-and-earned-save-20261207T1408.md),
commit `232c674ec`, and [1304 save note](diablo2-earned-gameplay-snapshot-and-release-gates-20261207T1304.md),
commit `7745cee6c`, supplied the authenticated input and route guidance.

## Exact historical restore

Input remains 1304 BEST S3680, 19,013,250 bytes, SHA-256
`442ac8f4549bc1440e3ab31f6a3b01e2b0757a6e537af69debe56e0d94d3241b`,
at `scratch/runs/diablo2-earned-gameplay-snapshot-and-release-gates-20261207T1304/original/best.wasnap`.
Its actual `onRestored` check proves, after **all** host serializers and before
STEP, every byte of 536,870,912-byte memory including zero pages, all 4,415
globals in each of three exact instances, and all 19 host parts' complete
canonical JSON and every blob. Exactly 40 batches reach S3720. The negative
observer check rejects altered run-loop JSON despite nineteen equal digests.

Canonical module SHA-256:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
Actual compiled snapshot twin SHA-256:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Compilation base is `d796d3f55ed92693fa067d32f11d5785cfc0f0ac`;
runtime is exact published `c0bedd47b47124532680de0fa1498f315e87689b`.
The low resident published Git loader verifies all 6,154 source pins;
454 actual closure reads match the inventory. All 153 compiler inputs match,
and all 25 media files and retained input/module hashes match after closure.
Loader checks cover sync/callback/promise reads, wrong-hash/unpublished refusals
and a Worker with explicit empty environment and `execArgv`. There is no module
remint, media/source-tree copy, mutable fallback or foreign-WIP execution.
Separate HEAD changes do not establish equivalence to current CP932 HEAD.

## Observed interaction and sole new save

After Escape and native Cancel leave Warriv, Tab and the verified 1408 ground
route guide reach eastern camp. Current frames are inspected rather than
reusing stale NPC coordinates. At S4852 the actual purple-robed contact is near
`(475,315)`, different from 1408's final scene. The S4872 hover explicitly names
**AKARA**. A click at her current body produces an approach-only S5026 scene;
that result is not called selection or acceptance. A subsequent ordinary click
at the newly inspected body near `(244,225)` opens her introduction at S5130.
The speech discusses shelter, the Sisterhood's curse and its Citadel. It does
not display a Den objective. Image reviews retain each intended and actual
result separately.

FIRST is requested immediately after this verified new interaction waypoint:

| Save | Actual quiet batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `original/first.wasnap` | 5131 | 20,155,766 | `6e122969acb193a8e2ea366bc6c870f19376b35a32d663e1266ba1110b964826` |

One batch reaches the quiet save, then **exactly 40** reach S5171. The container
checksums, three sets of 4,415 globals and nineteen host chunks verify offline.
This is a selected-Akara introduction waypoint, **not an accepted-quest save**.
Independent native restoration of the new save remains OPEN: this task permits
one restored original, and no second original or fresh boot occurred. No BEST,
memory dump or WARP was produced.

Precise blocker:
`D2-AKARA-INTRO-OPEN-S5130-SIX-REVIEWED-PNG-LIMIT-20261207T1476`.
The sixth reviewed frame shows native introduction, with no remaining reviewed
frame for quest/menu acceptance or nearby camp exit. No camp exit, enemy,
damage or quest completion is claimed. A separately authorized continuation
should authenticate FIRST in the exact historical runtime, inspect the current
Akara introduction/menu, verify the Den objective and then inspect the nearby
exit. Closed endpoints must not be reused.

## Checks, limits and custody

The author control guard is initialized with a finite monotonic start before
the first command/STEP; positive, expired, null/nonfinite-start and backward-clock
cases pass before admission. This avoids Diablo1464's null-start failure.
The native input fixture passes 128 batches and normal QUIT; maintained name,
route, snapshot-codec, loader and finite-watchdog checks pass. An offline new-save
checker initially mistook the GLOB array for an object with a `values` field;
the failed checker/history are preserved, its corrected check passes, and no
runtime was retried. The copied preparation-history file is explicitly identified
as historical rather than a new task failure.

The sole original advances 1,491 of 1,800 batches in 35 STEP commands, uses
12 of 14 choices and 6 of 6 reviewed PNGs, and normally quits with native exit 0.
Queue and mouse mask are zero and all physical keys are released. All 32
non-hit-test dequeues match 32 dispatch tuples in order; nine additional
dequeues are hit tests. Two key pairs and nine mouse pairs balance.

Finite 900-second admission honors the latest live Heroes III pair without
preemption and acquires only slot3. It releases that slot on closure. Root,
keeper, independent finite watchdog, board watcher and native children join
their streams. The closure audit finds all 55 known PIDs nonrunning and all
34 gzip streams CRC-valid, complete and fsynced. This is sampled process
custody, not a complete kernel fork journal. Minimum observed free `/home`
space is 1,706,745,856 bytes, above the 1.5 GB floor. No foreign cleanup occurs.

No production code changed and no new locked full-build pass is claimed.
The unique per-app entry is preparation only, with CPU/FPS null. Current-main
A/C/R, independent restoration of the new save, input-bearing strict FULL WARP
and complete END, observed guest-time/presentation denominators, quiet repeated
V8/SpiderMonkey CPU receipts, browser/default-Worker input/audio, renderer parity,
broad correctness and packaging gates remain OPEN. No heavy capture, timed
benchmark, temporary box, deployment or spawned worker occurred. Box ID/state/
expiry/create/delete/stop receipt are all null. All foreign WIP and rejected
actions **and parts**, including LF20320 and Disciples1380 closeout, remain
untouched. This one-game process scope is closed.
