# Red Alert 95 refinery continuation: storage admission blocker

Run `scratch/runs/20261205-ra95-refinery-income/` verified the retained powered
Allied base offline, but **did not launch a guest**. No refinery was selected,
built or placed; no harvester delivery, credit increase, convoy clearance or
new mission consequence is claimed. No new gameplay capsule exists.

The intended ordinary guest input and read-only inspection were Windows 98
emulator compatibility engineering for the original game. No guest patches,
cheats, Wine reference runs, production changes, workers or benchmark boxes
were used. The opening and the closed moving-squad recording were not replayed.

## Verified recovery

The preceding run `20261204-ra95-mission-progress`, published in
`b247c9b7915d69a55689e431c8108f26d89e6f0d`, retains the recovery files:

| Item | Offline verification |
|---|---|
| `powered-base.wasnap` | Batch **5247**, SHA-256 `5f9ff31e0a7447733dd38155ad594f2926a0453eff23e979e25d9d578d71f5b4`; container/chunk verification passed |
| `base.wasm` | SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`, equal to snapshot META module identity |
| `base.snapshot.wasm` | SHA-256 `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`; distinct compiled snapshot twin |
| Media | Executable, manifest and all eight manifest companions: **10** recorded files, sizes and SHA-256 values all match |
| Memory | **131072 × 4096 = 536870912 bytes**, exactly 512 MiB; 8320 nonzero codec pages do not determine the decoded size |
| Host/instances | META lists **19 parts and two cooperative instances**; one weighted emulator slot would suffice |

`offline.json` retains the computed inventory. `recovery-recipe.json` names
the original recovery paths, exact execution arguments and source recovery
patches without copying media, modules or a source tree. Use the retained
base module, registered original media, `--clock=batch`,
`--tick-ms-per-batch=33`, `--batch-size=100000`, and normal snapshot admission.
Do not override module, region, VFS or execution fingerprints.

The **preceding run**, not this one, restored all 19 parts/two instances and
advanced to 5311, matching the original PNG byte for byte (228321 bytes,
SHA-256 `e6eabef105f8589a3b91e429a79b6535cba435f4e3e12da6e679ffbb920170f4`).
Its 5700-credit powered base remains the latest recovery checkpoint. This
task created no new save and performed no new runtime restore. The retained
5311 image was inspected read-only; there is no fresh guest image from which
to claim a newly reviewed input coordinate. A continuation must use the
displayed 640×480 coordinates, without the obsolete y-minus-40 mapping.

## Precise admission blocker

The task specified a new 4 GB operational planning floor, but also ended with
an explicit 6 GB actual-free requirement. Clarification was requested; no
answer arrived before closeout. The stricter 6 GB requirement was retained.
Before a guest allocation, the forecast therefore required:

| Reservation | Bytes |
|---|---:|
| Actual-free floor | 6000000000 |
| Corpus collector reserve | 1400000000 |
| Peer forecast | 300000000 |
| Ordinary run output forecast | 100000000 |
| **Guest admission minimum** | **7800000000** |

An initial finite, detached file-stdio waiter required 6250000000 bytes
before starting **only the native-supervised admission queue**. Before any
guest or slot acquisition, that queue independently required 7800000000
bytes. The guest threshold was tightened while no native/guest had launched;
`resource-plan.json` records that correction to the original offline plan.
The native supervisor retained a 6100000000-byte guard, finite action and
cleanup deadlines, and no `/dev/shm` scratch.

After the separate storage worker reported its completed recovery, capacity
still did not satisfy admission. The guarded queue's **52 samples** ranged
from **6511968256 to 7177924608 bytes**, all below 7800000000. At the explicit
pre-guest refusal on **2026-12-05T00:12:57.898Z**, free space was
**6838779904 bytes**, a **961220096-byte shortfall**. No emulator slot was
acquired and no guest process, control endpoint or input request existed.

The idle admission scope was explicitly stopped rather than consuming the
reserved headroom. Its actual native receipt records SIGTERM forwarded to
its one admission child, `leaked:false`, no disk trigger or monitor failure,
and sampled minimum **6508470272 bytes**. The outer waiter recorded exit
143. This was an operational refusal before the game, not a game crash or
a demonstrated emulator defect. No failed runtime was retried.

## Capsule and publication limits

The distinct nested entry
`scratch/perf-suite/red_alert_95_demo/refinery-income-20261205/red_alert_95_demo/`
is explicitly **preparation only**. Production preparation loading passes;
the default measurement loader refuses it. All **five** pre-existing files
under the Red Alert perf-suite directory remain SHA-identical.

The new strict checker and capture/restore helpers were prepared and syntax
checked only. They were never executed: there is no selected new interval,
WARP, original recording endpoint pair, accepted replay SHA, strict replay
hash, current-restore proof or CPU timing. Full memory, every crossing and
all raw mutable globals of every actual instance at both original endpoints
and current restore remain required; no correctness rule was weakened.

The closed **2610..2913** recording and its excluded prefixes were neither
opened for replay nor modified. No benchmark box was created; box ID, state,
expiry and stop receipt are all null. Final closure, frozen-file checks and
publication receipts are retained in the run; `result.json` is written last.
