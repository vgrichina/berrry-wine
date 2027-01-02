# Warcraft III original gameplay with null GL — 2027-01-02

Owner request 1091: clean disk space and measure Warcraft III gameplay FPS with null GL.

## Tested source and route

Tested source: `c1efda8ea2da1e5ce0c6cbb2b08d283fe139e8b1`. Publication-time pull imported `81a841b16`, including the completion-port wait/scheduler fix. These measurements describe the earlier tested source and do not qualify that newly imported source. A fresh locked build and measurement are required for it.
Canonical module SHA-256: `eb13f3eaed64d4ebb43ebfa09a22d0eace649b4d2be7372180e085be923efe78`.
Snapshot-prepared module SHA-256: `ebc258c3e4ca4afda6aafea511eb2b41c036d1208a52a466b91c55c327836ea9`.

A fresh original demo boot used the ordinary Single Player → new ABC profile → Campaign → Prologue route. Chapter One, Chasing Visions, reached gameplay. Thrall was selected (500/500 HP, 285/285 mana) and moved by an ordinary right click from approximately (230,300) to (320,190). No guest-memory edits, unlocks, or injected saves were used. This is Win98 emulator rendering and input compatibility work.

The portable gameplay checkpoint is batch 51477, `scratch/runs/wc3-ready-resume-1046/gameplay.wasnap` on the private capture host. It has no GPU-dump dependency. Journal previews were navigation aids; they report lost base render targets 5/6/7 and are not golden pixel comparisons.

## Measurement

**Median: 5.89 null presentations/s**, range 5.72–6.93. Median original-process CPU cost: 188.7 ms per presentation. Each repetition produced exactly 157 presentations. All five final full-memory SHA-256 values and null command hashes match; software fallback and readback counters did not increase. All five processes closed normally with no termination or leaked process, and every recorded PID was absent afterward.

Private host `bx_5p2px2w5`: AMD EPYC, 4 logical CPUs; Node 24.18.1, V8 13.6.233.17-node.50. No other game, model or renderer ran there during the samples. The finite 500-batch warmup does not establish a fully steady JIT state; the observed range is retained.

| Repetition | Presentations | Elapsed seconds | Process CPU seconds | Null presentations/s |
| --- | ---: | ---: | ---: | ---: |
| 1 | 157 | 22.646 | 25.202 | 6.933 |
| 2 | 157 | 24.732 | 27.867 | 6.348 |
| 3 | 157 | 26.638 | 29.621 | 5.894 |
| 4 | 157 | 26.923 | 30.546 | 5.831 |
| 5 | 157 | 27.453 | 30.935 | 5.719 |

The local checkpoint SHA-256 is `0cecf9c7f0f06429379565d1aff8ad50f28e146ead96900a4a4597a146d72f12`; final memory SHA-256 is `b78fa654c6b03588711b892d74e81f068e5a947593a0aec9ca77a6aac55786b6`, final null command hash `2990f142`. Five identical 48153 ms modeled-time deltas accompany the fixed batch windows. The driver exited 0 after endpoint checks. Local evidence packet `fresh-long/live-results.tgz` is SHA-256 `f5efbddce52ce8290a625c9812da5acf0cf76d2389657074decb54178e108c74`.

The gameplay-throughput host was created 2027-01-02T10:16:39.373Z, stopped 2027-01-02T10:56:19.159Z after verified local custody, and retains a verified snapshot (2027-01-02T10:56:05.557Z). The archive is the intended cleanup state; no running measurement host remains. Stop receipt: `fresh-long/stop-complete.json`.

Five fresh original Node processes restore the same checkpoint, warm up for 500 batches, then execute 1500 fixed batches each. Monotonic time and user/system CPU counters are queried inside the actual emulator process. Restore, warmup, final memory hashing and closure lie outside the measured interval. The fixed window includes original WASM execution, host JavaScript and the null executor. Loopback control dispatch is included in elapsed time.

Arguments include `--null-gpu --gl-gps=null --no-threads --branch-clock --batch-size=20000 --cpu-blocks-per-second=5000000 --seed=12189 --present-frames`. The 5M blocks/s service-clock model is explicit. Loading and cinematic navigation used the maintained `cpu-rate` command at 5000 and 5M; each change preserved the guest time at the switching boundary. The combined repricing/execution history is retained; its effect was not isolated as a bug cause.

These rates count null-GL submissions. No GPU rasterization or browser display is timed, so they do not predict rendered browser or phone FPS. The owner explicitly requested this null-GL rate; fixed-work CPU remains recorded alongside it.

## Separate replay observations

An earlier 100-batch gameplay WARP contains only nine main frame-end events. Strict FULL replay passed on V8 16.2.103 and SpiderMonkey 163.0b7 with identical endpoint hashes. Five raw-transport repetitions per engine gave median whole-replay CPU 3,384,068 µs (V8) and 3,016,556 µs (SpiderMonkey). Those short numbers include compilation, restore, tier-up, parsing and verification and do not execute the original host implementation. They are overhead-dominated replay observations, not live gameplay FPS.

## Build and limitations

The current normal Node 24 locked FULL build passed all 44 steps with native exit 0; the focused GL frame suite passed. The separate pre-existing mip-chain suite still fails its software per-triangle expectation (seven colours). No gate or expectation was weakened. Evidence: `scratch/runs/P0-owner1091-gl-scissor-20270102T0858/`.

The original null-mode propagation fix and the collaborator's full-window scissored-clear fix are already published. The latter removed the observed depth-wait software fallback. The propagation fix was not established as that fallback's cause.

Task evidence: `scratch/runs/owner1091-warcraft3-nullgl-20270102T0725/`. Runtime scopes have bounded native supervision and emulator-slot locks. Deadline-terminated earlier navigation scopes are retained as such; they are not normal-close successes.

## Disk cleanup and recovery

Conservative retention removed 37,489 older unreferenced log/image/receipt files (526 MiB logical). Full SHA-256 plus byte comparison allowed 43,114,496 allocated bytes of immutable duplicate hard links to be reclaimed while preserving all paths. Older closed archives/checkpoint duplicates were removed only after verified private custody; per-file recovery maps and compression round-trip hashes are retained. Active sessions, databases, source/WIP and the shared game library were preserved. Concurrent external capacity changes are not attributed to this cleanup.

Private archived evidence is retained on stopped `bx_rhk64rg2`; the current API key cannot resume it. Recovery needs an owner-authorized resume. This capability refusal was reported and no alternate route around it was attempted. The gameplay throughput run instead booted a fresh private host from authorized local assets.
