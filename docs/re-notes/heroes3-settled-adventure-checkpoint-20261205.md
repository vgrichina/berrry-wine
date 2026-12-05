# Heroes III: verified settled checkpoint, recorder boundary cap (2026-12-05)

Windows 98 emulator compatibility engineering using ordinary emulated input
and the original game. No Wine reference behavior or workers were used.
Evidence: `scratch/runs/heroes3-settled-adventure-checkpoint-20261205T192459/`.
The prior Sea Chest / 1500 gold / gold23000→24500 observation remains valid
historical evidence in `heroes3-capture-ready-adventure-20261205.md`. This task
does not claim a new chest pickup.

The first of two fresh game sessions loaded the retained original save normally
and reached the settled Day5 adventure map. Orrin is on the boat, gold23000.
Before useful input it saved `settled.wasnap` at **batch3863**: 23,344,158 bytes,
13,831 nonzero pages, eight instances and 19 host parts. No non-hermetic
observer or lease was bypassed; no refusal occurred. Ordinary quit was ACKed,
with writer completion, both EOFs and no native leaks. The runtime nevertheless
exited1: its closing authentication audit retained UNPREPARED_FILE for
`Program_Files/D:`. The lookup's timing and caller remain unknown. Native/outer
exit0 describes shutdown only; the verified checkpoint does not establish a
successful first runtime. A future scope must resolve this lookup through the
maintained authenticated resolver before claiming a clean run.

The second session normally restored that checkpoint and automatically resaved
at the same batch. **All23 chunks are byte-exact**, including all memory,
every instance's mutable globals and all19 host parts; only META.savedAt
changed. The restored PNG is byte-identical to the saved scene. This is a
recoverable emulator checkpoint, unlike the prior incomplete guest-save gzip.
`restore-validation.json` holds the detailed comparison.

Ordinary End Turn reached Day6 and its warning. After dismissal the heavy WARP
window5051:5151 recorded a balanced west-arrow press with individual one-batch
ACKs. At the final boundary, the task's **2,000,000-byte globals sidecar cap**
rejected the second endpoint. The first endpoint already occupied1,773,018
bytes for12 instances ×4411 mutable globals; two matching records need at
least3,546,036 bytes. Runtime exited1 with ARTIFACT_BYTE_CAP at the second
append, after the last completed ACK at5150. Both EOFs and owned-process
absence were observed. Native/outer exit0 describes the driver's shutdown,
not successful game recording. No quit, further input, retry or stale endpoint
contact followed. END was written by the exit finalizer, but there is only one
original globals endpoint and no before-quit writer receipt; **the replay is
unqualified**. Strict FULL V8/SpiderMonkey was therefore not run. CPU is null;
no benchmark box was created.

The maintained Heroes runtime now supports finite atomic WASNAP outputs,
bounded streaming WARP and JSONL sidecars, and authenticated replay-scanner
workers. Its original PNG/log/journal bounds remain. A harmless actual CLI
preflight saved a snapshot and PNG, reached WARP END, closed the writer FD
before quit, and exited0 with both EOFs. Earlier harmless preallocation,
append-routing and controller-eval failures are retained and explicitly closed.
The append implementation was repaired to avoid Node re-entering patched fs
methods. Tests cover exclusive snapshot publication, output caps, malformed
write lengths, endpoint append atomicity, declared save paths, and two
12-instance/4411-global records. The existing44 runtime fixtures and locked
build are required with this change. Exact original266 hosts, module0408,
save044349 and24 media pins are preserved; the scanner addition, diagnostic
arguments and snapshot module derivative are separately authenticated.

A future separately authorized qualification should restore S3863, reach the
observed Day6 state and **save at the exact planned WARP start**, then record
from that aligned checkpoint. The canonical suite requires checkpoint batch
== work.startBatch, so S3863 cannot qualify window5051:5151. Predeclare a finite
**16MiB globals sidecar**, and preflight the expected instance/global dimensions;
the exact retained first record was successfully written twice under that
bound offline. Use the already observed boat/SeaChest route, retain small ACK
steps and require both original endpoint records plus END/writerDone before
quit. Both fresh game sessions in this task are exhausted. The separate
perf-suite preparation entry remains excluded. Historical1740 UNKNOWN,
prior outer143 UNKNOWN, the newly closed unadmitted tool143 UNKNOWN, and every
automatic-review-rejected action remain unchanged.
