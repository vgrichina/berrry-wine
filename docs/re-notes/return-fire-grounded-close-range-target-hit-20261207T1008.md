# Return Fire: close aim still reaches a below-ground collision sample

Run `return-fire-grounded-close-range-target-hit-20261207T1008` obtained a more
precise source rule, but **did not damage or destroy the flag building**. Two
ordinary bank-0 H3 pulses spent one round each, ammo69→67; A1 tile55,56,
record22 BNO_FLAG, center1776,1808 retained health6 and enemyFlagCount1. No
contact410b10/damage40cf10 chain, flag exposure, mission progress or earned
save is claimed. No emulator source defect or fix is established.

Original read-only binary inspection and ordinary guest input are Windows98
emulator compatibility engineering. Frozen LF20320 producers, protected UT
input, foreign WIP, historical failures and automatic-review rejected actions
**and parts** were unchanged. In particular RF0948's rejected cleanup and
finalization were not read, cloned, retried or completed; its missing result and
perf entry remain missing. This task has independent orchestration and closure.
No Wine, Python, workers, worktrees, guest writes, forced calls, clock override,
heavy capture/profile/benchmark, remote box or deployment.

## The closer approach and its limitation

The manual supplies W/S movement and H ground fire. Published RF0904 source
40826b fixes type7 ground pitch at71c71, approximately40°. From altitude50 a
continuous ray at range30–45 predicts heights25–12.2, within the building's
0–30 height. This estimate warranted ordinary closer aim, not a hit claim.

The first W5 pulse overshot: released position became1775.07,1721.34. Measured
reverse corrections, with position checks after each release, returned south
of the target. A single-batch S pulse missed guest sampling and moved nothing;
its input choice remains counted. At S1217 the helicopter was stopped at
1762.11395,1846.35953,50, heading1.95346069/64, bank0, all guest keys released.
Range40.79553. Using the source's alternating ±2 heading offsets, the +2 ray
passes1.6643 units laterally from center at predicted height15.7971. Fresh
PNG4 and status identify the still-standing target before fire. PNG5/current
position/status preceded the second alternating pulse. No bank or range sweep.

Both fresh lifetimes nevertheless reached the target collider at copied Z
−7.094573974609375. Their actual41cbf0 calls returned0 at41d161 with matching
entry/return ESP. Each then retired through a paired return410a3d, flags64→192.
The complete observer retained52 records,26 paired calls,2 allocations, no
loss or pending calls, across7.1M block-entry callbacks. These observations
cover actual fresh allocations, not stale saved projectiles.

## Further source rule: one delta-sized displacement before the scan

The exact original update function starts4107d0. At4109cd..4109f4 it multiplies
each velocity component by guest delta446c9c, then410a25 calls41dc00. That
routine saves old position, adds the full displacement to Z at41dc39, and
calls41d3f0 at41dcb0. For a type4 shape,41d438..41d450 invokes
`41cd20(shape,current,old)`. Its descending Z branch41cd32..41cd41 stores
`currentZ-oldZ` as shape minimum and0 as maximum. The collider subsequently
adds the **current** object Z to those offsets.

Both copied allocation/collider pairs independently satisfy
`current = allocated + velocity * 30` exactly in all three fixed-point axes.
Their Z velocity is−124725/65536, displacement−3741750/65536 =−57.094573974609375.
Thus allocated Z50 becomes−7.094573974609375. Copied shape Z offsets are
[-57.094573974609375,0], yielding effective interval
[-64.18914794921875,-7.094573974609375], while the target interval is[0,30].
The41cc69/41cc6b signed comparison requires−464950≥0, which is false; the
projectile shape next pointer is null. The update's post-move Z<0 retirement
at410a2d..410a38 agrees with the actual paired retirement return410a3d.

This explains why reducing horizontal range did not repair the vertical sample.
A continuous ray crossing the building at positive height does not describe
these copied collider arguments. `collision-step-analysis.json` retains exact
numeric replay and actual PC/ESP pairs; `pre-fire-geometry.json` preserves the
original continuous estimate and its explicit sampling limitation. This is
source-based inference corroborated by actual boundary observations; individual
interior update/shape instructions were not traced. It does not establish a
universal firing refusal, emulator clock/CPU fault, or real-Windows behavior.
Exploratory disassembly prefixes that started inside instructions are retained
and excluded; `projectile-update-function-source.txt` starts at the real prologue.

## Qualification, closure and recovery

Before the sole original, actual native fixtures reran all serialized queries,
all15 key pairs and coordinate family at actual Dequeue/Dispatch, eight
CRC-decoded640×480 PNGs, atomic handoff, split-seven-byte ACK transport,
save/continue and normal quit. Trace-OFF restored late/equal/future controls
each prove2 allocation generations with reuse/motion/retirement, collider0/1
and nested contact/damage with independent guest counters. Expired/no-option
controls produce0 callbacks. Full512MiB/one-instance4417globals/ALL19 DIGS
equality passed BEFORE STEP and trace arming on fixtures and original.

Exact DIRECT0904 S1162 checkpoint SHA256
`6aba23b7b4bd73ec876da6f472c9c1b7fb0ed82fd04a2480495b767d3d1771fd`;
RF0560 module SHA256
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`.
Immutable Gitca763b6e plus296 retained runtime records and only published
9bfd7079f nine-line arming addition/read-only observer; absolute Node24.22.1,
seed560, batch100000,640×480, default service clock. Shared runtime WIP was
not substituted. No new original snapshot was taken because health never fell.

S1162→1233:71 advances,9 choices,6 personally reviewed original PNGs. All7
guest scopes quit normally0, both detached controllers and outer supervisors
joined0; every stream reached EOF/gzip finish/fsync. Inputs up, queue0,
one weighted slot at a time, finite900 queues, all released; minimum home
free8,332,959,744 bytes. Process audit is sampled lifecycle custody, not a
kernel fork census. Publication children and watcher are joined separately.

Run-folder `RECOVERY.txt`, `recover.cjs --check`, inherited orchestration
patches/pins and the owned-new-files patch preserve recovery without a source
tree or media archive. Per-game entry is
`scratch/perf-suite/return_fire_demo/grounded-close-range-target-hit-20261207T1008.json`.
CPU/FPS null because no valid measurement was made. Boat ID/state/expiry/
create/delete/stop receipt are all null. `result.json` is written last.
All runtime scopes are closed: never contact their endpoints or relaunch them.
