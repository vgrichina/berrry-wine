# Heroes III compact2372 native uop profile, 2380

This task makes no runtime change and claims no speedup. It identifies one
concrete experiment, LDX32 window-base load reuse, but cannot validate it
under the required both-engine actual-gameplay timing contract. The exact
compact2372 route has no SpiderMonkey timing input. No new Wasm variant was
built, no microbenchmark substituted for gameplay, and no unchanged full
WARP capture was attempted. Evidence and numerical receipts are in
`scratch/runs/heroes3-uop-fast-gameplay-hotspot-20261208T2380/`; the final
`result.json` and `scratch/perf-suite/heroes3_demo/unique2380/` contain the
five fresh prepared-window USER samples, actual middle and range.

Final control USER milliseconds, in independent process order:
20372.458,25132.528,22908.738,16643.107,24422.476. The actual middle is
repeat3,22908.738ms; range16643.107..25132.528ms;210.171908257USERms per
presentation. The broad range is retained. There are zero candidate samples,
zero standalone d8 gameplay samples and zero SpiderMonkey gameplay samples.
No comparison with another box's prior CPU numbers is made. CPU is the
native process USER delta across the prepared window, including all its
threads and concurrent tier-up; compile/restore and canonical endpoint
serialization are outside it. Replay whole-process CPU was not measured.

This is Windows 98 emulator compatibility and performance engineering.
Guest instructions, flags, memory, exceptions, scheduling and ordinary
input delivery remain unchanged. The fixed work is batches1873..1985:
112batches,109 authentic presentations,53 large terrain changes and
52326.949 service-clock guest seconds. fps=guestFps is
109/52326.949 =0.0020830566674162484. It is not a CPU reciprocal or display
refresh rate. There is no deeper play or replacement window.

## Actual native profile

`perf record -e cpu-clock:u -F 997 -D -1 --control=fifo:...` samples a fresh
ordinary Node process. The prepared loop enables sampling after canonical
start verification and disables it before end serialization. Inherited
compiler threads are retained separately; the main-thread denominator is
the exact runtime PID/TID11629. The acknowledgment/disable tail is included.
All15,883 samples remain available as native leaves;14,749 belong to the
main thread. Locations are statistical samples with skid, not instruction
counts or removable CPU costs.

The main thread has8,476 TurboFan `$uop_fast` samples,57.4683% of sampled
periods. This fresh native profile has a different profiler, box and
headless renderer from prior2376's44.49% Inspector figure; they are not
combined. Liftoff and unbound/native/JS leaves remain in the denominator.
The same process's jitdump binds each selected IP to its actual function,
tier and native address. No historical function index or region base is
assumed. Fresh pinned-source compilation proves all noncustom module
sections exact and resolves index1643 as `$uop_fast` in
`src/07d-uop-engine.wat`; canonical and actual snapshot-twin function bodies
are identical.

Actual decoded dispatch tables and conservative CFG reachability give
exclusive TurboFan paths:

| Path | Samples | Main-thread period share |
|---|---:|---:|
| Loop checks/opcode load/range/table dispatch |1350|9.1532%|
| LDX32,33 |855|5.7970%|
| LDX16U,34 |502|3.4036%|
| LDX8U,36 |452|3.0646%|
| ADDI,8 |427|2.8951%|
| MOV,2 |425|2.8816%|
| Shared x87 arithmetic,98/99/105 |421|2.8544%|

Merged blocks retain all reachable labels. Liftoff samples are not assigned
to TurboFan arms. Every attributed IP lands on a decoded instruction
boundary; arm totals reconcile to the enclosing TurboFan total.

## One supported experiment, and its limit

LDX32 is the largest individual arm. In sampled Node TurboFan code, its
window-base read at+0x4aa0 is overwritten by+0x4aa4; subtraction+0x4aa7
reads the same base again. A private local could retain the checked base
within this arm, preserving read/trap order, i32 wrap, window-miss handling
and destination-store order. It must not cache anything across a guest
store, host call or another micro-op. The hottest LDX32 IP,+0x4acd, is the
destination store with273 samples; this does not price the duplicate read.
No percentage saving is inferred from LDX32's enclosing share.

Fresh standalone V8 and SpiderMonkey captures use the same canonical module:

| Engine | Tier | Function bytes | LDX32 base handling |
|---|---|---:|---|
| Node24.22.1 / V813.6.233.17-node.58 | Sampled TurboFan |24192|Read+0x4aa0, reload+0x4aa7|
| V816.1.107 | TurboFan, no Liftoff/lazy compilation |21952|Read+0x4356, reload+0x435d|
| SpiderMonkey JavaScript-C163.0 | Ion |21160|Read+0x6ea, register subtraction+0x6f1|

Full listings, native hashes, engine ELF hashes, commands and module SHA are
retained. Node's sampled native code matches its actual timing engine;
standalone d8 is a different V8 version and supplies structural evidence
only. SpiderMonkey already reuses the register. A new local can change live
ranges or spills, so neither its neutrality nor a V8 improvement is proved.

The precise blocker is **missing matching SpiderMonkey prepared-gameplay
timing**, not missing native disassembly. There is no full compact2372 WARP
input. The known127196.514USER+SYSms first presenting capture batch and
incomplete host-write authority remain prior evidence, not new measurements
or a reason to omit the fresh numerical Node receipts. A prefix replay or
an authored LDX32 loop would measure different work. Both-engine timing is
mandatory for a new Wasm variant, so this task leaves the experiment unbuilt
and does not commit speculative runtime code.

The older histogram proposal is inapplicable: pinned2fb already splits the
histogram loop and its fast-loop hook is `nop`. The current shared WAT has a
materially different loop. No shared-WIP build, foreign runtime adoption,
frozen2048/inputMSG edit, range-guard bypass, guest patch, fake clock,
forced redraw or dirty-tracking approximation is used.

## Validation and scope

All five final timing processes, the successful native profile and separate
scene/committed DirectDraw observers match all23 canonical chunks at
both endpoints, clock and delivered inputs. The observer comparison checks
every109 event, pixels and complete chain, including53 terrain changes.
The retained validation report passes46 checks and rejects
tampered ledgers. The exact pinned module passes the existing authored
uop-entry semantic test: self-modification, service/resume, budget, flags,
histogram and fault ordering. No source code changed; no shared-tree full
build is presented as validation of the measured module.

The first native-profile scope failed before gameplay because the task's
perf acknowledgment parser rejected `ack` followed by newline and NUL.
Exit1/leakedfalse is retained and excluded. A separate fresh ordinary scope
after the reader correction completed normally. Initial unprivileged perf
and missing-path diagnostic commands, and a standalone extraction missing
an explicit objdump path, are also retained honestly. No failed runtime
endpoint was reused. The first five controls overlap preparation and are
diagnostic only; the final five run after all preparation and profiling.

Prior2376 commit5fe0a05b's headless RasterCanvas result remains explicitly
scoped prior evidence: USERmiddle8709.775→7658.578ms,−12.0692%,4/5 pairs
faster. It is not this task's control or a browser/SpiderMonkey claim.
The accepted RasterCanvas patch is present in this task's pinned runtime.

Git blobs, manifest hashes and original shared inputs recover the runtime;
no source-tree snapshot or copied game media is retained. Selected2372 PNGs
are referenced rather than duplicated. Final SHA/fsync retrieval,
publication, ownership release, box archival/stop/expiry and independent
watchdog closure are recorded before `result.json` is written last.
