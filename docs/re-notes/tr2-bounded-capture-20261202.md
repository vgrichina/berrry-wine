# Tomb Raider II: bounded capture completed, 2026-12-02

T-797f7d86/T-3446ed2f completes the original Venice gameplay recording in
Wine Assembly, using the existing WAT software Direct3D renderer. This is
emulator compatibility and performance preparation. No guest program, asset,
renderer, emulator or maintained recorder source was changed.

Evidence: `scratch/runs/20261202-tr2-bounded-capture/`.
The predecessor's 900-second heavy/full-memory recording remains permanently
closed and incomplete; its partial WARP was inspected only as data and was
never replayed. Historical GetCaps modules and older capsules remain excluded.

## Independent admission

`flock /tmp/wine-build.lock node
scratch/runs/20261202-tr2-bounded-capture/admit.cjs` passed the full build.
All 152 actual compiler inputs matched disk, including DirectX SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The fresh module matched the retained clean base byte for byte:

| Artifact | SHA-256 |
|---|---|
| Base | `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04` |
| Snapshot twin, independently regenerated | `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` |
| Accepted WARP | `39bb5d627a173034ff8fdcc55d22cf3141c2e292c172c5f7ba0f7da1f33e71ce` |

The admitted source commit is `c790098b4785cae527f68be13921ae2454997b1c`;
Git plus retained source/runtime binary diffs and the new-library patch
describe the shared checkout. The clean S5600 container was independently
digest-checked, matched the base module and exact saved fingerprint, and had
the predecessor's passing A/C/R50 evidence. All seven original archive/media/
COMCTL32 pins passed before launch and after closure. Actual Node compilation
journals verified 143 unique host-source records and three admitted module
reads. Compiler identity work and all foreign WIP were preserved.

## Evidenced synchronization policy

Read-only inspection of the retained partial WARP found 684 allocations with
both `guest_to_wasm` endpoints. Host `NativeDevice.alloc/copy` validates these
same endpoints before copying renderer inputs. The seed includes their
observed spans, actual full-scan MEM destinations, and every live host
allocation described by S5600. Clock and GPU-ring writes outside the input
allocations are included. `history-events.json`, `history-policy.json` and
`bounded-policy.json` retain the derivation; addresses are computed from those
records, rather than copied from a region layout or guessed page list.

The resulting seed covers 163 outward-rounded 64-KiB chunks, 10,682,368
bytes. The final command uses maintained options:

```text
--replay-sync=heavy
--replay-sync-exports=ranges
--replay-export-scan-ranges=<bounded-policy.json ranges>
--replay-export-scan-allocations
```

Import synchronization remains `impure`, with full scans and pure-import
probes retained. Every crossing remains recorded. The ef610f8e0 allocator
policy follows both endpoints of `guest_alloc` and `guest_map_alloc` mappings
without extra guest calls. It observed 4,658 mapped allocations in the full
window; the final covered set remained 163 chunks through allocation reuse.
There were no promoted pure imports. No source correction was necessary.

The maintained retained-input test passed all nine checks, including delayed
allocation outside the calibration seed, missing-endpoint and missing-input
strict failures, and equality with full scans. Export-range tests passed all
seven checks. An initial two-batch scope completed with END. A second short
calibration added explicit all-global observations and passed strict FULL
before the full-window scope was admitted.

The maintained FULL checker restores all starting globals but checks only
memory at the end. Task-local ignored scripts therefore additionally read
every raw `Global.value` at the exact start/end recorder boundaries and compare
them with the replay at those boundaries. They make no guest calls or writes.
All 4,323 mutable globals matched at both boundaries in calibration and the
final replay. A changed global word is refused by the comparison. The first
observer parsed signature types per global; the final observer caches them
once, with identical observations. No maintained code was edited.

## Completed window and honest denominator

The new ordinary recording uses the exact S5600 execution fingerprint, two
weighted common slots and a finite 720-second native deadline. It exited
normally with no leaks. Strict replay also exited normally with no leaks,
using `now: () => 0`, FULL memory, no settings, no flush and no loose exports.

| Check | Result |
|---|---|
| Complete END / batch boundaries | 5600 through 5650 |
| Guest clock | 1,120,266 through 1,130,266 ms: **10,000 ms** |
| `run` calls / batch MARKs | 50 / 51 |
| Export / import calls | 126,191 / 33,002 |
| MEM records / bytes | 5,442 / 1,138,807 |
| Full memory hash | `2481774396:2991250855`, recorded = replayed |
| All-instance presentation ledger | main, tid 0: **92 → 93**, one event |
| All mutable globals | 4,323 at start and end, equal |
| WARP | one segment, 42,137,084 bytes |

The single-instance ledger is corroborated by the starting snapshot GLOB,
the actual recording boundary receipts and the ending WARP export return.
MARKs are batch boundaries, not frames. The presentation count was not
inferred from A/C/R. Logical game frames remain unknown. This window contains
only one presentation event; it establishes no browser FPS or CPU performance.

I personally viewed the predecessor's clean running view and the new ordinary
recording's representative end PNG: Lara and the dog are rendered in the
Venice alley, with reduced health. The predecessor establishes Left turn and
Up movement; the captured window follows key release. No airborne-frame,
combat-completion, audio or browser claim is made.

## Sealed recipe and closure

`scratch/perf-suite/tomb_raider_2_demo/recipe.json` is now an immutable
`game-measurement` recipe. Its SHA-256 is
`9fd66851710d60a0375cdb9f4c9216006f84d51495273464517f25221bf700d3`.
Both the maintained recipe loader and capture projection pass. The original
preparation entry is retained in this run. `quiet-batch-queue.json` records
the exact recipe, module, snapshot, input, WARP, full hash, crossing counts,
guest work and presentation denominator for later V8/SpiderMonkey timing.
No timing job was launched, and no CPU counters were sampled.

All five owned native scopes are closed, with exit 0 and no leaked tracked
processes; no control endpoints were created. One premature strict-launch
invocation refused on its missing closure file before starting a replay;
the later scope was admitted only after recording closure. An initial
read-only HOST inspection used the wrong envelope offset and was corrected
to the maintained snapshot session format. Neither inspection affected a
runtime. No stale endpoint, rejected action, worker, Wine, Python, deployment,
benchmark box or `/dev/shm` was used. Box ID/state/expiry/create/delete/stop
receipt are all null. Free home disk remained above 1.5 GB. Artifact hashes
and closure checks precede `result.json`, written last; ownership is released
after the documentation is published.
