# KKnD recorded-module USER CPU baselines, 2026-12-19

Twenty exact native replays completed on a quiet four-core AMD EPYC box:
five repetitions of each original-game window in V8 and SpiderMonkey.
These are repeated **recorded-module baselines**, not current-main results,
an optimization comparison or achieved browser FPS. No emulator code changed.
The older recipes' combined USER+SYS measurements are a different metric;
subtracting them from this table would not establish a speedup.

| Original window | Engine | Median USER CPU ms | SYS ms in that same sample | Presentations | USER ms / presentation |
| --- | --- | ---: | ---: | ---: | ---: |
| KKnD2, 90251..90282 | V8 16.2.67 | 1604.125 | 324.394 | 104 | 15.424279 |
| KKnD2, 90251..90282 | SpiderMonkey C163.0 | 1919.137 | 192.612 | 104 | 18.453240 |
| KKnD Xtreme, 5501..5533 | V8 16.2.67 | 1352.610 | 223.559 | 115 | 11.761826 |
| KKnD Xtreme, 5501..5533 | SpiderMonkey C163.0 | 1653.359 | 157.602 | 115 | 14.377035 |

Each median selects the actual middle USER sample among five. Its SYS counter
comes from that same receipt. CPU covers the whole native engine process and
all its threads, including startup, compilation, restore, tier-up and endpoint
verification, measured with `wait4`. It is not replay `pureMs`, a hardware
instruction counter or time spent only in the replay window. Both engines use
their default mixed compilation tiers. Presentation events are not logical
game frames. The recipes' large virtual guest-clock increments do not measure
real-time simulation or browser pacing.

## Fixed inputs and correctness

The maintained suite recipes are `scratch/perf-suite/kknd2_demo/recipe.json`
and `scratch/perf-suite/kknd_xtreme_demo/recipe.json`. Their original capture
and recovery details remain in the corresponding tracked recipe directories.
The two retained end frames were reviewed before this batch; this run replays
the existing windows and does not establish additional gameplay or combat.

| App | Recording source | Replayed module SHA-256 |
| --- | --- | --- |
| `kknd2_demo` | `b22598955f0ff3d171f1abd98084a10fc9f2b2d9` | `e523a3d22ee7e6356f37936c6d7a0701e298223c8968d9e0bf9847e7bd8b2e72` |
| `kknd_xtreme_demo` | `55020e2dee32a7239c0f46c5e8eabe9fe56a810c` plus the recipe's retained source patch | `4ede8a3d32cabd5656056ee231090613af12a4c8efb4b876ef20b7e8d44c1037` |

All 20 samples match the recorded full END hash, export/import/memory counts,
run-call count, every exported global endpoint and complete 512 MiB memory
endpoint hashes. There are no loose mismatches or changed replay settings.
The native engine identity, unchanged executable hash, observed child process,
exit 0, no signal and no descendants/leaks pass for every sample. The parent
also checked all 20 retained record/log hashes, endpoint proofs, median
selection and all nine unchanged transferred input files.

Controller and three standalone WARP JavaScript inputs come from canonical
Git `8a8bf4c55a32843aa5a54b1ca5c3d8832db0b81c`; foreign replay-core WIP was
excluded. Only the two modules, snapshots, WARP files and three standalone
replay files were uploaded. No original game binaries or repository copy
went to the benchmark box. The existing native counter is compiled there.
No new optimization variant was introduced.

## Evidence and box cleanup

Evidence is `scratch/runs/coordinator-rts-quiet-baselines-20261219T0659Z/`:
`prepared-plan.json`, canonical tool exports, `native-batch/remote/`,
`native-batch/records/rep-0` through `rep-4`, environment, CPU receipts and
`result.json`. The separate `-review/result.json` records the parent's checks.

Box `bx_kk87x9j9`, named
`wine-bench-rts-recorded-baselines-202612190711`, was created at
07:11:23.697Z. Both engine binaries are native x86-64 ELF:

- V8 `16.2.67`, SHA-256 `5ee8f8265e2adccd86c96fb6ef6be6a9b221ed65725ddd8ca4ad7e37792d887e`.
- SpiderMonkey `JavaScript-C163.0`, SHA-256 `e84347ab266321d32605e1ee816119646f25fd51f347dbd9d5383d59555485a8`.

Capacity was checked before allocation; the independent watchdog started
first and the server TTL was bounded to 10:01:23.697Z. Results were fetched
before cleanup. The box was **archived** at 07:12:41.754Z and verified
archived at 07:12:41.852Z, operation `stop_0fa706b92814ff8f`.
Deletion was not attempted; delete time is `null`. Controller exit is 0;
both controller and watchdog process entries are absent. Archived is the
owner-approved cleaned-up state and consumes no running benchmark slot.

## Space recovery used before allocation

The first prelaunch attempt stopped before allocation because available disk
was below the declared 1,650,000,000-byte threshold. That threshold was not
lowered. Sharing seven byte-identical copies across nine closed proof paths
recovered 22,859,776 allocated bytes gross. Allocation then began with
1,657,671,680 bytes available. This was not an automatic review rejection.

The exact selected paths, original metadata and recovery map are in
`scratch/runs/coordinator-closed-proof-sharing-20261219T0711Z/`;
the `-postcheck` receipt verifies every original path and full SHA-256.
The files are module/facts copies in closed Enigma9096, Anno9104,
Hyperball9120, Disciples9128 and SC3000-9136 runs. Their raw paths and bytes
remain readable; targets now share the matching anchor's inode and mtime.
Before editing **any selected anchor or target**, restore a private copy:

```sh
node scratch/runs/coordinator-closed-proof-sharing-20261219T0711Z/recover-private-copy.cjs ABSOLUTE_SELECTED_PATH
```

The recovery helper is byte-identical to the previously tested 0544 helper.
Inventory, maps and helpers are retained. Active game work, recovery donors,
previous recovery maps and frozen paths were excluded.
