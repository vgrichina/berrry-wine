# Thief II exploration admission, 2026-12-05

Evidence: `scratch/runs/20261205-thief2-exploration/`. This task concerns
ordinary game controls inside the Windows 98 emulator for compatibility
engineering. **No new gameplay consequence, save, normal restore or strict
capsule was achieved.** The causal blocker is storage admission before guest
launch, not a demonstrated game or emulator defect.

## Retained recovery checked offline

The December 4 objective run published in `d6519fe92` remains the current
mission state: dark torch, Water Arrow ammo 8, no further objective complete.
Its `saved-dark-torch.png` was personally reviewed again: the rooftop arch,
dark wall torch, stone ledge and opposite lit windows are visible. This is a
historical image, not a new exploration capture. No reachable door or loot
target was identified from it.

The maintained WASNAP reader decoded and checked all container chunk hashes
and trailer. `representative.wasnap` is batch **6154**, 27,000,905 bytes,
SHA-256 `31a78dcc5dc09366fd71502c452f755ed45101bce65ccc03648abe2e25883ae1`.
META retains all 19 host parts and three cooperative instances, VFS version 2.
The memory header is **131,072 × 4,096 = 536,870,912 bytes**, exactly 512 MiB;
21,143 is the nonzero codec-page count, not the linear-memory allocation.
An eventual ordinary runtime therefore requires one weighted emulator slot.
No slot was acquired here.

The retained base module remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
the exact prepared twin is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The authentic `mission-quick.sav` is still 2,329,731 bytes, SHA-256
`9e9dc17505376d53cec4d50ab0408882137226a3af52ac0eebf24bbdf226b05d`.
All 40 original mounted media files match the producer inventory. Of 2,029
producer source pins, 2,028 match; only `tools/wasm-replay-profile.cjs` differs.
That profiling helper was not executed. This is an offline inventory, not
an exact runtime restore or source equivalence claim.

The prior recovery recipe retains the execution fingerprint: 100,000-block
batches, explicit 200 ms/batch, entropy 3446, 640×480 software renderer and
the original save-VFS path/suffix. A future authorized restore must preserve
that fingerprint and retained module, protect the predecessor's evidence
from export writes, and verify relevant runtime pins before launch. The
authentic save also permits ordinary Load Game recovery independently; that
UI reload remains untested. No opening was replayed.

## Resource admission and strict capture status

Offline samples were **6,056,955,904** and **6,082,191,360** available bytes
on `/home`. The latest task requires the actual free-space floor of 6 GB,
the 1.4 GB corpus reserve, and peer/own forecast before allocations. A modest
ordinary scope forecast of 150 MB plus 300 MB peer writes requires
**7,850,000,000 bytes** available. The deficit in these samples is
1,767,808,640–1,793,044,096 bytes. No owned disposable large artifacts existed
in this new task, and no peer or frozen artifacts were deleted or recompressed.

The new strict recording would additionally need a defensible capture budget;
even a provisional 1 GB own reserve raises admission to **8.7 GB**, and is
not a proven upper bound. The previous two-batch partial already occupied
92,274,688 raw bytes. No new interval was selected or started without new
gameplay and an actual storage budget. Both the closed 6154..6156 partial
calibration/no-END scope and never-started 6154..6204 scope remain untouched.
No failed prefix was replayed, no strict checks weakened, and no new replay
hash, endpoints, crossings or guest-time/presentation denominator exists.

The new nested entry at
`scratch/perf-suite/thief2_demo/exploration-20261205/thief2_demo/` is explicitly
`game-preparation`; maintained measurement loading must refuse it. Full memory,
crossings and all mutable globals at both original endpoints for every actual
instance remain requirements for a future strict capsule. No CPU, FPS or
quiet-host result is claimed.

No emulator code changed or compatibility fix was justified. No game process,
native supervisor, control endpoint, benchmark box or worker was launched.
Box ID/state/expiry/stop receipt are all null. The worker releases its paths
after publishing this precise admission blocker; retained gameplay progress
and prior restore admission remain historical evidence only.
