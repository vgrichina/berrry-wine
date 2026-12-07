# Cave Story fresh main verdict, 2026-12-07

**Narrow responding gameplay PASS; release BLOCKED.** A fresh main boot
reached First Cave through the ordinary door and moved left, health 3.
The room title is visibly garbled. Published input source checks also fail.
Replay, browser/touch, audio, package/distribution and performance remain
unqualified; CPU/FPS are null. No promotion.

Evidence: `scratch/runs/cave-story-tier-a-current-main-verdict-20261207T1232/`.
This is Windows 98 emulator compatibility engineering using ordinary guest
arrows, Z jump and Down examine. No real-user input capture. Exactly two fresh
original scopes, no workers, snapshots, WARP, heavy captures, timed benchmarks,
Wine reference, public deployment or boxes.

## Identity and reproduction

Pinned main `857e34223fe056c5c1290b370cb9fdf1a45a45db`; normal module SHA-256
`b25166f527db978d729ca74875a7fdd08af51c24c969f43192d7c48538824038`.
The retained preloader serves tracked compiler/runtime Git bytes in memory,
including workers, excluding foreign WIP. `compile.json` records compiler
inputs and Git inventory. **Never apply `foreign-runtime.patch` to reproduce
this main-only runtime**: it records excluded shared WIP. No source archive or
second checkout. External/node_modules reads were not exhaustively audited.

App `cave_story`, candidate `cave-story`, 512 MiB/weight 1. All 436 registered
paths are present and hash-stable before/after. `Doukutsu.exe`: 1,478,656 bytes,
SHA-256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
No media fetch needed. Registered recovery:
`node tools/fetch-candidate-corpus.js --id=cave-story`, archive
`https://archive.org/download/CaveStory/dou_1006.zip`, SHA-1
`6e0da3450bebba2e82169c926632622ac2e503b3`. Installed hashes do not establish
original-package integrity or distribution clearance.

Run-local `recover.cjs` verifies Git/module/media and prints recovery.
`--prepare=ABSENT_DIR` materializes only owned launcher/route scripts with new
outputs, without running a game. `owned-tools.patch`, retained module/regions,
inputs and ACK transcripts preserve non-Git inputs. Runtime: Node v20.20.2,
cooperative instances, 800×600 viewport, 100,000-block batches, explicit batch
clock 20 ms, seed 42, frozen stdin. No historical snapshot was restored.

## Observed route and custody

Scope 1 booted to Start Point at 2700. Right+Z moved airborne at 2731; later
movement left it in lower water at 2792. SIGTERM reached its controller at
13:21:45 UTC, sender UNKNOWN. Normal QUIT did not occur. The outer wrapper
also received SIGTERM and escalated to SIGKILL; no final native receipt exists.
Both game/outer stdout and stderr reached EOF, finished gzip and were fsynced.
All four recorded processes were subsequently absent. This failed scope stays
failed; no closed endpoint was contacted again.

Scope 2 used a fresh boot and the maintained door route. Each actual step
request granted at most five batches and received its ACK before the next.
The installed Shift-JIS manual confirms Down examines; Up aims. Exact balanced
inputs: `input2.txt`, `driver2.cjs`, `scope2/game-command.json`, `scope2/acks.jsonl`.

| Personally inspected primary capture | Batch | Consequence |
| --- | ---: | --- |
| `scope2/fresh-start.png` | 2700 | Start Point central platform, health 3 |
| `scope2/left-ledge.png` | 2762 | Left/jump reached left bank, health 3 |
| `scope2/door-platform.png` | 2865 | Upper door reached |
| `scope2/after-door.png` | 2971 | Down entered First Cave, health 3; garbled title |
| `scope2/ordinary-left-consequence.png` | 2984 | Player moved left of the new door |

Eight selected PNGs total, all personally viewed. Primary pixels were read
without changing guest state and decoded at native 640×480 using this
compilation's region layout. This proves only the stated route, not combat,
weapon acquisition, complete playability or browser qualification.

Scope 2 ended with normal QUIT ACK, native exit 0/no signal/no tracked leaks,
both EOF/gzip/fsync, native children joined and slot released. Independent
finite watchdog closed without signaling. Both admissions used finite
900-second queues, one weighted slot, 940-second native cap and 1.53 GB disk
floor, no preemption; existing Heroes admission preceded this task. Scope 2
sampled free-home minimum: 5,672,177,664 bytes. Scope 1's custody limitations
remain explicit above.

## Filed release blockers and checks

- **Text correctness:** repeat the recovered scope-2 route. At 2971/2984 the
  First Cave title contains visibly garbled glyphs. Exact source/module/media
  and captures above reproduce the symptom; font/encoding cause is unproved.
- **Published input test:**
  `node --require ./scratch/runs/cave-story-tier-a-current-main-verdict-20261207T1232/preload.cjs test/test-cli-tick-ms-input.js --source-only`
  exits 1: `production hook markers:     if (TRACE_INPUT_DISPATCH && (t === 'DispatchMessageA'`.
  `checks/input-logs/stderr.gz` and native receipt retain it. Earlier shared-WIP
  invocation passed; that is not main qualification. Foreign test WIP preserved.
- **Replay/performance:** unique preparation is
  `scratch/perf-suite/cave_story/tier-a-current-main-verdict-20261207T1232/cave_story/recipe.json`.
  Run-local `gates.cjs preparation` accepts it; `gates.cjs measurement` exits
  1, refusing absent authentic snapshot/replay/CPU evidence. Future authorized
  owned temporary-box capture must earn current-main SNAP/END observations,
  strict full-memory/all-global/all-instance/19-host-part endpoint proof and
  V8+SpiderMonkey replay receipts. Historical capsules supply no current pass.
- **Browser/audio/package:** `gates.cjs release` exits 1, naming missing
  browser/touch and audible-playback evidence, Japanese text correctness,
  original-package integrity and distribution review. Qualify the exact
  proposed browser build/media through this route, then review audio/package.

Maintained controller tests pass against pinned main. Initial run-local suite
probe used a wrong directory basename; `checks/` preserves that preflight
failure, corrected `checks-v2/` preserves preparation acceptance and intended
measurement refusal. No causal emulator/route defect was established and no
maintained code changed. No code build/commit required; compilation alone is
not a full locked-build pass. Historical capsules, rejected actions AND parts,
and foreign WIP remain preserved. Final audits retain cleanup/recovery and
publication; `result.json` is written last. Box ID/state/expiry/create/delete/
stop receipt are all null. Ownership is released and this single-game worker stops.
