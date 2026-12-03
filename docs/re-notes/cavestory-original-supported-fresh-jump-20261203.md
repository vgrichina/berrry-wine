# Cave Story original supported fresh press, 2026-12-03

**One fresh original run reproduced the support/release candidate at4328 and
pressed ordinary Z once while Right remained held. Launch is UNKNOWN.** The
first subsequent bracket4328→4329 retained no new normal-entry tuple, triggering
the required stop. HP stayed2/recovery0; no negative vy or upward displacement
was observed. This does not establish a failed jump, an emulator defect, or safe
enemy clearance.

Evidence: `scratch/runs/20261203-cavestory-original-supported-fresh-jump/`.
Only this note changes in Git. This is Windows98 WebAssembly emulator movement
and input compatibility investigation of the original game, not real-user input
capture. Read CLAUDE, CLI/tracing/memory/build/capture/workflow guidance, the
[base execution](cave-story-current-execution-20261202.md),
[static eligibility](cavestory-original-jump-eligibility-static-20261203.md) and
[support/release observation](cavestory-original-support-release-observation-20261203.md).
Stage identity was unnecessary; no loaded-stage disassembly or contact analysis
was repeated. Historical controllers were read-only references, never invoked
or copied. The new small controller uses maintained `test/control-session.js`,
`lib/value-probe.js` and `tools/native-supervise.cjs`.

## Verified execution basis

Canonical `build/wine-assembly.wasm`: **2,624,624 bytes**, SHA256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The prior run's90 artifact pins, successful full ordinary locked-build log,
build status0 and native receipt exit0/no leaks were verified in place. Current
`verifyBuildProvenance()` passed all152 compiler inputs, compiler identity,
build transformation fingerprint and canonical artifact identity. The required
observer exports and runtime sources match the successful prior run exactly.
No necessary rebuild was identified, so no rebuild or rebuild admission occurred.

Preparation HEAD: `eb5b2c3bc8eaedfc92d608a5afa3af7129c820f3`, branch main;
the retained successful build's source basis is
`cbbd50b95cb346034ebcd9bc3e7d3d6c84903ce0` plus its retained diff, not the new
documentation HEAD. `preparation.json` records every compiler input hash,
compiler SHA256 `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`
and build fingerprint
`ff91f594b6ff9153d607b9372c378c1876319f6952c7164647611e15967cbcf1`.
`source-pins.json`, `source.diff.gz` and the Git status identify exact current
runtime sources and foreign host/recorder/scanner/keyboard WIP. All17 selected
pins matched postflight; foreign WIP was untouched. No source/module/media tree
was copied. Recovery uses Git plus the retained diffs and referenced canonical
artifact/build provenance.

Original executable: `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`,
1,478,656 bytes, SHA256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
All435 retained media pins matched before and after execution. Fresh static
checks verified52 original instruction spans. Fresh runtime checks at startup,
4307,4328 and final4329 verified those52 spans, MZ/PE, preferred/runtime
base=`0x400000`, delta0, P=`0x49e638` and HP/recovery/position operands. No
retained mapping substituted for fresh runtime assertions. Node24.18.1;
800×600, batch size100000, explicit batch clock20ms, entropy42, cooperative
runner, original compatibility patches disabled. Exact argv/environment are
in `command.json`.

## Actual ordinary attempt

The unchanged retained prefix includes initial2000+700 steps and the earlier
pillar attempts. At4307 it matched C=`0x84`, HP2/recovery0,
x/y=`244340/279344`; Right+Z remained held. One ordered normal-entry probe was
armed at original VA`0x4156c0`, max128/no rearm, copying actual ESP/return/A,
C/F/M, signed x/y/vx/vy, H/T/Q/J/G, signed16 HP and recovery. Each step1 has
parked samples and an observer report; batch brackets are not movement updates.

The retained Right+Z20 segment was executed as20 step1 commands to4327, followed
by ordinary Z up and Right step1 to4328. Both freshly observed candidates
matched the prior operands exactly:

| Consumer bracket / sequence | Actual state |
| --- | --- |
|4327→4328 /21|ESP=`0x074ffc30`, return=`0x416969`, A1, C=`0x84`, F8, M0; x/y=`260790/294912`, vx797/vy0; H=Q=2, T0, J=`0x40`, G3; HP2/recovery0.|
|4327→4328 /22|Same predicates; x/y=`261621/294912`, vx831/vy0.|

These establish active/normal/control-enabled movement, accepted support
F&`0x38`, no F&`0x2000`, ordinary Z mask, and consumed release H&J=Q&J=0.
T&J=0 at these entries, so neither tuple is a fresh launch. Only after matching
them did the controller issue **one ordinary Z down at parked4328**, retaining
Right. The key ACK is not launch proof.

The first post-press step4328→4329 retained **zero new normal-entry tuples**:
observed count stayed22, generation1, capacity128, suppressed0. No next step
was admitted. Parked4329 has C=`0x84`, F8, M0, x/y=`262401/294912`,
vx780/vy0, HP2/recovery0, H=`0x42`, Q2, T0, J=`0x40`, G3. Thus the original
held field changed, but there is no newly retained consumer T&J/support tuple
and no negative vy/upward displacement. The missing tuple is the precise first
blocker. It proves neither no movement nor no normal-function execution, and
does not classify a later possible edge. The eight-batch allowance was cut short
after one batch; end4329<=4336. No timing sweep or second launch occurred.

## Validation and closure

Validation matched **199 command/ACK pairs** against actual raw reply IDs and
values, exact unchanged prefix and26 ordinary tail commands. All controller
key edges and scheduled opening edges balance. Right and Z up were ACKed at4329
without advancing. Their guest-side release consumption remains UNKNOWN:
the final parked H is still`0x42`/Q2/T0. Host balancing is not misrepresented as
another consumed release or movement update.

One final `final.png` was retained and personally reviewed: the character is on
the narrow pillar in the cave, with the surrounding enemies/terrain visible.
The capture supplies visual context, not a jump or safe-clearance proof.
`quit.json` separately records actual `quitting:true`; stdout/stderr EOF and CLI
exit0 followed. Native supervision separately exited0/no signal/no leaks. Its
tracked PIDs and slot-holder PID were absent after closure; weighted slot1 was
released. No failed/UNKNOWN endpoint was contacted.

Maintained control-session framing/ACK/deadline checks passed, including18
elapsed-deadline cases; ordered-probe checks passed8/0, and new controller syntax
checks passed. Preparation first had a CommonJS `exports` redeclaration syntax
error before execution; it was recorded and corrected. No game failed or
launched during that error or those checks.

Run/evidence admission reserved25MB above the6GB floor. Independent native
deadline1450s/cleanup1470s, 100ms disk guard at6.01GB, startup/ACK120s,
action1200s, quit20s and step/batch/output bounds were finite. Native minimum
sampled free space was6,161,154,048B with no trigger; samples cannot certify
unsampled minima. Evidence stays below5MB, with compressed bounded logs and
one final capture. No snapshot/fullsnapshot/WARP/timings/Boat/download/media or
module copies, shooting, doorway extension, guest writes, forced calls, source
edits, workers, deployment or rejected-action retries occurred. Box
ID/state/expiry/create/delete/stop receipt are all null.

Only this tested note is explicitly committed with the run ID, followed
immediately by strictSSH pull/push. The own-note patch, publication receipts,
artifact hashes and readbacks are retained; `result.json` is written last.
Ownership and owned processes/locks/slot are released; this single task stops.
