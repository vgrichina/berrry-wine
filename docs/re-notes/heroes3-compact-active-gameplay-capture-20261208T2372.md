# Heroes III compact ACTIVE route, 2372

This task measures ordinary Windows 98 game input in Wine Assembly. It uses
published source `2fb6bad8e929b5d0aaeb50d9fe3e2fe6f6829104`, compiler source
`6d5fa61471d9c3bf72916e035709c1a59647fabb`, canonical module
`7c3d1f98135c50a5fdd281a0b35d48eff91c3f90f3df2e8d4fe499c9cb405436`,
and snapshot twin
`26660eeea221585c32079ae63e220beb271fc6fe7ed2a8a46318cddc50a76e7c`.
The earned 2308 seed at batch 1873 is loaded unchanged. This is the explicitly
requested source pair; no claim about a newer tip, Wasm optimization or
cross-engine speedup is made.

## New route and numbers

The fixed window is 1873..1985, 112 batches. Ordinary minimap dragging starts
at 680,85, holds the left button from 1874 to 1981, and follows a back-and-forth
path through 680,85..720,105 at one mouse move per batch. Release is followed
by a move back to 400,300. The ordinary `set-batch-size` CLI action selects
2,000,000 at 1873; the snapshot's original execution arguments are retained.
No guest memory writes, forced redraws, menus or cursor-only qualification.
The complete input sequence is in the unique2372 prepared-window JSON.

The committed DirectDraw observer proves **109 completed authentic
presentations**, sequence 276..385. A separate passive scene capture matches
all published pixel hashes and canonical endpoints and observes 53 changes
exceeding 15% of the 592x544 terrain region. They span batches 1877..1981;
there are 88 distinct terrain images and 97 distinct whole images. Completed
presentations span 1875..1984 with a maximum gap of two batches. ACTIVE
qualifies by the >=100 count alternative. The guest-rate alternative fails.

Five fresh, independent observer-free whole prepared-window process USER
samples, in repeat order, are 17053.005, 13136.477, 16029.409, 14154.528 and
17365.415 ms. Actual middle repeat 3 is **16029.409 ms**, range
13136.477..17365.415 ms; **147.0587981651376 USER ms/presentation**. SYS is
retained separately. No prior2308 CPU is reused.

Guest duration is **52326.949 seconds**, from the service5000 retired-block
clock (74755227..127082176 guest milliseconds). Thus
**fps = guestFps = 109 / 52326.949 = 0.0020830566674162484**. This abstract
clock does not establish physical display FPS or logical game-frame rate.
CPU covers all native process threads between the prepared loop tops;
compile/boot/restore and start/end canonical snapshot observers are outside
the interval. Ordinary host/compositor work, CLI input logging and concurrent
tier-up remain included. There are no in-window publication hooks, PNGs,
traces, profiles or full-state observers in the five CPU processes.

All 23 normalized canonical endpoint chunks match across the five timing
processes, the scene capture and the independent committed DirectDraw
observer capture. All seven processes exit 0 with leaked=false. Both ledger
tamper checks reject. Numeric receipts were retained before the subsequent
full-state crossing capture feasibility probe.

Hardware is the owned quiet benchmark box's AMD EPYC, four logical cores,
x86-64/KVM, Node 24.22.1 / V8 13.6.233.17-node.58; full lscpu, engine hash,
individual USER/SYS receipts and actual-middle selection are retained.

## Capture feasibility

The bounded cost probe uses the exact same new route with unchanged committed
observation helpers, including the accepted exact fused scanner from 2360.
Public API wrappers measure scan calls and retain partial crossing proofs;
no helper text, full512/all-zero coverage, mutable global, host-part,
crossing or input coverage authority is relaxed. The probe is diagnostic,
not a completed original observation or replay authority.

Final capture outcome and box closure are in the run's result.json. The
prepared numerical evidence is independently valid and must remain visible
if full capture, record, export or replay fails. Whole replay process
USER+SYS (which includes compile/restore/verification) is a separate metric;
missing replay samples are not substituted by the prepared USER numbers.

Evidence: `scratch/runs/heroes3-compact-active-gameplay-capture-20261208T2372/`.
Numerical suite evidence:
`scratch/perf-suite/heroes3_demo/unique2372/prepared-active-window.json`.
No maintained emulator or helper source changed in this task.

The cost prefix completes normally at loop top 1876 (native exit 0,
leaked=false). The first presenting batch, 1875, costs USER 126946.452 + SYS
250.062 = **127196.514 ms** for **12800 crossings** and one completed
compositor publication. The two earlier batches cost 13962.355 and 17306.014
ms combined. Across the three batches there are 16194 crossings. Retained
state is full 536870912 bytes, eight sets of 4466 mutable globals, and all 19
canonical host parts; all 23 start chunks match the prepared CPU start.

Scan calls (`coverageScan`, `crossHex`, `coverageAfter`) consume
**120398.279 ms**, **94.6553291546968%** of the first presenting batch's
USER+SYS. The unchanged helper's 900s original limit permits an average of
8035.714 ms/batch for the 112-batch route. The observed presenting cost does
not support launching a full original+independent record within that bound.
This is a measured prefix feasibility blocker, not a measured whole-route
duration or a universal lower bound. No full run or timeout increase was
attempted, no WARP was produced, and there are zero d8/SM replay receipts.
The 2368 rejected incomplete write-tracker was not reinvestigated. There is
no runnable perf-suite recipe pretending that this prefix is a full capture.

Retained evidence passes 34 numerical gates and 15 independent local receipt
checks, including full publication-chain tamper rejection. Ninety-five
selected evidence files (32,813,225 bytes including one newest end save and
three PNGs) were SHA-verified and fsynced before normal box archive.
`bx_j27rwa6c` is archived, stop `stop_f0dc3d0e6023b160` completed at
2026-12-08T19:40:30.487Z; assigned expiry was 2026-12-08T22:27:26.161Z.
Owned native processes were absent before removal of the temporary runtime,
media transports and duplicate snapshots. Git blob manifests and the
existing pinned input paths provide recovery; no source tree or media copy
is retained as evidence. No maintained code changed, so no code build was
needed for this documentation-only commit.
