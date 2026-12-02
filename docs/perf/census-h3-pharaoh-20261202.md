# Bounded Heroes III / Pharaoh census attempt — 2026-12-02

T-cdda2617: **command admission failed; zero census trials, profiles or matched
groups completed.** The new quiet box completed setup, but the cohort command
POST returned HTTP 400 without a command process identity. This is a concrete
orchestration failure, not an emulator, engine, replay, observer or native-symbol
failure. No CPU table or shared hot-path ranking is supported. The entire suite
remains incomplete. Evidence: `scratch/runs/20261202-census-h3-pharaoh/`.

## Exact intended corpus and storage boundary

The maintained recipe loader and producer projection admitted these originals:

| Original | Recipe SHA-256 | Module SHA-256 |
| --- | --- | --- |
| Heroes III modern start boundary | `bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0` | `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d` |
| Pharaoh unchanged | `61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2` | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |

Directories are respectively
`scratch/perf-suite/heroes3_demo/start-boundary-20261202/heroes3_demo/` and
`scratch/perf-suite/pharaoh_demo/`. Recording hashes are respectively
`eb7a4f055d14f6b8b694cccc88ecad8d207229e629d550ba307d43f73e1d2d70` and
`cb393259a1303c427e6144ead6fcebf631ed681efacb0c80e2ce10fac2ef0fd5`.
No capsule, module, getter or admission gate was changed. The previous Worms
batch and Telegram table 3949 were not repeated or redelivered.

The plan was Pharaoh first: five repetitions of each plain/maps/sampled mode
on both engines, alternating engine and mode order. Heroes III would be
admitted only after retrieving Pharaoh's closed compressed evidence and
checking its measured size against remaining storage. It was never admitted.
The first-game command itself was rejected; neither game's census ran.

Storage planning recorded 1,713,594,368 free bytes, a 1,560,000,000-byte guard
and at most 180,000,000 new retained bytes. The unexecuted packer hashes raw
members, deduplicates identical contents into SHA-addressed objects, compresses
them together and exposes individually hashed parts of at most 3 MiB. Retrieval
would append each verified unique part directly into its archive, without local
extraction or retained part copies. This scheme and its full-cohort capacity
were **not exercised or qualified**. No raw census archive or unique sample
exists to discard. The small preparation and failure evidence is retained.

## Actual setup, failed request and qualification limits

The setup installed official V8 16.1.18 with jsvu and unpacked official SM163
archive `ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909`.
The actual setup ELF hashes are V8
`0a349834d177cbda99aa8a0fe740c1ab9383a98532754078536adcd7a23b0930` and SM
`d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448`.
The host reported AMD EPYC, four logical CPUs, and perf 6.8.12. Full `lscpu`,
version output, counter hash and upload pins are retained. The collector
matches published `7df03a243`; no maintained source or tests were edited.

The rejected request was:

```text
POST /sandboxes/bx_dyxfqq9s/commands
command: node /home/user/bench/remote.cjs pharaoh_demo
detached: true
timeoutSeconds: 1200
```

The failing call is run-local `run.cjs:12`, through maintained
`Boat.exec(..., 1200000)`. Setup and identity commands had already returned
normally. The client retained the HTTP status and stack, but discards the
response body for non-permission errors. Therefore the exact server validation
reason is **unknown**; an unsupported timeout is a hypothesis, not a proven
cause. No command ID, engine PID or acknowledged sample boundary was returned.
No command endpoint was retried or contacted afterward. There was no automatic
review rejection.

Cleanup initially expected result files for the queued command and refused to
stop when they could not be fetched. A separate bounded file-capability
recovery established HTTP 404 for the cohort index, cohort verdict, progress
and first trial's replay script, module map, stdout, stderr, receipt,
termination and environment observations. It separately retrieved and hashed
the actual setup environment and counter binary. Only then was the expected
result list narrowed to the observed setup output, followed by verified STOP.
The initial error, cleanup refusal and original lease remain preserved.

Static preparation reconstructs the full 512-MiB start memory from each pinned
WARP SNAP and reads all 4,323 mutable globals in each of ten/four instances
from pinned raw producer boundaries. Offline review subsequently found an
author error in the **unexecuted** Heroes III input: 590 words per endpoint
were represented unsigned, whereas the collector compares signed raw words.
The original uploaded input remains unchanged. A separate corrected copy
passes a signed-word check and preserves every raw 32-bit pattern; the original
fails that check. This is run-local preparation, not a maintained collector
repair, and neither copy was executed. Preparation alone does not establish
actual observer or native qualification.

There are no new BOTH-endpoint native ranges, code-byte bindings, actual
post-sudo environments, strict FULL/complete END receipts, memory/global
observations or command/ACK sample boundaries in this attempt. Earlier original
Pharaoh qualification remains in [the SM report](sm-original-profile-20261202.md)
and [observer report](census-native-observers-20261202.md); it is not counted as
a repetition here. The proposed V8 range checker was never exercised.

Whole-engine wait4 CPU, fixed-window sampled leaf periods and pureMs are all
**unavailable**. No MARK is treated as a frame. Shared candidates, matched
overhead, guest-PC/internal-uop attribution and residual percentages are
unavailable; all corpus CPU coverage remains excluded from this attempt.
The maintained corpus generator was read but not supplied fabricated inputs.
No optimization variant, game recording, media download, ops-box CPU benchmark,
worker or public deployment occurred.

## Lifecycle, recovery and actionable next scope

| Field | Verified value |
| --- | --- |
| Box | `bx_dyxfqq9s`, `wine-bench-census-h3-pharaoh-202612021709` |
| Created / server expiry | 2026-12-02 17:09:41.084Z / 19:29:41.084Z |
| Retrieval / STOP | 17:11:43.361Z / 17:11:53.040Z |
| Final state | **ARCHIVED**, independent GET at 17:11:53.358Z |
| STOP receipt | `stop_4648c1199359e883` |
| Delete | null; no DELETE requested |

Allocation checked the global two-box limit under the maintained shared lock.
A separate finite watchdog and native supervisor preceded allocation; remote
work had a two-hour limit and the server TTL was 8,400 seconds. The supervisor
closed with exit 1, null signal and no leaks. The watchdog and board watcher
were closed after recovery. No other box was acted upon. Only pinned standalone
replay/module inputs, endpoint expectations, replay/profiling helpers and the
official engine archive were uploaded; no repository, game files or credentials.

`verify.cjs` performs read-only local hash, pin, artifact-absence, lifecycle,
source and preparation checks. It does not execute engines or contact the box:

```sh
node scratch/runs/20261202-census-h3-pharaoh/verify.cjs
```

The next separately authorized scope should first retain a sanitized command
admission error receipt, check the deployed command timeout contract and use
an accepted bounded launch before any cohort. Previous successful profiling
helpers used a 360,000-ms command timeout; that is a concrete comparison, not
proof of this rejection's cause. Use the corrected signed-word expectations,
recheck current storage, and complete one game's actual matched groups before
admitting the second. Preserve this failed scope and do not reopen its endpoint.
The collector and generator require no change demonstrated by this attempt.
