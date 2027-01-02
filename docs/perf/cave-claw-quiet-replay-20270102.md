# Cave and Claw: quiet native replay CPU baseline

Run: `scratch/runs/P1-cave-claw-quiet-replay-20270102T1345/`.
All 20 native samples passed strict full replay, exact END/crossing counts, both
512 MiB memory boundaries and all 6,312 mutable globals in each of two instances.
Five separate engine processes per game/engine produced these medians:

| Original clip | Engine | Median CPU, ms | CPU ms per recorded presentation |
|---|---|---:|---:|
| Cave 2500..3000: 10,000 guest ms, 499 events | V8 |4397.257|8.812|
| Same Cave clip | SpiderMonkey |3974.436|7.965|
| Claw 2525..2645: 9,718 guest ms, 63 events | V8 |1961.898|31.141|
| Same Claw clip | SpiderMonkey |1900.450|30.166|

CPU is whole native engine-process `wait4` user+system, including startup,
compilation, restoration, tier-up and verification across all engine threads.
The combined-CPU middle repetition retains its actual USER/SYS pair; component
medians are not combined. Native ELF identity, independent process observations,
normal exit and no descendants/leaks passed for every sample. Every executed
shell script was retrieved and matched to the pinned plan.

Hardware: AMD EPYC, 4 logical cores. V8 `16.2.103`, SpiderMonkey
`JavaScript-C163.0`, installed through jsvu. Canonical tail module SHA256:
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`.
Both snapshot-prepared recordings use module SHA256:
`27922c0fd94635f428ca6d863af2f1234a52286e485296ed811dcf791c4e15a3`.

Sources: [Cave original](../re-notes/cave-earned-weapon-onward-busy-20270102.md)
and [Claw original](../re-notes/claw-serial-recorder-20270102.md). The retained
gzip files were authenticated and decoded without changing their WARP bytes;
only modules, WARP segments and three maintained replay libraries were uploaded.
The existing bench-box native counter/observer/replay/retirement helpers were
used. No game binaries, source tree, input scripts or captures went to the box.
The pinned `raw-plan.json` and `run-batch.cjs` recover the batch from those
originals; full native stdout/stderr, scripts, custody and termination receipts
are in `native-batch/remote/`.

These are raw fixed-work replay CPU measurements, not achieved browser FPS,
logical frames, an optimization win or a formal perf-suite qualification.
Original host rendering/audio work is not established by replay CPU. Independent
seed restore qualification and formal capture/suite gates remain open. No
release-speed pass is inferred from this table.

Box `bx_upmv9thn` / `wine-bench-cave-claw-202701021346` was created
2027-01-02T13:46:44.335Z, server expiry 16:36:44.335Z, and verified archived
13:48:30.106Z after all 101 expected results were retrieved. Stop time:
13:48:29.839Z; receipt `stop_0258c007736af5d7`; delete time: null. The independent
watchdog ended normally. No old box was resumed.
