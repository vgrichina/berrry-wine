# Commandos: visible northward approach and actual cancellation, 2026-12-07

The sole original continuation moved the visible settled unit **50.984619 world units north** of S56853, ending prone at the tree edge at `(1241.334961, 3472.915283)`, height `3.625`, current action `0`. It did not reach a crossing, radio, matched visible guard, or mission objective. The fourth order stopped after only 3.479844 world units; this run captured its actual F3 cancellation and stop callback, but not the upstream reason for issuing F3. No emulator API/ISA contract defect or source fix is established.

Original-game inspection and ordinary guest input here are Windows 98 emulator compatibility/performance engineering. No Wine, guest writes, forced calls, timing clamp, stance cycle, camera control, knife action, heavy capture/profile/benchmark, or additional original was used. Frozen LF20320/UT input producers, RF0948 rejected actions and parts, foreign WIP, and historical run evidence remain unchanged.

## Movement and visible evidence

Evidence root: `scratch/runs/commandos-visible-unit-north-route-and-cancel-producer-20261207T1084/` (ignored). `audit.json` independently checks movement, saved state, traces, transport, closure, and actual runtime loads. Nine PNGs were decoded and personally reviewed, including fresh visible-unit frames before route choices. All four left clicks were qualified first on the actual native fixture and observed in the original's MSG Dequeue/Dispatch. Actual raw world requests below come from dispatch/query evidence, not screen-label proximity.

| Order | Click | Raw world request | Settled endpoint | North gained | Raw-request error |
|---|---|---|---|---:|---:|
| 1 | 440,280 | 1280,3494.155762 | 1276.503906,3499.511719 | 24.388184 | 6.396010 |
| 2 | 460,260 | 1300,3463.041260 | 1317.516602,3500.420166 | -0.908447 | 41.279704 |
| 3 | 440,240 | 1280,3431.926758 | 1239.980835,3476.120850 | 24.299316 | 59.620897 |
| 4 | 440,200 | 1280,3369.697754 | 1241.334961,3472.915283 | 3.205566 | 110.221793 |

The first three settled endpoints are within 1.696055, 1.805466, and 1.007300 world units of sampled adjusted path waypoints. Those are not arrivals at the materially different raw requests. Order 2 is mostly eastward and order 3 detours westward; neither supports a direct-path claim. Net displacement is 55.450267 world units, including 21.801392 west. The final raw destination remains 110.221793 units away; it is not labelled nearby or reached.

## Actual stop path

Every one of 25 original live queries freshly follows actor `0x109933c+0xf80` to container `0x98c9ac`, then `+0x14` to current action, with live action/vtable slots queried each time. The movement action in the retained cancellation is `0xfabe94`, vtable `0x5db630`; live slot `+0x54` matches `0x463780`. These are game addresses tied to this pinned module/snapshot, not compiler region constants or a cross-query pointer lease.

The final retired epoch has 96 records, 40 paired calls, 3 completed exact sessions, 467 instruction callbacks and four actual native stores. It stays below the 16-address cap (9 addresses); capReached is false, pending/loss are zero. Other epochs and independent counters are retained, not discarded.

- Actual `0x4ead80` entries (tokens 98/99, sequences 88/90) have ECX `0xfabe94`, arguments `[0xf3,0xc2b684,0]`, actual paired caller-return boundary `0x4636f3`, and mode `action+0x40=0`. Both actual `0x4eaeda` branches fall through to `0x4eaedc`; the observed OR at `0x4eaedf` reaches actual native store **`0x4eaf1c -> action+0x2c = 2`**, next PC `0x4eaf1f`.
- Later actual `0x4eb051` observes flags `0x12`, mode 0. Bit-2 test `0x4eb054` and branch `0x4eb056` fall through to **`0x4eb058`, which actually stores `0x20`**, next PC `0x4eb05f`.
- Actual virtual call `0x4eb074` reaches **`0x463780`**, ECX the same action, return `0x4eb077`, live vtable `0x5db630`. Actual branches `0x46378d -> 0x46378f` and `0x463797 -> 0x463799` take the callback's work path. Within it, actual native **`0x4ebacd` clears `action+0x2c` to 0**, next PC `0x4ebad0`; callback return `0x4eb077` observes flags 0. The final queried unit is settled with current action 0.

All four stores have native bank 0 counter delta 1, width 4, host/overflow/invalid 0, and exact before/after PCs. The same dynamically bounded action-flag watch mode was first proved on native main/cooperative fixture instances. This is interior instruction/store execution evidence, not an inference from block entries or static disassembly. Earlier command `0x158` traces actually set `0x10`; those are distinct from the final F3 sessions.

The point-root metadata at interior `0x4eb051` contains local-stack words (`command:0, caller:1`); these are **not** function-entry command/caller proof. The F3 entry arguments and paired return are the valid caller boundary above. Stack words `0x4b5e9c`, `0x46411e`, `0x510a4d`/`0x50e400` are candidates only, not a proved call chain. Static inspection of `0x4b5e70` suggests actor `+0x334` virtual `+0x10` as a future upstream scope, but that producer boundary was not observed executing here. No claim is made that the static call at `0x4636ee` itself was traced before the exact observer armed.

## Qualification, recovery, closure

NEW `attempt-v3` actual native sessions qualify both live actor chains, nested argument/cleanup pairs and independent counters, numeric cases, exact instruction/store mode (two roots, 38 callbacks, six stores with values 1/32/0), all serialized input/query families, 24 finite coordinate tuples with both button edges, MSG Dequeue/Dispatch, 7-byte native Buffer splitting before StringDecoder, independent ACK parsing, atomic reader exclusion of partial writes, PNG decode, save/continue, and strict restore. Full 512 MiB, 2x4410 globals and all 19 host digests match before native-restored STEP. The sole original newly proves full 512 MiB, 3x4410 globals and all 19 host digests before STEP at S56853. Original transport has 517 independently compared ACKs and 566 native Buffer chunks.

Historical failures remain: offline preflight path mismatch; outside-admission launcher correction before slot acquisition; first native input qualification exhausted a bounded trace before later tuples (normal Quit preceded the failed assertion); NEW attempt-v2 exact-store qualification watched an empty bank and got zero stores, then closed via SIGTERM. NEW task-local fixture correction uses a dynamic exact flag range, independently requalified before original. No failed endpoint was contacted again. Historical 1060 numeric UNKNOWN/ETIMEDOUT remains unchanged.

The controller waited outside admission for H31072's actual two-slot acquisition and release (receipts copied into `priority-release-proof.json`), then used one 512 MiB slot with a finite 900-second queue. No preemption. The original advanced 1882 batches, used 16 choices and 9 PNGs, then normal Quit at S58735. Seven VMs normal-quit; one failed native scope closed separately. Both EOFs, gzip finish/fsync, held inputs released, known queues zero, and all owned children/controller/supervisor exits are checked. Button queue count, guestPostQueue and other unavailable counts remain UNKNOWN. Slots are released; minimum audited home free space exceeds 7.46 GB. No bench box was created; box ID/state/expiry/create/delete/stop receipt and CPU/FPS are null.

FIRST quiet save S57094 was refreshed, continued 40 batches, and play continued. Later BEST S58735 is the recommended limited northward checkpoint:

| Snapshot under `attempt-v3/original/` | Bytes | SHA-256 |
|---|---:|---|
| `first-short-northward-snow-approach.wasnap` | 9038781 | `61a6e9991b6dd8a60d230d89bd8764a5af462dc40ef91c78a8a4bf5e9c0319cc` |
| `best-settled-northward-tree-edge-approach.wasnap` | 9443386 | `c9c6fdb09917d1e78d4003aed358c0c680c7bd36338efd5524ff23d65d2fa9cd` |

Both have container integrity and independent saved-position/action/height proof; neither was restored again as another original. `recovery-command.json` retains actual argv and inherited immutable177 runtime Git `a31ab1f64751f978b0b05578335228199b9d0d4c` plus retained patches, compiler152/media33 recipes, Node24.18.1, batch20000/tick16/no threads/640x480. Normal module SHA is `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`, twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`, layout `fdcc71c454050a29`; actual loaded source hashes match. `owned-inputs.patch.gz` recovers task helpers into a NEW directory; all three fixture PEs are byte-rebuilt using the pinned Git helper. Do not rerun historical generation scripts over modified inputs. All runtime scopes/endpoints are closed. Future authorized originals require fresh native qualification first.

The unique per-game preparation entry is `scratch/perf-suite/commandos_demo/visible-unit-north-route-and-cancel-producer-20261207T1084.json`. No production code changed, so no build/source-fix claim. `result.json` is sealed last after publication, recovery and closure checks. Overall mission goal remains partial.
