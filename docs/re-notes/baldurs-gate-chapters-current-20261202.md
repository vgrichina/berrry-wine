# Baldur’s Gate Chapters I–II current execution, 2026-12-02

Current gameplay is blocked by **BGCHAPTERS-CHVIDPAL-1122-20261202**. Two
finite current processes reproduce the original guest’s assertion,
`An Assertion failed in D:\Dev\chitin\ChVidPal.cpp at line number 1122`,
before character creation. No responsive gameplay, snapshot A/C/R, complete
WARP or qualified performance entry was obtained. No CPU or FPS is claimed.

Evidence is `scratch/runs/20261202-bgchapters-live/`. The first run uses the
maintained Chapters cinematic skips, menu clicks, character-generation gate,
creation sequence, Accept and Prologue dismissal from
`test/test-baldurs-gate-demos.js`, with additional named diagnostic PNGs.
It uses the registered app, the original files, full-tree VFS inclusion,
200,000 initial blocks, the maintained scheduled 2,000,000-block change,
`--time-scale=10`, and finite 300-second/1,600-batch limits. Both existing
byte-verified transition compatibility patches apply; no new guest patch was
introduced. The app has no `bigMemory` flag and each run held one any-free
shared emulator slot under native process supervision.

The first process creates the original 640×480 window titled
`Baldur's Gate - Tales of the Sword Coast`. The first dark-pixel gate matches
at batch 200; Single Player and New Game clicks run at 205 and 250. The
character-generation gate times out at 600. Its shifted batch-605 capture
(`character-creation.png`) was personally viewed: it contains the assertion
dialog, **not character creation**. The nominal Prologue capture is a teal
desktop, also personally viewed. The later Escape reaches an abnormal CRT
termination and the process ends after 914 batches; `gameplay.png` is absent.
Native exit 0 does not make this a successful acceptance.

A separate fresh 90-second/310-batch diagnostic reproduces the same assertion
with the same original executable, retained module, startup input and menu
clicks. Its API trace records MessageBoxA call 490435, return site `0x0079d3fe`.
The diagnostic’s final image is teal, not a gameplay claim. Both native scopes
finish with exit 0, no signal and `leaked:false`; their tracked processes are
gone. The earlier failed scope was closed before starting this new process.

Read-only disassembly was used solely to identify the emulator compatibility
blocker. In this exact executable, the assertion site at `0x007cc275` pushes
1122 (`0x462`). Immediately before it, `0x007cc263` loads the palette object
from the local at `[ebp-0x98]`, and `0x007cc269` compares its first pointer with
zero; a nonzero pointer bypasses the assertion. This identifies the guest’s
internal null palette-table check. The trace has **not** established a faulty
Win32 palette API return, an interpreter defect, or a supported narrow fix.
No speculative emulator change was made. This is not a demonstrated GDI
presentation-counter gap; the GDI worker’s owned files were left untouched.

All 55 registered media files remain present, total 653,010,356 bytes, and
match every prior observed SHA-256. The original executable retains pin
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
No download or media modification occurred. The canonical preparation recipe,
preparation text, acceptance-input file and earlier preparation note are
byte-exact. The canonical directory now additionally contains
`perf-blocker.json`; its recipe remains `game-preparation`, accepted only with
`allowPreparations` and refused as a measurement. It was not queued for quiet
measurement. Missing historical linked gameplay evidence remains **LOST**;
these current failures do not establish a regression from an available prior run.

The locked full `tools/build.sh` passes, as does
`test/test-baldurs-gate-compat-patches.js`. A task-local checker passes 133
media, historical-byte, native-closure, exact-twin, assertion and preparation
checks. The maintained test’s old `compileWatSnapshot` helper initially failed
before guest execution on current WATX macros (`unknown func: $store_char`).
That setup error is retained; the current runs instead use the successful
full WATX build and unchanged acceptance route. No shared source/test edit was
needed or committed.

The retained 2,622,881-byte base module SHA-256 is
`4f19a71d3996c8c91c465bec07b66437de933d57bbfa5fb634e70e113608eb66`.
The prepared snapshot twin is
`24a9ca86c4c0d50c70768663bfda5cb640320436978788c73e26879102b8970b`;
the unshared twin, exact region-map mirror, input and source patches are
pinned in `identities.json`. The twins were prepared, not used to save a
snapshot. Snapshot/WARP hashes, segment list, counts, full replay hash and
actual gameplay/presentation denominators are unavailable and explicitly null
or empty. Recovery uses the retained command vectors, module, Git revision
plus relevant binary diff/new-runtime patches, and existing hashed media;
there are no media copies or source-tree archives.

No benchmark box was created: box ID, state, expiry, creation/deletion times
and stop receipt are all null. No Wine, Python, workers or public deployment
were used. This task ends with the exact current blocker/preparation entry;
current character creation, Prologue, responsive movement and the qualified
8–12 guest-second capsule remain incomplete.


## Actual prepared Candlekeep performance numbers (2026-12-08, 2196)

Five fresh quiet-box native prepared-loop samples give **83.361
USER CPU ms/frame**, **fps 11.996017322249013** (completed publications per USER CPU
second) and **guestFps 0.11887779362815026** (completed publications per virtual
guest second). Actual middle sample is repetition 1; USER deltas
83.361,79.668,84.045,83.928,78.517ms, range78.517–84.045ms. All reuse exact
2144 initial neutral Candlekeep12980..12987, 42,063 retired blocks/8,412
actual guest ms/default service5000, saved budget1000, paused0 unchanged.
One completed640x480 DirectDraw compositor publication11849→11850 in EACH
of five SEPARATE maintained native captures is authentic; events and
canonical renderer endpoints match both2144 original/restore and all five
ordinary CPU samples exactly. No batches or fixture timings become frames.

CPU is native process.cpuUsage/getrusage RUSAGE_SELF USER delta over the
prepared loop, covering all process threads, actual WASM/hostJS/software
DirectDraw/compositor and concurrent tier-up. Boot/restore/initial compile,
endpoint checks, snapshot saves, full observers, supervisor/control/SSH
CPU excluded. Ordinary timing samples install no publication observer.
Node24.22.1/V813.6.233.17-node.58, AMD EPYC4core quiet Boat bx_gq878jsh.

Strict SSH origin is ea02b5f234e8209b9db49ac0145e39a600ec1f3a; it includes heap-index and
WAT runtime changes beyond dee29 browser-only update. Exact prepared
canonical065bad/actual snapshot twin1952 remain HISTORICAL eb3 artifacts.
Published ea02 host and CLI transferred; lib/compiler/build unchanged;
CLI diff is disabled VERBOSE exit heap-stat output only. No claim of
current-module equivalence, new current build or final-head qualification.
Individual Git blob/source/module/media/engine hashes and full relevant
diffs retained. New compile-buffer SHA interception confirms1952 in all
ten fresh processes; it does not retroactively fill2144's missing tap.

All ten successful runs ordinary CLIstop12988/runtime+supervisor0/leakedfalse.
Initial missing-clean-DLL admission refusal ended1/no leaks before timing;
retained/excluded, original DLLs supplied, then fresh scopes. Historical
2144 full512MiB/all5x4442/19 complete canonical parts/+40/PNG/inputUP and
normalQuit13021 proof retained unchanged, including outerlauncher143,
missing lock-self receipt,13 abandoned Enter/held3 warnings. Current short
stop logs separately retain held2 at exit. Full faithful original and
independent WARP record/replay/all-crossings, SpiderMonkey CPU, native guest
ExitProcess and source/snapshot/provenance compatibility remain OPEN
caveats. Physical monitor FPS and logical game FPS unknown. No dialogue,
exploration, deeper gameplay, guest mutation, new save/module or clock switch.

Numeric JSON: `scratch/perf-suite/baldurs_gate_chapters_1_2_demo/prepared-window-performance-numbers-20261208T2196.json`. Evidence: `scratch/runs/baldurs-gate-prepared-window-performance-numbers-20261208T2196/`. All49 small evidence
files retrieved SHA256-verified and fsynced BEFORE archive;382 transferred
files verified/68 shared pins unchanged. Box bx_gq878jsh ARCHIVED,
stop_cb7131b1473a3af2 COMPLETED, stopped2026-12-08T10:12:10.653Z, expiry2026-12-08T13:08:53.640Z.
Independent3h TTL,1800s batch and150/165s subprocess watchdogs. No tracked
code changes; this note records the actual measurement and its limits.
