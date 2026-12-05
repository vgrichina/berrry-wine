# Heroes III: bounded preparation allocation investigation

The transient runtime disk blocker remains unresolved. No guest was launched,
menu or map viewed, save loaded or buoy order sent. This is Windows 98 emulator
compatibility work; conditional input was guest-only.
Evidence: `scratch/runs/heroes3-progress-20261205T1140/`.

The 1118 scope refused before supervision at 6,030,241,792 bytes free. The 1129
scope reached ACK600, with 100 pending, then refused at 6,054,215,680 against
6,060,000,000 required. Its closure reported 6,183,796,736 free: a global
129,581,056-byte recovery. Those global samples do not establish which process
allocated or released the space. Historical endpoints were not contacted.

## Proven allocation and small harness fix

The original 1129 run occupies 420 KiB of allocated blocks. Recovery uses
in-memory Git output, not a source-tree staging copy. Initial fresh preparation
allocated 36,864 bytes for module recovery, 212,992 for host evidence and 12,288
for pin evidence. Global free-space deltas were -36,864, -217,088 and -16,384.

A second bounded preparation observation sampled statfs, owned-directory block
counts and regular file descriptors of its process family every 100 ms. The
three stages produced 7, 27 and 5 samples, with minimum free space
6,170,284,032 bytes and maximum owned allocation 372,736 bytes. No owned regular
FD was caught open at a sample boundary; this says nothing about sub-100-ms
files. No large preparation staging allocation was observed. Runtime ephemeral
allocations remain unobserved, and unrelated global changes are not attributed
to this worker.

The controller's stdout log duplicated successful replies already represented
by commands.jsonl and acks.jsonl. The owned stdout-log.cjs now suppresses a
successful reply only when the controller has persisted its ACK record. It
retains errors, malformed replies, unpersisted replies, partial final lines and
UTF-8 across chunk boundaries. Replaying the historical startup log saves
639 bytes (2,746 to 2,107). Tests cover chunk widths 1, 7 and 4096 plus failure
and unpersisted replies. This fixes a proven duplicate allocation; it does not
remove or explain the 129.6-MB transient blocker. The changed controller has
not been exercised against a new guest.

The initial test caught UTF-8 corruption, corrected with StringDecoder. Its
initial shell also continued into offline recovery after that test failed;
no supervision or guest followed. Subsequent sequential preparation uses
set -euo pipefail and per-stage status assertions. The injected-failure check
confirms later-stage execution stops.

## Identity, admission and closure

All 153 repaired0408 module sources, 266 current host dependencies, three native
helper dependencies and the original eight harness files plus three new helper
files were reconstructed before any supervision. All 52 qualified pins match.
Node remains /usr/bin/node v20.20.2; the module SHA-256 is
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`.
The authentic044349 progress save is 36,620 bytes, SHA-256
`1d294594804e3335e9be28b6c5993c5eafb0f1883d98a10a5ae57dee6ab92909`.
The controller retains original mounts and its post-queue identity check
before dependent require. That checkpoint was not executed: no queue or
supervisor was started. TWO weighted ANY900 admission was unused.

At the eligibility decision, free space was 6,171,738,112 and the live
whole-batch requirement was 6,070,000,000, leaving 101,738,112 bytes. This is less
than the historical 129,581,056-byte global recovery, whose ownership and peak
are unknown. The conditional requirement that a proven allocation fix establish
live headroom was not met. The existing guard was not weakened and did not
refuse in this task. No unchanged failing boot was attempted.

No new runtime, source-tree copy, large staging, capture bundle, WARP, WASNAP,
CPU measurement, local performance timing, guest patch or cheat was created.
Both existing perf recipe hashes were checked unchanged; status is
not-measured. All qualified/open inputs, SQLite and automatically rejected
actions are preserved. No automatic review rejection occurred. Preparation
child processes closed; no emulator slots or native supervisors were started.
A publication-only board watcher is closed separately. Box ID/state/expiry/stop
receipt are null. Only this owned documentation note is published; the tested
harness remains in ignored evidence with its exact new-file patch. No production
code change requires a build. Ownership is released and result.json is last.
