# Heroes III first recorded step: scanner wait boundary (2026-12-05)

Windows 98 emulator compatibility investigation. No guest patch, Wine
reference, benchmark, box, worker or production change. Evidence:
`scratch/runs/heroes3-first-recorded-step-stall-20261205T220619/`.
The successful Sea Chest1500 reward, gold23000→24500, disappearance and
immutable S5346 from the preceding unrecorded scope remain valid and unchanged.

## Located boundary

The historical failed n=5 recording has **13,413 import calls and 1,851
export calls** in its flushed prefix. It has entered the main instance's
`run`, completed 4,451 `midi_stream_service` crossings, and continues polling
input. Its final buffered event is incomplete; the last flushed event is not
a native stack or the currently executing import.

The recovered original recorder (`record.js` SHA-256
`92e4c41c18af5220f925db2bd0ee2d65a926b4f6d7a0c6b4c023d134f17068af`)
uses heavy export synchronization and impure import synchronization.
`midi_stream_service` is deliberately a known writer: completing a MIDI buffer
can set guest MIDIHDR flags. It performs a full memory absorb before, and a
full memory diff after, every such crossing. With512MiB memory the4,451
completed calls alone require8,902 full-memory comparisons. This is logical
scan coverage, not measured memory traffic or CPU performance.

A fresh normal S5346 restore with unchanged execution configuration starts
with a byte-identical complete WARP SNAP prefix to the prior aligned evidence:
all512MiB, all14 actual instances and all4,411 recorder globals (4,410 saved
plus zero run-depth). The restored PNG and globals sidecar are byte/exact-value
identical. A queued ordinary mousemove(599,300) precedes **one n=1 step**.
That step also exceeds180s; completion is UNKNOWN, last ACK5346. No resend or
later command follows it.

Sixty bounded `/proc` samples span118s of that pending step. The main thread
is sleeping in `futex_wait_queue` in50 samples, and runnable with that wait
channel in one more. Four worker threads remain CPU-active, consistent with the four scanner
slices identified in the runtime worker-request records. Individual worker
thread IDs are not independently mapped to JavaScript stacks. Across these
samples the WARP file stays58,720,256bytes and all process I/O counters stay
unchanged. The full globals endpoint was already published before control
admission. Together with guest crossings in the partial WARP and the preserved
scanner implementation, this locates the observed blocker at **recorder
memory-scan synchronization inside the first guest run**. There is no evidence
of blocked writer I/O or instance-global serialization at that boundary.

**Remaining limitation:** no live scanner-generation counter or JavaScript
native stack was recovered. These samples do not distinguish a particular
stuck generation from repeated slow completed scans, identify the exact live
import, or prove a recorder protocol defect. `perf` is unavailable at kernel
`perf_event_paranoid=4`; `/proc/.../syscall` returns EPERM. The existing V8
profile starts at5346 but its stop boundary is never reached, so there is no
completed profile. No permission settings, identities or checks were weakened.
No speculative optimization or production fix is justified by this evidence.

## Reproducer and scope accounting

`inspect-log.cjs` parses the historical partial log and the new compressed
partial without executing it. `failed-log-boundary-detailed.json` and
`one-step-log-boundary.json` retain event counts, names, open calls and partial
event offsets. `recorder-reproducer.cjs` loads the authenticated original
recorder sources and executes an authored64KiB one-instance wasm fixture with
a no-write MIDI service import. Existing bounded progress diagnostics prove
two full scans around that import (plus the run export's before/after scans),
with zero changed memory bytes. This functional regression passes; it uses a
serial scanner and makes no original-game equivalence or speedup claim.

The exact persistent immutable nonce controller first passes on a harmless
actual CLI fixture, including atomic exclusive publication, consumed balanced
mouse edges, END and closed writer before ordinary quit/native0/bothEOF.
Original runtime remains Node20/module0408/source266 plus the same scanner
supplement; save044349/prepared24 media and historical evidence are unchanged.

There are two fresh original processes total, each with600s runtime,
180s admission/ACK and780s admission+runtime bounds under global weighted
slots and native supervision. The first correctly refuses restore because
`--host-census` changes its execution fingerprint; no step or normal restore
occurs in that scope. Its native exit is1 with both EOFs. Earlier launcher
path/artifact-declaration errors occur before any original process and are
retained separately. The second normally restores once and receives n=1.
Its game runtime closes after UNKNOWN with SIGKILL and both EOFs. Native
supervision subsequently stops the driver during closed-artifact copying when
the conservative1.56GB disk guard trips (sampled1,541,693,440bytes, above the
owner's1.5GB floor). Closed evidence is recovered without another game run.

The62,914,560byte new partial WARP is retained as `standard/gameplay.warp.gz`;
full decompression SHA/size verification precedes redundant raw-copy removal.
It has one endpoint and no END, no completed profile and no writer-before-quit
receipt. It remains excluded from FULL V8/SpiderMonkey and canonical loading.
No roughly10guest-second capture is attempted while the blocker remains.
No small-block-budget experiment is run. Box ID/state/expiry/create/delete/
stop receipt and CPU are null. Closure/publication receipts and compact
`result.json` are written after owned process and watcher cleanup.
