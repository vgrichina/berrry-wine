# CLI EIP tracing across a late snapshot restore

Run `trace-restore-arming-and-return-fire-collision-20261207T0948` fixes the
diagnostic arming defect identified by RF0932. A requested trace window is
applied once at the first resumed execution loop, after strict snapshot restore
comparison. Future windows wait, expired windows stay off, and ordinary exact
start/end transitions and late module resolution retain their existing paths.
No option adds no arming call. This is a diagnostic fix; a gameplay defect
requires independent evidence.

The focused source regression covers late/equal/future/expired/no-option and
unresolved requests, plus once-only arming and propagation arguments. The
maintained EIP observer and input source tests cover unchanged callback and
input behavior. Native qualification uses the exact RF0560 module and immutable
historical runtime with only this retained arming hunk and a read-only observer.
It saves an authored native fixture with tracing OFF and strictly restores full
512 MiB memory, all 4417 globals and all 19 saved part digests before STEP and
arming. Late/equal/future windows must observe two allocation generations at
one address, live movement, retirement, collider 0/1 and nested contact/damage
returns with actual PC/ESP. Independent guest writes supply counters and health.
Expired/no-option controls must record zero events. Ordinary fixture input,
serialized queries, PNG CRCs, atomic handoff, split-seven-byte ACK transport,
save/continue and normal quit are checked on actual native execution.

Historical native-v1 qualifier failure is retained: fixture input had moved
the second position from x16 to x20, while its authored expectation still said
x16. Native-v2 corrects that expectation in a new directory. Native-v3 validates
the final production arming hunk while preserving all historical directories.
The first locked build exceeded its calibrated CPU budget; its log is retained.
The unchanged second build and final locked build passed. The maintained EIP
source-span test initially required its existing exact-boundary marker; the
final fix preserves that path and adds only nine initialization lines. All
focused suites pass. Source publication `9bfd7079f` used a private index and
normal-context selected hunks; every foreign runner byte was preserved.
Publication initially needed `--add` when reconciling new owned paths into the
shared index after the successful commit. That failure log remains intact;
index completion and immediate strict-SSH pull/push then passed.

Original read-only game inspection and ordinary guest input are solely Windows
98 emulator compatibility engineering. Frozen LF20320 producers, protected UT
input, foreign WIP, automatic-review rejected actions and parts, and historical
failures remain unchanged. No Wine, Python, workers, worktrees, heavy captures,
profiles, benchmarks, guest writes, forced calls, remote box or deployment.
CPU/FPS are null because no valid performance measurement is made. Boat ID,
state, expiry, creation/deletion times and stop receipt are null.

## The original now has actual live projectile evidence

Exactly one original runtime restored DIRECT0904 S1162, SHA256
`6aba23b7b4bd73ec876da6f472c9c1b7fb0ed82fd04a2480495b767d3d1771fd`.
Exact RF0560 module SHA256
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`,
historical Git `ca763b6e73c18972e1b9a260c61f31aa08a3e84f` plus retained
296 runtime records, only the published arming hunk and read-only observer.
Absolute Node24.22.1, seed560, batch100000, 640×480, default service clock.
Actual full512MiB/one-instance4417globals/ALL19 DIGS equality passed BEFORE STEP.
Original and native saved trace flag/lo/hi are all zero; arming follows comparison.

Five released advances consumed the saved H release and established guest H=0,
controlWord0, host inputs up and queue0. One deliberate bank0 H3 pulse plus five
released settling advances spent two rounds: `[69,41]` → `[67,41]`. No more
firing or approach sweep was needed. Total S1162→1175, 13 advances, one choice,
two personally reviewed PNGs. Target A1 tile55,56 center1776,1808, record22,
health6 remained standing with enemyFlagCount1. No health/flag progress, earned
save, destruction, flag exposure or mission completion is claimed.

The observer received 1,300,000 block-entry callbacks and retained 50 records,
25 paired calls, loss0/pending0. Two allocations returned actual live objects:
`allocation-1:4340b0:1da01` and `allocation-2:4349c0:1e015`. Their copied positions
changed between allocation and target dispatch before observed retirement.
Both actual `41cbf0` calls for the identified target returned EAX0 at PC41d161,
with entry ESP074ffe1c and return ESP074ffe20. A third collider call against a
different entity also returned0. Both allocation lifetimes ended in paired
`41da30` calls, flags64→192. These are fresh allocations observed before
retirement, not stale objects inherited from the save.

Copied target-collider arguments and the exact read-only source explain the
negative vertical overlap: both live projectile shape intervals were
`[-64.18914794921875,-7.094573974609375]`; the building interval was `[0,30]`.
The initial mask passes and targetMax≥projectileMin passes. At source
41cc69/41cc6b, projectileMax≥targetMin is false (`-464950 < 0` in 16.16 units),
and the projectile shape's next pointer is null. `collision-analysis.json`
retains each allocation, copied shape/position, numeric replay and actual
PC/ESP-paired negative return. This is a source-based inference from immutable
entry values corroborated by the actual return; no interior-PC execution was
observed. It is not evidence of an emulator gameplay defect. Why this point is
sampled, or whether behavior differs on real Windows, remains unproved. No
successful original contact410b10/damage40cf10 chain is established; the native
positive chain qualifies the observer's capability only.

## Closure and recovery

All 15 guest scopes quit normally0. Native-v1's qualifier then failed as
described above, so its controller/outer1 remain historical failures; the
other controllers/outers joined0. Every stream reached EOF, gzip finish and
fsync; 38 streams decoded. Audit found all411 recorded runtime lifecycle PIDs
absent/nonrunning, subject to sampled process discovery rather than a kernel
fork census. Inputs up, queue0, one weighted slot at a time, finite900 queues,
no preemption, all slots released; minimum free home8,513,998,848 bytes.
Publication children and board watcher are joined separately. No remote box
was created; ID/state/expiry/create/delete/stop receipt are all null.

Run-folder `RECOVERY.txt`, `recover.cjs --check`, inherited binary diffs, the
published own-source patch and the owned-new-files patch retain exact recipes.
Three authored fixtures rebuild byte-for-byte; no source tree/media archive was
made. Per-game entry:
`scratch/perf-suite/return_fire_demo/trace-restore-arming-and-return-fire-collision-20261207T0948.json`.
CPU/FPS null. `result.json` is written last. Every runtime is closed: never
contact these endpoints or relaunch this original.
