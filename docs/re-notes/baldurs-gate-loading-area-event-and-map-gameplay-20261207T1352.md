# Chapters I–II: active area-cache copy behind Loading Area

Run: `baldurs-gate-loading-area-event-and-map-gameplay-20261207T1352`.
Parent: [SYSTEMMEMORY Lock investigation](baldurs-gate-system-memory-lock-and-palette-contract-20261207T1320.md), published fix `fc7e3c33b638a35aae5f420e358d7028f3cb4e6f`.
See also [BG compatibility notes](baldurs-gate-demos.md) and [Chapters current status](baldurs-gate-chapters-current-20261202.md).

The original game reached Loading Area after ordinary character creation, but did not reach a map, party, or dialogue in the authorized 3,600 advanced batches. Read-only inspection identified an active original guest cache copy. This is a causal explanation for the observed wait, not evidence of a permanent hang or a proved generic emulator defect. No production code was changed.

## Actual tested source and route

The run compiled Git `51dc50d8595dfd650d06b99d23c4c35ed4347f12`, including the published Lock fix, into module SHA-256 `e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151`. Runtime, compiler and helper reads used the published scoped Git loader, with descriptor read sealing and explicit-empty-environment Worker checks. The source pin has 6,155 metadata entries, loaded lazily; foreign Cave WIP was excluded. All 55 original media files were checked against their pins. Guest disassembly and input here serve Windows 98 emulator compatibility engineering.

Node 24.18.1 ran the maintained service clock, its default rate of 5,000 CPU blocks per guest second, time scale 10, cooperative threads and 512 MiB memory. The initial block budget was 200,000, then 2,000,000 through the maintained control interface. Exact arguments and ordinary inputs are in `game/command.json` and `game/commands.jsonl` under the run directory. There was one fresh original: Single Player, New Game, human fighter, assigned proficiencies, name `codex`, and Accept. Loading Area was visible by batch 646 and still displayed at 3,600. Nine selected PNGs were reviewed; no frame series, WARP or timed benchmark was taken.

The original consumed exactly 3,600 advanced batches and closed with an acknowledged normal QUIT, native exit 0 and joined, gzip-finished, fsynced logs. The 24 explicit keyboard edges are balanced, and all 29 click requests use the ordinary click action. Final scheduled, pending, cross-thread and renderer input queues are zero. Button/guest-post-queue state is not exposed by that diagnostic and remains unknown; the final routed input was mouse-up. The batch cap is a bound, not a hang test.

## Copy and main-loop contracts

All addresses below are original guest virtual addresses, not emulator region bases.

Thread 4 was in the cache-copy routine, with its own instance stack and locals identifying:

| Field | Observation |
| --- | --- |
| source handle | `1879048614`, `c:\\cd1\\data\\area2600.bif` |
| destination handle | `1879048615`, `c:\\cache\\data\\area2600.bif` |
| target bytes | `25,281,544` |
| batch 1,446 | both positions and copied local `1,115,136` |
| batch 1,596 | both positions and copied local `1,268,736` |
| batch 3,600 | both positions and copied local `3,320,832` |
| remaining at closure | `21,960,712` |

The guest loop at `0x79731d` compares copied local `[ebp-0x160]` with file bytes `[ebp-0x16c]`. It pushes literal `0x400` before calling the CFile read wrapper at `0x8143a6`; that wrapper calls ReadFile at `0x8143c2`, throws on failure, and returns bytes read. The write wrapper at `0x8143e0`, called at `0x797361`, calls WriteFile and checks the requested length was written. At `0x7973eb`–`0x79741e` the guest adds the last-read 1,024 bytes to the copied local and global loading progress. At `0x797421` it checks a 200 ms interval, requests a progress refresh, calls `Sleep(25)` at `0x79744c`, and continues the loop. The observed sustained rate was one 1 KiB copy per advanced batch. This is ongoing guest work; extrapolating its completion is not a measured gameplay result.

The global pointer at `[0x8cb6e0]` was `122665440`. Its loading flag at `+0x1e40` was 1. Main update `0x79d522` therefore took `0x79d710`, the loading-progress branch, bypassing normal active-engine virtual `+0xb0` update at `0x79d80e`. The active engine's update target was `0x5f57a7`. In the bounded frame plan, 150 main frames used the progress branch and none the normal engine update. Main also completed 787 frame calls by batch 1,296 with stable stack pointer `0x74fb900`; PeekMessage repeatedly returned zero and the frame loop continued. This excludes the earlier “Peek never wakes” explanation for that observed interval.

## Area semaphore and warning limits

The game object was `11735180`, through global `+0x2034`. Area worker thread 1 waited on `[object+0x2b1e] = 0xe0001`, a semaphore with count 0/max 1; return was `0x561d6c`. Queue counts at `+0x2aea` and `+0x2b06` and shutdown flag `+0x2b1a` were zero. Identified list-insertion helper `0x8111ae` operates on queue bases `+0x2ade`/`+0x2afa`; producer ReleaseSemaphore paths include `0x6e2696`, `0x6f7162`, `0x6f7342`, shutdown `0x58f29d` and worker path `0x563748`. Bounded probes did not observe those signal sites while the cache copy continued. No event was forced and no guest function was called.

The active copy and loading branch explain why normal engine work had not started. They do not prove all later semaphore producers are correct. Abandoned-Enter critical-section diagnostics remain an open warning; this task did not establish them as the cause or silently clear them.

The hit-count storage is shared linear memory. Identical counts read through different instances are process-wide observations, not independent per-thread counts. Attribution to thread 4 comes from its own instance stack/locals and file handles. Main frame value-probe evidence is `frame-probes-1296.json` and the plan-9 report before plan 10 reused the shared counters; later value-probe reports are not used to infer main behavior.

## Checkpoints and remaining gates

`FIRST-chargen.wasnap` is the first quiet character-creation save, batch 311, SHA-256 `a7c29ff4721ea9bbc58588e718a9541d1e3134d1d78454d9036a6e5fb1f0a773`. The original advanced another 40 batches. `DEBUG-loading-copy.wasnap` is a quiet diagnostic continuation at batch 3,497, SHA-256 `91a1989f9c731fa46ce6d4f1944bc645ce2bb33e3be52ca4cf80c0339e400553`; the original advanced to 3,537, exactly +40. No gameplay BEST or map save was earned.

Strict restore **did not pass**. The first chargen restore exited 1 before its first STEP or proof: this task's harness renamed `--value-probe-out` to a strict-scope output path, and the snapshot correctly rejected the changed run-config fingerprint. The debug save was not attempted after that failure. No stale endpoint was contacted, no retry was made and the scope released its slot with all processes and log streams closed. This is a harness gate, not evidence that the saved memory is corrupt. The retained observer requires every page of the full 512 MiB, including zero pages, all mutable globals in all five instances, and complete canonical JSON and every blob of all 19 host parts, after every host serializer and before the first STEP. Neither checkpoint has that proof or a restored +40; their +40 continuations were in the original only. A future restore must preserve the complete saved fingerprint, including the original probe-output argument.

Two earlier setup scopes also failed before any game ran: an omitted helper allowlist dependency, then the loader's tiny native fixture inheriting the full application preload. Both are retained as failures; the corrected third setup passed the native loader/descriptor/empty-environment Worker checks, all 55 media pins and the Git-only compile. These setup corrections did not alter guest code. The published Lock fix was already in the tested base; this documentation-only task does not claim another locked full build or a new code fix.

Gameplay, map movement, party/dialogue, browser Worker input, audio, renderer parity, packaging and quiet-box CPU/FPS remain open. CPU and FPS are null. No temporary box was created. The next ordinary continuation can begin at the diagnostic loading save with the exact earned module and runtime pins, rather than replaying character creation; more bounded copying may make progress without inventing a code fix.

Evidence, source/media receipts, checkpoint proofs, custody closure, recovery instructions and final disposition live under `scratch/runs/baldurs-gate-loading-area-event-and-map-gameplay-20261207T1352/`. The matching per-app entry is `scratch/perf-suite/baldurs_gate_chapters_1_2_demo/loading-area-event-and-map-gameplay-20261207T1352.json`.
