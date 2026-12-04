# Heroes III next performance target, 2026-12-04

The portable fixed-work batch is eligible without original media. The retained
early-movement replay passed five repetitions on each engine. **A particular
movement/presentation CPU bottleneck is not yet established.** The one next
target is the guest map-reconstruction controller `0x40e090`, reached through
`0x40e4e0` before the walk's screen update. Its cost must be measured before
changing it or its emulator paths. No optimization or runtime change was made.

Evidence: `scratch/runs/20261204-refill-h3-performance/`. The requested
`docs/re-notes/heroes3.md` does not exist; the game index read was
[heroes3-demo.md](heroes3-demo.md). This is Windows 98 emulator compatibility
and performance engineering; guest instruction addresses and ordinary movement
evidence describe the emulated original game. No new guest disassembly, input,
game/browser route, original-media transfer or local performance run occurred.

## Fixed work and CPU

The unchanged maintained `tools/bench-box.js plan/run` receives the original
Heroes III, Pharaoh working-well and Worms 2 current-producer recipes. It uses
five repetitions on each native engine and explicit `cpuMetric:user+system`.
Only pinned wasm/WASNAP/WARP and three standalone WARP runtime tools are uploaded;
the existing CPU counter is compiled through orchestration stdin. No repository,
game media, source tree, capture bundle or `/dev/shm` workspace is transferred.
The pending original-media remote exception is neither needed nor presumed.

Heroes III is the [post-gate-repair movement capsule](heroes3-post-gate-repair-movement-20261203.md):
batches **5682–5782**, **300 run calls**, **10,000 guest milliseconds** and
**eight presentation events**. Original boundary guest clocks are
573900→583900 and main frameEnds 303→311; other recorded instance counters
remain zero. MARKs are batch boundaries, not frames. The original producer
reviewed early Orrin ground travel; this is not a complete walk or browser
presentation measurement.

| Engine | Median CPU ms | USER / SYS ms in selected receipt | CPU ms / guest second | CPU ms / presented frame |
|---|---:|---:|---:|---:|
| V8 16.1.50 | 3488.508 | 2546.725 / 941.783 | 348.851 | 436.064 |
| SpiderMonkey C162.0 | 3030.772 | 2138.967 / 891.805 | 303.077 | 378.847 |

The median selects the middle **sum** of whole native engine-process wait4
USER+SYS counters, all engine threads, including startup, compilation, restore,
tier-up and final verification. V8 selects zero-based repetition 1; SM selects
2. No independently selected USER/SYS medians are added. All individual samples
and selected receipt arithmetic are retained in `verification.json` and
`batch/remote/`. These are absolute fixed-work costs on this historical module,
not window-only CPU, physical FPS, steady-state throughput or a speedup.
Different engine versions/hosts preclude a regression claim against older notes.

Exact retained identities:

| Input | SHA-256 |
|---|---|
| Recipe | `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732` |
| Recorded snapshot twin | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` |
| Snapshot | `93fd1a9738e0055466238437a535504736da47fc3fa9dd6680c999fe141638e1` |
| WARP, no segments | `ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e` |

The producer's incomplete actual runtime-read journal and concurrent
`lib/snapshot/session.js` drift remain explicit limits. Replaying those exact
bytes does not establish a current-build or unchanged-source qualification.

## Why this one target, and what is missing

The [byte-backed redraw graph](heroes3-walk-redraw-callpath-static-20261203.md)
places map controller `0x40e090` before `0x5903d0`'s regional screen request.
A reached complete nested traversal considers 21×19 cells, with additional
gated passes; the subsequent walk rectangle is 608×544. This distinguishes
potential map reconstruction from a surface-copy request. It does **not**
establish that every pass executes, pixels are rewritten, or CPU is concentrated
there. The [live service observation](heroes3-walk-wait-service-observation-20261203.md)
found already-due walk wait entries and screen-update service callers, but its
256-record ordered budget was exhausted before sampled walking. Neither
unordered call totals nor already-due deadlines establish a CPU share.

The precise prerequisite for calling this a CPU bottleneck is a sampled CPU
profile of this exact eligible movement WARP/module, with a binding from actual
native code ranges to that module's function identities and explicit unknown
samples. Preserve the fixed-window boundaries and a plain strict control;
attribute map/render work versus dispatch, Miles/audio and replay overhead.
Obtain matching native disassembly and engine/tier identities before selecting
any emulator optimization. No missing original game media or remote-media
approval blocks that portable replay/profile prerequisite.

Existing native reports were checked rather than promoted into current evidence:

- The [four-game CPU census](../perf/multigame-cpu-census-20261202.md) explicitly
  withdraws all shares and rankings because of actual compiler-input provenance.
  Its historical Heroes III `$uop_fast` share cannot select an optimization.
- The [opcode-cache candidate report](../perf/uop-fast-shared-optimization-20261202.md)
  records V8 15.7.57 TurboFan and SM C158.0 Ion disassembly: both retain stack
  traffic and grow code. It had zero qualified gameplay pairs and no timings;
  its modules are different and include excluded foreign WIP. Nothing was rerun.
- The [six-arm report](../perf/uop-six-arm-20261202.md) records both engines'
  native code for runtime twin `9fcc3744…`, not this replay's `81160253…`.
  Its reported raw native identity/ASM files are absent locally (the directories
  are empty). `source-audit.json` records those missing paths. The reports
  establish neither matching current code nor a hot operation in this window.

The [committed-return primitive](heroes3-committed-return-events-20261204.md)
and [Worker readout](heroes3-worker-return-readout-20261204.md) retain at most
eight transfers, invalidate overflow/uop/code16 coverage, and do not prove the
target instruction executed. The [MAIN command integration](heroes3-main-boundary-command-implementation-20261204.md)
was documented as foreign-dependent uncommitted source. These do not close
executed-substep/timestamp/TICK correlation or identify map CPU cost. A future
browser pacing diagnosis still needs that authenticated join; it is separate
from profiling the already portable fixed-work WARP. No observer/host work is
included here.

## Host and closure

Assigned box: `bx_4n37bsy2`,
`wine-bench-heroes3-performance-next-202612040857`, AMD EPYC, four visible cores,
x86-64 KVM. Engines use default mixed tiering; V8 adds its recorded snapshot
blob and `--experimental-wasm-return-call`. `batch/remote/environment.json`
retains full lscpu, engine ELF hashes/versions/flags and counter identity.
The runner enforces the shared two-box limit, starts an independent finite
watchdog before allocation and requests a 10,200-second server TTL.
Creation: **2026-12-04T08:57:52.146Z**; expiry: **11:47:52.146Z**;
hard watchdog deadline: **11:57:46.365Z**, all December 4 UTC.

All **30/30 strict FULL replays** and independent arithmetic/input verification
passed. All **121 unique remote result files** were retrieved and hashed before
STOP. The runner verified **archived** at **09:01:43.579Z**, stopped at
**09:01:43.168Z**, operation **`stop_dfe78efa9666d0ff`**. A separate metadata
GET at **09:01:58.122Z** independently confirms the assigned ID/name and archived
state; it reports creation **08:57:51.832Z**, 314 ms before the allocation
response's creation timestamp above. Both observations are preserved. Deletion
time and receipt are null; no deletion was requested. Runner, finite board
watcher and independent watchdog have exited. Full receipts are in
`verification.json`, `independent-stop.json`, `batch/stop-receipt.json` and final
`result.json`.
The note is the only tracked change. Validation rechecks all thirty strict FULL
replays, all uploaded input hashes, the middle combined-CPU receipt and both
denominators. No full build is required for this documentation-only change.
Git plus `relevant-git.diff` and `own-note.patch` preserve source evidence;
inputs remain at their original retained paths. The task reserves 500 MiB,
keeps actual local free disk above 6 GB and starts no workers. Resource closure,
publication and ownership release precede the final run result.
