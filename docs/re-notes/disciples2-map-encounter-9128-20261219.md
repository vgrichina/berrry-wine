# Disciples II map encounter assignment 9128 — 2026-12-19

**UNREADY.** The sole original launch reached the original Loading screen and
ended at its own 20,000-batch cap. No menu, map, encounter, combat consequence
or normal game Quit was proved. The worker omitted `--batch-size` (therefore
1,000 blocks per batch) and selected an insufficient batch ceiling. This is
an assignment error, not evidence of an emulator defect or timing regression.
The failed scope is closed; no second original or qualifier task followed.
Corrected arguments were checked statically after a late messageboard request,
but no process was started: the direct task's second-launch condition requires
a reproduced causal emulator repair, and none was established.

Evidence: `scratch/runs/disciples2-map-encounter-9128-20261219/`.
Preparation: [map-encounter-9128](../perf/recipes/disciples2_demo/map-encounter-9128/README.md).
The prior accepted leader movement and all historical/frozen results remain
unchanged. This assignment attempted new ordinary gameplay, not a comparison
against the [6292 baseline](disciples-baseline-recovery-6292-20261214.md) or
the [6312 input-timing investigation](disciples-input-timing-6312-20261215.md).
Input observations concern only Windows 98 emulator guest compatibility.

## Authentic media and source

The retained 6292 inventory was decoded read-only and its complete 24,669 bytes
matched SHA-256
`4228e96ba28c9b563f2943fe7828e4da5176f26594943130158a59b2856e85d8`.
All 128 installed originals matched their sizes and SHA-256 before execution
and again afterwards: 174,933,888 bytes total, including the 4,192,256-byte
EXE and 127 companions totalling 170,741,632 bytes. EXE SHA-256 is
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
No installer recovery, extraction, media copy, configuration edit, save/registry
seed, guest patch or forced API result occurred.

The initial strict pull was already current at
`31fbfd72a16036ff6113c2cd865aa61fad0eea7b`. The inspected existing
`coordinator-dd2-reference-20261218T1944Z/source-view.cjs` selected that exact
Git source in memory with `FPC1031_BASE`, excluding foreign WIP. No production
overlay was used. Node 24.22.1 completed the locked full build. All 163 compiler
input hashes and 137 runtime Git reads were independently checked against the
pinned commit. `checks.json` binds the module, compiler facts and generated
region map to the same source.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Canonical module | 2,916,888 | `90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0` |
| Actual snapshot-enabled twin | 3,006,859 | `d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27` |

The actual `WebAssembly.compile` bytes matched the independently regenerated
and retained twin exactly. Enabling snapshot control exports state; it does
not establish a saved checkpoint or restoration. The facts SHA is
`b3cada0453ce651bc4d7f625424db4f74ff45110e8f3d952935c1f6fc947f337`.

## Sole finite execution

The registered app ran at 800×600, default cooperative threads, default
service clock and 5,000 blocks/second. Audio, quality and service configuration
were unchanged. No CPU-rate, uop, queue-clock or API lever was applied.
The command had `--control=19328 --frozen --snapshot-control --max-seconds=590
--max-batches=20000 --stuck-after=0 --quiet-api --quiet-blocks --no-close`.
The native supervisor imposed an independent 600-second deadline and the
1,510,000,000-byte disk floor under emulator slot 1.

`route-plan.json` was bound before launch: inspect each screen, use balanced
ordinary controls, review a reachable encounter and target, then normal Quit.
No historical batch click recipe was replayed. Each advancement used the
maintained controller's nonce/terminal checks and at most five total guest
steps per acknowledged request. **No mouse or key edge was sent.**

The gray startup window progressed to the personally inspected original
Loading frame at batch 16,570. `before-bound.png` at 19,995 still shows Loading;
its public snapshot reports no modal dialog, physical input up and zero frozen
credits. The last five steps were fully acknowledged and the harness ended at
20,000. The cap was reached before the 590/600-second wall deadlines. The
default quantum and early cap prevented this attempt from reaching its route;
the loading frame alone does not demonstrate a game hang.

There was no gameplay checkpoint eligible for a complete future-input plan,
so no seed was created. Maintained full same-plan snapshot verification and a
bounded real-gameplay WARP remain **UNREADY**. No WARP prefix, CRC or startup
capture is described as complete replay evidence. CPU and FPS are null.

## Closure and validation

Native start: `2026-12-19T06:28:21.312Z`; finish:
`2026-12-19T06:30:53.595Z` (152.283 seconds). Receipt: exit 0, no signal,
no termination trigger, `leaked:false`. Minimum sampled free disk was
1,885,552,640 bytes. This is harness batch-bound closure, **not normal game
Quit**. The tracked runtime PID was absent, slot 1 available and port 19328
absent from the local listening table. No closed endpoint was contacted.

The maintained bounded-controller focused test passed. Postflight authenticated
all media, compiler inputs, runtime reads and actual twin bytes. Its first
local PID check threw the expected ESRCH for an absent process; handling that
case was corrected without starting or contacting a game. No production code
or regression test was changed. The preparation validates as excluded from
measurement; it supplies no runnable gameplay measurement recipe.

Foreign WIP, frozen actions, recovery maps, RAW donors and 9112's twelve
reader-gated files were untouched. No subworker, deployment or benchmark box
was created. Box ID, state, expiry, creation/deletion time and stop receipt
are all null. `result.json` is written last after publication and Telegram.
