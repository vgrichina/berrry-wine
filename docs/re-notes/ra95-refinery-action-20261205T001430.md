# Red Alert refinery action: exclusive budget wait expired

Run `scratch/runs/20261205T001430-ra95-refinery-action/` did **not launch
Red Alert**. Its single 480-second wait for
`/tmp/wine-ordinary-progress-budget.lock` expired with exit 1. The last
observed holder was Homeworld's ordinary-progress process, PID 3100984.
No emulator slot, guest, control endpoint, restore, input, new snapshot,
Refinery construction, harvester delivery or income was produced. The wait
was not repeated. The task therefore provides preparation evidence only.

The requested ordinary game controls would have exercised Windows 98 emulator
compatibility. No private guest patches, cheats, Wine reference runs,
production changes, workers or benchmark boxes were used. All prior closed
WARP scopes and excluded prefixes remain closed; no WARP was recorded here.

## Recovery remains available

One fresh offline check verified the full retained S5247 container, its
SHA-256, the exact base module and snapshot twin, and all ten recorded
executable/manifest/media files. None was copied or modified:

| Recovery item | SHA-256 |
|---|---|
| `powered-base.wasnap` | `5f9ff31e0a7447733dd38155ad594f2926a0453eff23e979e25d9d578d71f5b4` |
| `base.wasm` | `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9` |
| `base.snapshot.wasm` | `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea` |

These files remain under `scratch/runs/20261204-ra95-mission-progress/`.
The saved memory decodes to exactly 536870912 bytes (512 MiB), with 19
host parts and two cooperative instances; one weighted slot would suffice.
The powered base has 5700 credits. The earlier run's restore to 5311 and
matching image are historical evidence, not a new restore in this task.
The retained image was inspected read-only; it shows Ore Refinery available.
No newly reviewed live input coordinate is claimed.

The run's `recovery-recipe.json` retains the exact execution arguments and
original source recovery locators. A continuation must use normal snapshot
admission, the retained module, registered media, batch clock, 33 ms per
batch, 100000 blocks per batch, and displayed 640×480 coordinates. No module,
region, VFS or execution fingerprint may be overridden.

## Resource refusal and limits

The resource sequence required the exclusive ordinary budget before guest
or runtime allocation, then one weighted emulator slot. Admission was
6500000000 bytes: the 6000000000-byte actual floor plus 300000000 bytes for
peers and 200000000 bytes for this task. The unallocated corpus forecast
was serialized, not added to this ordinary reservation.

Observed free-space samples ranged from 6529957888 to 6935216128 bytes,
above admission. Lock serialization was the concrete blocker. These were
discrete observations; no continuous monitor was started and no all-times
free-space guarantee is claimed. No runtime allocation occurred. Small
required documentation/evidence metadata was written after the refusal,
without acquiring the budget lock.

The admission wait used bounded `flock -w 480` directly, **not the requested
native-supervise wrapper**. This workflow limitation is recorded explicitly;
there is no native receipt to imply otherwise. A finite native guest runner
and controls were prepared in memory only, never persisted or executed.
No runtime failed or was retried.

The distinct entry
`scratch/perf-suite/red_alert_95_demo/refinery-action-20261205T001430/red_alert_95_demo/`
passes production preparation loading; measurement loading refuses it.
No CPU, replay hash, capture interval or performance result exists. No
emulator defect was demonstrated, so no production fix or build was needed.
Existing recovery assets and parent suite recipes remain unchanged.

The lock waiter exited and owns no lock. No guest, native supervisor, slot,
endpoint, worker or temporary box was created. Box ID, state, expiry and
stop receipt are all null. Final closure and publication are retained in the
run; `result.json` is written last.
