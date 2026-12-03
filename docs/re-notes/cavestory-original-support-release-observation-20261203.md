# Cave Story original support/release observation, 2026-12-03

**One original route reproduced4307 and observed a support/release candidate
at normal-movement entry in parked bracket4327→4328. No new jump was pressed.**
The next step4328→4329 retained no new entry tuple, so the mandated missing
observation stop ended the window early. No launch, safe clearance, complete
4307–4343 coverage, or physics/input defect is established.

Evidence: `scratch/runs/20261203-cavestory-original-support-release-observation/`.
Only this note changes in Git. Original guest state was read to learn Windows98
WebAssembly emulator compatibility; this is not security work. No guest writes,
forced calls, patches, contact remapping, shooting, new jump, timing sweep,
second game launch or extension occurred.

Read current CLAUDE, CLI/tracing/memory/build/workflow/capture docs, the Cave Story
base execution note, [original static eligibility](cavestory-original-jump-eligibility-static-20261203.md)
and [earlier failed approach](cavestory-health-preserved-door-approach-20261203.md).
Current docs were hashed as read; no historical tracing-doc identity is claimed.
Retained controllers were read only, never invoked or copied. New bounded
controllers and all their outputs reside in this run's own directory.

## Original and execution identity

Original executable `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`:
1,478,656 bytes, SHA256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
The new preparation independently parsed PE sections/base, checked all40 exact
original instruction assertions and rederived the field operands. The runtime
checked those40 plus the earlier12 HP/recovery/position assertions at startup,
4307 and final4329; MZ/PE passed, original/runtime base=`0x400000`, delta=0,
P=`0x49e638`. Retained delta was not substituted for new runtime qualification.

Canonical module SHA256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Admission HEAD=`cbbd50b95cb346034ebcd9bc3e7d3d6c84903ce0` plus retained relevant
binary Git diff;152 compiler inputs verified. Node24.18.1/libuv1.52.1.
All435 retained original media pins matched before execution. Module, selected
maintained runtime source pins and media are checked again after execution.
These are identity checks, not a claim that every mounted file was read.

## Exact route and consumer evidence

Prepared the full retained123-command route through4343, including the earlier
pillar attempts and initial2000+700 steps, and verified its actual retained
command/ACK sequence. Executed its unchanged prefix through4307. The landmark
matched C=`0x84`, HP2, recovery0, x/y=`244340/279344`; Right and Z remained held.
New parked fields there: F=0, M=0, vx/vy=831/400, H=Q=`0x42`, T=0, J=`0x40`, G=3.

Armed one maintained ValueProbe at real normal-function entry **`0x4156c0`**,
once, max128 process-wide ordered records, no reset/rearm. Each tuple copied
actual ESP, `[ESP]` return, `[ESP+4]` A, C/F/M, signed x/y/vx/vy, H/T/Q/J/G,
signed16 HP and recovery. Parked samples and observer reports bracket each
individual step1; the records are synchronous main-instance consumer-phase
observations, not arbitrary parked grounding guesses.

Executed unchanged Right+Z20 to4327, released Z at4327, then Right step1 to4328
and4329. No further step followed the missing-observation stop. Right was
released at4329 for cleanup instead of proceeding to the planned4342 release.
All ordinary scripted/opening/controller key edges balance on exit.

| Observed consumer bracket / tuple | Original state and predicates |
| --- | --- |
|4307→4323, sequences1–16|F=0; C=`0x84`, M=0, A=1, HP2. No accepted support; H=Q=`0x42`, T=0, J=`0x40`.|
|4323→4327, sequences17–20|F=8; support present, but H=Q=`0x42`, T=0: jump still held, no new edge.|
|**4327→4328, sequence21: first candidate**|**ESP=`0x074ffc30`, return=`0x416969`, A=1; C=`0x84`, F=8, M=0; x/y=260790/294912, vx/vy=797/0; H=Q=2, T=0, J=`0x40`, G=3; HP2/recovery0.**|
|4327→4328, sequence22|Same support/release gates; x/y=261621/294912, vx/vy=831/0.|
|4328→4329|No newly retained normal-entry tuple; observed count stays22. Parked x/y=262401/294912, HP2/recovery0 unchanged. Stop, no absence inference.|

At sequence21, C&`0x80` is set, C&2 clear, M=0, A!=0, G&2 set,
F&`0x38` nonzero, F&`0x2000` clear, J=`0x40`, and H&J=Q&J=0.
The original consumer therefore observed both accepted support and consumed
jump release. **T&J=0**, so the fresh-press launch predicate is false there.
This is the first retained post-release support candidate, not an actual launch
or a promise that a later ordinary press clears an enemy. No new press was tried.
No vy threshold was added to the launch predicate. Held-gravity eligibility is
separate and conditional on reaching its original branch.

There are22 ordered readable tuples, all generation1, capacity128, suppressed0.
No replenishment, cap hit or unreadable tuple occurred. Two entries in one CLI
step followed by none in the next show why a batch is not one movement update.
The zero-tuple bracket triggered the explicit conservative stop; it does not
prove the function never ran or establish eligibility later in the window.
The bounded route ended4329, not4343. No complete-window negative is claimed.

## Validation and closure

Fresh actual-output allocation forecast reserved at least150MB for build plus
20MB evidence over the6GB floor. Before build:6,196,416,512B free; immediately
before actual CLI/game:6,201,933,824B. Full ordinary build under
`/tmp/wine-build.lock` passed all gates and unchanged budget. Maintained copied
entry observer, ordered ValueProbe, control-session and source input tests
passed; actual CLI scheduled tick/input test also passed under emulator slot1.
The build lock was released before the game; Cave Story used one weighted slot.

Independent native supervisors used finite whole-run/cleanup deadlines and
100ms disk guards at6.01GB. Build sampled minimum6,060,777,472B; game sampled
minimum6,198,706,176B, no termination trigger. Discrete samples do not certify
unsampled minima. Startup/ACK120s, actions1200s, quit20s and step<=2000 were
bounded. The controller's22-step tail stopped at its first missing observation.

One preparation syntax check caught a local CommonJS `module` redeclaration
before execution; renamed it and reran preparation successfully. This was a
new harness syntax error, not a game failure. No failed endpoint was contacted.

At4329, HP remained2/recovery0, all held keys were released without advancing,
quit ACK reported `quitting:true`, both stdout/stderr EOF and CLI exit0 followed.
Native controller scope separately exited0/no signal/no leaks; tracked owned
processes and board watchers are checked dead and locks released. Source and
binary/media postflight identities, ACK/tuple validation and artifact hashes
are retained. No screenshot was requested or used as state proof.

Exact Git identity/diff, own-note patch, unique small controllers, logs, manifests
and recovery references remain below20MB; no source tree/media/module/snapshot
copies. Only this ready note is explicitly committed with the run ID, followed
immediately by strictSSH pull/push. Artifact readbacks and `result.json` are
sealed last. No browser/WARP/perf/Boat/download/deployment/workers occurred;
box ID/state/expiry/create/delete/stop receipt are all null. Ownership is released
and the single task stops.
