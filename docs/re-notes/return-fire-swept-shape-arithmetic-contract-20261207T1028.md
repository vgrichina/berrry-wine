# Return Fire: observed swept-shape integer contract

Run `return-fire-swept-shape-arithmetic-contract-20261207T1028` confirms the
previous RF1008 Z operand inference with actual interior instruction, flag,
store and return observations. **No emulator defect or source fix is proved.**
One ordinary bank0 H3 pulse spends ammo69→67; target A1 building22 at55,56
retains health6 and enemyFlagCount1. No contact/damage, destruction, mission
progress or earned save is claimed. A real Windows VM reference is required
before changing timing or attributing this behavior to emulator compatibility.

Read-only original inspection and ordinary guest input are Windows98 emulator
compatibility engineering. Frozen LF20320 producers, protected UT input,
foreign WIP, historical failures and automatic-review rejected actions **and
parts** remain unchanged. RF0948 rejected cleanup/finalization, its missing
results/perf entry and old endpoints were not accessed or completed. No Wine,
Python, spawning workers, worktrees, guest writes/patches, forced calls,
clock override, heavy capture/profile/benchmark, remote box or deployment.

## Actual shape-builder instruction observations

Two fresh allocation lifetimes independently enter41cd20 with three actual
stack arguments: shape, current position, old position. The old-position pointer
is442850, the game mover's retained old vector; current points to the allocated
projectile+40. Their old vectors exactly match their own allocation records,
and each current−old equals its signed velocity×30 on every axis. These are
allocation tokens, not raw-pointer links to historical projectiles.

Both old Z words are3276800 (50), and both current Z words are−464950
(−7.094573974609375). At41cd35, opcode `2b 41 08` subtracts `[ECX+8]` (old Z)
from EAX (current Z). At41cd38, EAX is−3741750 (−57.094573974609375), and
arithmetic flags masked by08d5 are0084, matching independent host x86 hardware.
`79 0c` JNS sees SF1 and falls through to41cd3a. Completed store epochs identify
four-byte stores at41cd3a to shape+10 with0, and41cd41 to shape+0c with−3741750.
Both functions return at actual41d455 with entry/return ESP paired by+4.
All32/33 instruction callbacks and each completed output-store width are retained.

X/Y deliberately execute the opposite subtraction order, old−current, at41cd52
and41cd71/41cd7a. The actual X branches differ between the two projectiles and
produce the independently expected signed intervals. The Z order is therefore
an actual asymmetry in the original code and execution, rather than a reversed
host interpretation of SUB. Original opcodes come from the unchanged, hashed
PE; PC/register/store observations are live. No live code-byte capture or
unobserved instruction execution is asserted.

The next actual target41cbf0 entries copy the same completed shape words and
current positions. Z offsets[-57.094573974609375,0] combine with current Z to
give[-64.18914794921875,−7.094573974609375], below target[0,30]. Both actual
collider returns are EAX0 at41d161, with paired entry/return ESP. Both lifetimes
retire through actual410a3d, flags64→192. The complete observer retains50 records,
25 pairs, two allocations, loss0/pending0 across1.3M callbacks. The original
collider's interior comparisons were not traced; its copied intervals and
actual return do not prove every unobserved branch or a universal firing rule.

## Actual delta producer and clock boundary

Three actual418944 producer entries have previous/current game tick pairs
1380389/1382798,1385172/1387519 and1389849/1392235. All exceed the game's cap30.
Actual CMP/JGE observations show the fall-through41895f copy of cap to EDX.
The selected table word is1966080 (30 in16.16), remainder0; ADD/SAR16 yields30.
Completed four-byte stores at418974 write446c9c=30,41897d update the accumulated
counter, and418985 preserve remainder0. All three return at actual4124fd.
No clock clamp, forced delta, guest write or original code alteration was used.

The static import table corrects an early progress-message name: IAT47b54c is
**WINMM.timeGetTime**, not GetTickCount. The normal original clock-reader branch
425696 calls that millisecond API and performs unsigned SHR4 before storing
446cac. Delta is subsequently a capped/table-scaled game quantity, not a direct
millisecond API return. Alternate clock mode42568d exists. The clock-reader
branch and API completion were not individually observed here, so neither its
actual branch selection nor an API timing defect is claimed. The default CLI
service clock is an abstract CPU-service model, not measured physical hardware.

## Independent native qualification before the sole original

NEW native fixtures use the exact shape and delta arithmetic bytes with
independent known rising/falling/equal/signed-overflow operands, capped/uncapped
and fractional-remainder cases. Instruction/store mode is armed at the same
actual roots as the original; this does not rely on WC0940's incomplete
block-only coverage. Each required interior PC, SUB result/SF/JNS choice and
completed store width is checked against independent exact integer semantics.

A small host x86 hardware oracle separately executes SUB, reverse SUB, IMUL,
x87 FILD/DE E9 FSUBP/DE E1 FSUBRP/FCOMPP/FISTP32. The guest fixture executes the
same x87 cases, including integer-conversion overflow; outputs/status bits and
two/four-byte stores match the hardware oracle. BigInt supplies modulo32 and
signed fixed-point arithmetic checks; host Math is not FP ground truth.
This is focused ISA evidence, not proof that every original x87 path executed.

Maintained trace-OFF late/equal/future controls pass two allocation generations,
reuse/motion/retirement, positive/negative synthetic collider and nested damage
controls with independent guest counters. These controls qualify observation;
they do not establish original positive collision. Expired/no-option controls
remain silent. Serialized queries, all15 key pairs and mouse-coordinate family
reach actual native Dequeue/Dispatch; eight CRC-decoded640×480 PNGs, atomic
handoff, split-seven-byte ACK transport, save/continue and strict restore pass.
Full512MiB/one-instance4417globals/ALL19 DIGS equality passes before STEP and
arming, on fixtures and original. No frozen producer was changed.

Native-v1's two VMs quit normally, then its maintained qualifier fails because
an old hardcoded second-position expectation saysx20 while the independently
saved fixture position isx18. Added instruction work changes fixture sampling.
That failure remains intact. NEW native-v2 corrects only the task-local qualifier
using the independent fixture vehicle position and adds hardware x87/flag checks;
all six scopes pass. The first offline analysis also failed on an unrelated
collider with a null second shape; analyze-v2 guards that optional shape and
passes without contacting a runtime. Both earlier scripts/failures are preserved.

## Identity, closure, recovery and required reference

Exact DIRECT0904 S1162 checkpoint SHA256
`6aba23b7b4bd73ec876da6f472c9c1b7fb0ed82fd04a2480495b767d3d1771fd`;
RF0560 module SHA256
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`.
Immutable Gitca763b6e plus296 retained runtime records and published9bfd7079f
arming addition/read-only observers; absolute Node24.22.1, seed560,
batch100000,640×480, default clock. No shared runtime WIP was substituted.

S1162→1175:13 advances, one choice, two personally reviewed original PNGs.
All nine VMs quit normally0. Native-v1 controller/outer1 remain the historical
qualifier failure; native-v2 and original controllers/outers join0. Both EOF,
gzip finish and fsync pass for24 streams; all234 sampled lifecycle PIDs are
nonrunning. Inputs up, queue0; ONE weighted slot at a time, finite900 queues,
no preemption, all released; minimum home free8,132,820,992 bytes. Lifecycle
sampling is not a kernel fork census. Publication children/watcher join separately.

Run-folder `RECOVERY.txt`, `recover.cjs --check`, inherited binary patches/pins
and the owned-new-files patch preserve exact recovery without a source-tree,
media archive or new original save. Per-game entry:
`scratch/perf-suite/return_fire_demo/swept-shape-arithmetic-contract-20261207T1028.json`.
CPU/FPS null because no valid performance measurement was made. Boat ID/state/
expiry/create/delete/stop receipt are all null. `result.json` is written last.
All endpoints are closed and must never be contacted again.

The exact unsupported behavior is the original game's negative Z swept offset
relative to its already moved current point, together with capped delta30.
Please obtain a real Windows VM run of the unmodified demo: one ordinary ground
shot from altitude50, actual allocation velocity, timeGetTime/game ticks/delta,
and41cd20 arguments/SUB flags/output stores/return. That would distinguish
state/timing differences from the same original arithmetic. Do not repair
this game behavior by changing emulator arithmetic, clocks or guest memory
without a demonstrated contract defect. Wine is not an allowed reference.
