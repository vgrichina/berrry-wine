# Spelunky Classic v1.1 (Derek Yu, 2008/2009 freeware)

App id `spelunky_classic` (`lib/apps.js`; prepared for release 2027-01-01). Download, hashes and
licence terms: `test/binaries/SOURCES.md`, section "Spelunky Classic v1.1".
Evidence: `scratch/runs/20261124-spelunky/` and
`scratch/runs/20261124-spelunky-route/` (title → level 1).

Current owner-requested normal-play measurement:
[2026-12-20 cadence and top-cost report](spelunky-normal-play-20261220.md).
The completed tutorial sample is 134 actual GM steps / 24.58497 s =
5.4505 steps/s on the shared, no-GPU software-rendering Boat box. This is
diagnostic evidence, not a hardware full-speed or quiet CPU result. The
completed run was reviewed without repeating it.

## Counting GameMaker steps (2026-12-16)

Open `?app=spelunky_classic&threads&perf` and read **GM STEP** for completed
runner steps per wall second. **PRESENT** counts guest graphics submissions.
Neither measures distinct images or physical display refreshes. In four
headless Chrome samples of the moonlit intro, GM STEP was 30.0/s while
PRESENT was 60.1–60.3/s and canvas uploads were 29.5–30.0/s.

In the headless WebKit tutorial cave, three six-second windows averaged
24.2, 30.5 and 27.8 presents/s. At the end of each window the HUD's
rolling two-second GM STEP readings were 12.1, 15.2 and 7.9/s respectively
(`webkit/win{1,2,3}.json`, `b.perf.logicalFps.fps`). Other Safari tabs
and a video encode were active. Use this run to interpret the counters,
not as a clean browser comparison.

In the GM8 loop, `0x53e8b8` calls the step/draw routine and `0x53e90a`
uses the room speed to calculate the step period. Once per guest second
the code at `0x53ea1f` publishes the count through the pointer stored at
`0x58f3d8` and resets the local accumulator. Both paths reach
`0x53ea3a inc dword [ebp-0x24]`. Counting visits to the increment avoids
mixing guest and wall clocks. The CLI branch-clock probe counted 220
increments between steps 10 and 230. Evidence is under
`scratch/runs/20261216-spel-tick/` (pin.json, trace.txt, browser.png).
An explicit present cap uses the logical marker for pacing.

Run `node tools/gm-version.js --step PATH.exe` to find candidate addresses.
The signature also matched Viriax at the same address, Castle's GM5 and
GM7 builds at `0x4cb772` and `0x540bb6`, and EFMB, Hydorah and Verminest
at `0x607a90`. Only Spelunky was verified at runtime here. Check each
binary before enabling its marker. Unknown or ambiguous signatures yield
no address.

## WebKit level: render Worker presentation (2026-12-12)

Evidence: `scratch/runs/20261212T1040Z-spel-webkit/`. In Playwright WebKit on
the M1, the level ran at ~42 presents/s against 60 in Chromium. The render
Worker was saturated (drain ~790 ms/s) and the guest waited on it
(`gpsSyncWaitMs` ~7 ms per present). Almost none of that was drawing (~210
draws, 4–5.5 ms). Most of it was handing the 960x720 frame to the page: first
a 2D copy of the WebGL canvas, then postMessage of a WebGL ImageBitmap with
long WebKit-side stalls. The render Worker now drops the copy and times the
bitmap transport against readPixels + transferred buffer on live frames. It
keeps the cheaper one: WebKit picks pixels, Chromium bitmap. Pixels and bitmap
frames are byte-identical (60 live frames in each browser). See
[browser-perf.md](../browser-perf.md) ("WebKit render Worker").
Interleaved laptop A/B (base b38bff54a against the fix, 2 runs each, three
10 s level windows per run, load 3-6, attribution only): WebKit went from
41.3-43.3 to 49.0-54.4 presents/s. Render drain fell from 784-811 to
404-451 ms/s, and `gpsSyncWaitMs` from 6.6-7.7 to 0-0.4 per present. The
level is now bound by the guest slice (16-18 ms per present), not the
render Worker.

## WebKit first cave and normal input (2026-12-11, task 3504)

Evidence: `scratch/runs/spelunky-webkit-first-level-compatibility-fix-20261211T3504/`.
A fresh maintained Playwright 1.58.2 WebKit/WPE 26.0 browser, registered
`spelunky_classic` and original media passed Loading, the intro screens,
the SPELUNKY title room and the START door into the first actual tutorial
cave. Navigation followed reviewed screens: Enter advanced the intros,
Left approached START until “PRESS UP TO ENTER!” appeared, and Up entered.
Default Workers, audio, renderer and clock settings were retained. No guest
code, media or saved state was patched; no clock or execution cap was changed.

Reviewed cave screenshots show the player at approximately (454,390) on entry
and (598,486) on the lower floor after normal Right input. The original
“PRESS Z TO JUMP” prompt was visible. Normal Z then lifted the player to
approximately (604,460), with the feet visibly above the floor. The key was
released and the run stopped immediately after this bounded proof. The fresh
scope's audio Worker 2 became ready both before the title and at cave entry;
this is a worker-lifecycle observation, not an audible-output claim.

The served Wasm SHA-256 was
`72fb2663391bc40ff2eac5e6dfc0c68cdfa965c02f4369878e36df3a79ca45c9`,
compiled canonically from all committed WAT inputs at `89e228f4e`, retaining
`fdf3c5b58` unchanged. The shared checkout also contained unrelated foreign
getter WIP. Intended JS interception used unversioned patterns, so it does
not establish exclusion of that WIP from versioned host-JS requests. The
launch-time foreign diff and exact driver are retained; this proof must not
be described as a wholly clean committed-JS run. No new emulator repair was
justified by the successful route.

Earlier scopes remain separate: one failed before guest launch because the
maintained WebKit executable was absent; after recovery, another reached
START but logged a Worker 2 readiness timeout and became unresponsive around
cave entry. That scope was terminated, closed without leaks and never reused;
its runtime/harness cause remains unproved. The successful fresh scope had
no such readiness failure. Its normal Stop released memory and retired guest
and renderer, then closed browser and server; two worker cancellation errors
occurred after Stop. Native supervision exited 0 with no leaks. Node 24 locked
build, browser-thread fatal-report regression and LoadPE caller gate passed.
This establishes the bounded WPE cave/input route only, with the source and
earlier-failure limits above.

## Level: where the guest main thread's CPU goes, and the CopyRecord tail (2026-12-12)

Run `scratch/runs/20261212T0120Z-spelunky-gm/`. Box = Boat x86, 4 vCPU.
Route = rtd, `--branch-clock --d3d9-gps=null`, window 28401 → 29400 from a
28400 snapshot.

- **Headless lockstep is bound by the music thread, not GML.** With
  `--threads` (each guest thread in its own `worker_thread`) and
  `--cpu-prof-window` on the node main thread (the guest main thread),
  the window ran 21.0 s wall:
  - guest main thread: 62% idle, 5.9 s wasm, about 2.0 s host JS;
  - tid 2 (supersound): 67% wasm. Most of the whole-process
    `$th_fpu_mem_ro` (12.6%) is this thread.
  
  So a single-instance `--cpu-window` A/B mixes in the mixer, and
  main-thread gains show up diluted.
- **Guest main thread wasm, by part** (5.9 s, 384 presents ≈ 192 GM steps,
  about 31 ms wasm + 10 ms host JS per step on V8 x86):

  | Part | Time | Share |
  |---|---|---|
  | `$uop_fast` | 2.08 s | 35% |
  | Tier entry/exit: `$uop_run`, `$branch_end_at`, `$th_uop_enter(_opt)`, `$bx_hot_bump` | 1.11 s | 19% |
  | Delphi/GM folds: `$th_delphi_rtti`, `$gmf_run`, `$d_move_run`, `$dfold_tick`, `$gmf_coll` | 0.62 s | 10% |
  | Threaded handlers and everything else | ~2.1 s | 36% |

  No one function holds a 3× lever. The 19% entry/exit is the `poor`
  programs (p50 one block per entry) re-entering around each fold call.
- **Fold calls per window** (counter deltas):

  | Fold | Native | Fallback |
  |---|---|---|
  | CopyRecord | 2.31 M | 56 k |
  | FinalizeRecord | 712 k | 57 k (7%, was 32% in §31) |
  | InitializeRecord | 634 k | |
  | Move | 133 k | |

  Each fold call ends a µop program, because 07e marks every `$dfold_at`
  entry unsupported. Fold fallbacks are no longer a lever.
- **Landed: CopyRecord's trailing Move runs natively** (fold op bit 0x800).
  A Value record has fields after its string; for those the fold used to
  resume the guest at the trailing `call Move` (entry+0x110). That cost
  three more threaded block entries per CopyRecord: the CALL block,
  Move's fold head, and the pop×4/RET block at entry+0x115. Now the fold
  copies the tail through the same checked Move, charging that path's
  exact count: CALL, Move's blocks, Move's RET, and the tail's transfer.

  Exactness and cost:
  - Exact: identical API calls (7,128,442), presents (436), draws and
    block counts in all 6 window pairs. Snapshot routes agree at 28400.
    `test/test-delphi-fold.js` passes under both clocks and at every
    budget.
  - Window CPU, 6 concurrent pairs, whole process: cycles median −1.25%
    (4 of 6 faster, range −5.6..+3.3%) and instructions −0.23%. This is
    inside the box's usual noise, and no null arm was run.
  - Native code ($th_delphi_rtti, arm64): SM Ion 11456 → 12228 B and V8
    TurboFan 22816 → 23392 B. No x86-64 capture, because the box has no
    SpiderMonkey shell and no d8.
- **Next lever (not built): fold entries as µop service ops.** The aim is
  that a trace calls through CopyRecord, Init and FinalizeRecord instead of
  exiting at each one. Pair it with `--uop-opt 0x4000000`, the SEH
  `push fs:[r]`, whose §31.4 gain on Spelunky was eaten by exactly these
  unsup exits (8.2 M → 24.7 M).

  The bound on what it can win is the 19% entry/exit share plus part of
  the 10% fold-dispatch share. That makes it a 1.1–1.3× lever, not 3×.
  3× needs the GML tree walk itself (0x52786c / 0x5277c0 / 0x5265a4 /
  0x527530) evaluated natively, which means exact per-path branch-clock
  charges through the recursion and the builtin-var getters.
- **Built and measured 2026-12-12: the service op does not pay**
  (`docs/uop-tier-design.md` §39). It is `--uop-opt 0x10000000`, off by
  default.
  - Inside programs it runs 132.6 M helpers per window and declines 12.8 M,
    exact. Enters fall 191.3 M → 102.1 M.
  - Window instructions go up by 0.31% over ctl, and up by 1.4% over the
    SEH push alone. The main thread's wasm time moves −2..−4%.
  - The blocks that now run in the tier cost what they cost threaded, so
    tier enter/exit was never the 19% of instructions the profile
    suggested.
  - The SEH push (0x4000000) alone is −1.04% instructions, exact. It is
    now on by default (mask 0x66ffdb7).

## Level per-frame cost and the music thread's code cache (2026-12-11)

Evidence: `scratch/runs/20261211T1710Z-spelunky-level/` (`raw/` census,
`box/` CPU profiles, `browser/` WebKit HUD). Box = Boat x86, 4 vCPU; rtd
route under `--branch-clock`, gameplay window 28400 → 29400 from a 28400
snapshot (the benchmark route above).

- **Main thread (tid 0), one window:** 96.8 M block entries, 462.7 M guest
  instructions; 53.4% of them run in the µop tier, 46.6% threaded. Of the
  threaded share: poor 34.8%, head-unsupported 31.4% (mostly the Delphi
  fold heads `System.Move` 0x4030a8, `_CopyRecord` 0x40674c,
  `_FinalizeRecord`/`_InitializeRecord` 0x4064e8/0x406418, which run
  natively), live 16.6%. The hottest non-RTL callees are the GML tree walk
  (0x52786c 5.6%, 0x527530 4.1%, 0x5265a4 4.1%, 0x5277c0 4.0% of insns).
  Main-thread x87 is only 3.7% of threaded instructions; its largest block
  is a double→float copy at 0x4a361f (17 × `fld m64; fstp m32`).
- **Whole-process CPU profile** (V8, both threads, since headless runs them
  on one JS thread): `$uop_fast` 45%, x87 threaded handlers ~14% (mostly
  the supersound mixer on tid 2, see the mixer section below), everything
  else ≤ 1.7% each.
- **The music thread thrashed its code cache.** tid 2 (`supersound.dll`'s
  streaming thread, a guest Worker in the browser) outgrows a worker's
  default 16 page indexes: 1.02 M block decodes and 49 k index-arena-full
  page evictions since boot, ~850 k decodes per 1000 gameplay batches. With
  `expandedWorkerCodeCache: true` (page-index layout 2, as heroes3_demo /
  warcraft3_demo) it is 4.8 k decodes and 2 evictions, `$decode_block` goes
  from 329 ms to 2 ms of the window's profile (total 24.14 → 23.58 s), and
  Stats / d3d9 counters are identical (3,718,024 API calls, 540,208 draws,
  2302 presents). Six rotated rounds of whole-run CPU: base mean 24.53 s,
  expanded 24.37 s, a base-equal null arm 25.66 s — inside the box's noise;
  the gain is the deleted re-decode work, and in the browser it lands on
  the music thread's Worker, not the guest main thread. Now set in the
  registry.
- **WebKit (Playwright WebKit 26.0, headless, Linux box, Threads on):** the
  scripted keys did not leave the title/desert room (`browser/webkit-150.png`),
  where it ran 12.8 presents/s (≈ 6.4 GM steps/s) at ~1.0 M blocks/s, with
  no WebGL (d3d9 software raster, `rasterTiles.flushMs` 15 s of 100 s).
  Not comparable to a Mac Safari session with a GPU; the Chromium arm
  of the same harness crashed. The 2026-12-08 conclusion stands: the gap
  is guest CPU (JSC ≈ V8 on the same wasm), and a level still costs about
  3× what 30 GM steps/s allow.
- **What is left:** the GML interpreter itself. 70% of expression roots are
  numeric-only subtrees (census above); a numeric subtree evaluator, or
  folds for the tree-walk heads listed above, is the remaining lever of
  the size needed. The µop tier's `poor` verdicts (399 heads, 16% of all
  main-thread insns) are the other one.

## WebKit loading: exact LStrCmp fold (2026-12-11, task 3484)

Evidence: `scratch/runs/spelunky-webkit-loading-string-compare-fix-20261211T3484/`.
This supersedes the earlier notes-only loading conclusion below. The emulator
had no fold for the Delphi System._LStrCmp routine at 0x405d44. Game Maker's
loading-time name scans call it tens of millions of times. In the actual
registered original WebKit/WPE 26.0 browser, 41 of 120 runnable PC samples
landed inside its 162-byte body. Files had arrived, the main yielded zero,
and its sibling remained explicitly suspended; this was execution work.

The same committed source baseline (17f5119b) and a single-file Delphi fold
overlay were compiled through the canonical compiler and served at the
normal module URL. Original media, default Worker/thread/audio/render settings
and ordinary clock policy were retained. Baseline response SHA-256:
`b5609c822e4fc5bed7a95c0681d8e506dc1d04741a64fa095d2dcf7803509d88`;
fold response: `c7f458c9f692cce11026f41ecf5c6b38f5ad41408cd22221beff40016cb389c2`.
The bounded 150-second baseline was still Loading at 1,372,880,337 retired
blocks. The candidate reached D3D/intro with 88,867,278 native compare calls
and no compare fallback. These are shared-box observations, not a final
loading-time benchmark. Default block-clock work collapses under this fold
as under existing Delphi folds; the branch-clock work is exact. Do not compare
the two block totals as equal guest work or as an instruction-count speedup.

Id 29 checks the complete original 162-byte body (FNV-1a 0xdc61e116, no
masked operands), registers all its bytes for code-write invalidation, and
uses the existing RET/fallback continuation. It does not depend on a filename
or app id. The native implementation reproduces EAX/ECX/EDX, preserved GPRs,
path-specific arithmetic flags and each branch-budget boundary. Embedded NUL
is data; comparison uses counted lengths and unsigned bytes. Nil and allocated
zero-length strings differ only as the original routine specifies. Refcounts
are untouched, including literals and zero/unique/shared references. Reads use
ordinary gl32, including the original final dword read, rather than assuming
a contiguous guest-to-Wasm mapping or writing through read-only sources. A
minimum extent above 64 KiB falls back to keep native work bounded. It retains
the existing fold contract for below-ESP scratch, faults and interior
breakpoints, documented in the Delphi fold section below.

The extended `test/test-delphi-fold.js` compares the original interpreter
against the fold, including ASCII/high bytes, every dword/tail difference,
prefixes, nil/zero, refcounts, 15,639 small branch-budget cuts, uop on/off,
sparse allocations, physically split adjacent guest pages and the real shared
heap authority with writes forbidden. Source/header bytes remain exact.
Changing a byte before or after decoding invalidates the fold. A separate
original-body control passes 11,856 invocations in both V8 and WebKit/JSC,
including six budgets and both uop modes. These are interpreter differential
controls, not a Windows-reference claim. The new suite fails against the old
fold implementation because native comparison coverage is absent; the final
candidate passes, including 1,920 sparse/split/shared/read-only calls and
code-write invalidation before and after the first decode.

The g2w/shared/split memory paths did not show a wrong translation or a
string-result bug. Existing assignment/release/Move folds simply did not
cover this routine. The actual browser reports Wasm tail calls enabled;
removing repeated interpreted dispatch/flags/stack work is the concrete
repair. V8 TurboFan and SpiderMonkey Ion disassemblies of d_lstrcmp are
retained as structural controls (different inlining/code size); neither is
claimed as JSC machine code or proof of its active optimizing tier.

A bounded WebKit fixed-work diagnostic invokes the same original 128-byte
counted strings 100,000 times per arm, including NUL and high bytes. All four
off/on/on/off arms return the same checksum and 7,300,000 branch-clock blocks.
Own WebKit WebProcess CPU ticks (100 Hz) were 210/40/20/70 ms total USER+SYS;
these include JavaScript setup and tiering, are coarse and affected by warmup.
They demonstrate reduced CPU work without changing results; they are not a
quiet-box benchmark, FPS result or Safari/M1 performance claim.

The final ordinary WebKit/WPE scope uses main `e7ed52e2822634a5f64e5d9ebff14bec3fac60ec` with only
the final Delphi source overlaid, `?perf`, default settings and the registered
original media. The response SHA-256 is `72fb2663391bc40ff2eac5e6dfc0c68cdfa965c02f4369878e36df3a79ca45c9`.
It reaches the full SPELUNKY / START / SCORES title room; the reviewed
`ordinary2/room-check.png` and `room-after-left.png` show the player moving
left from about desktop x1218 to x1110 under an ordinary held Left key.
The key is released and the game is stopped there, without entering a level.
The outer scope exits zero with leaked=false; guest memory and CPU/render
Workers, browser and server are released.
Audio stays enabled; the guest audio Worker is active and sleeping/working
normally. Audibility was not assessed. The native original also reaches the
cave intro (1,272 D3D presents), closes cleanly, and keeps its suspended
sibling; its planned batch-23000 input was not reached, so it supplies no
input claim.

An earlier instrumented input scope reached the moonlit intro but later
reported guest Worker 2 not ready within its existing 20-second bound. That
observation and healthy outer cleanup are retained, not counted as title
acceptance. The final ordinary scope uses no RPC census or guest-Worker
Inspector polling and starts that Worker normally. This difference is an
observation, not a proved diagnosis of the earlier timeout. A preceding
ordinary harness attempt never launched a guest because its debug-only
Launch button was hidden; the fresh run invokes the existing launcher.

## Current browser loading investigation (2026-12-11, task 3188)

Evidence: `scratch/runs/spelunky-browser-loading-stall-20261211T3188/`.
The reported loading stall was **not reproduced in headful Chrome
151.0.7922.108 on this Linux box**. No emulator repair is justified by this
observation, and it does not establish Safari/M1 correctness.

The first ordinary browser launch used a fresh profile, the registered
original manifest, default Threads/render/audio settings and
`?debug&perf&rpc-census`. The stored Threads preference was NULL and the
running backend was a guest main Worker. EXE and supersound hashes match
SOURCES.md. All manifest inputs are hashed in `media.json`; none were patched
or replaced. The actual fetched module was
`6594a90111bdce1320232bdbcf1c8c60288fef302a1d22340c71327fc0f7a419`.
It includes another worker's pending stock-text changes over main
`d37b087d24f132c89a2209f729b516f66af8836b`; `baseline.diff` and
`compiler-inputs.json` identify this separately from committed main.

A separate fresh scope excludes that WIP. The canonical compiler reads all
157 WAT inputs from committed main `d37b087d24f132c89a2209f729b516f66af8836b`
and serves the resulting bytes in memory at the default module URL. The
actual browser response hash is
`3b382d190182d2d1bc0b1ecf3d3068971d1a34f45b582d81af69dcb08e96b922`;
`committed-main/committed-build.json` retains the input hashes and recovery
recipe, without a module archive. Host/browser JavaScript has no working
diff. With the original registered media and no guest input, Loading passes
and the intro advances to 528 presentations. The reviewed
`committed-main/final.png` shows the original story text. The main thread is
runnable while its sibling is explicitly suspended (`suspendCount=1`).
Both the native receipt and outer tool exit are zero, with `leaked=false`;
guest memory, CPU/render Workers, browser, server and profile are released.
The title/input observations below belong to the separate WIP-module run.

During the splash the guest main's sampled yield is zero, its PC changes,
and retired work rises from 44,700,959 to 1,870,786,538 before D3D starts.
There are no GPU doorbells in that loading window. The registered files have
already arrived; this is guest loading work, not an observed asset-fetch,
guest-thread or renderer wait. The typed RPC timing rings retain bounded
clock-publication/read and slice observations without adding clock reads or
changing deadlines. They do not prove QPC/timer behavior on the owner device.

The browser then renders the intro and title. Native XSendEvent Return
down/up pairs skip the remaining intro; a two-second Left hold visibly moves
the title player left. `title-check.png` and `title-after-left.png` are the
reviewed pair. The supersound Worker starts at `0x865d06`; subsequent voice
ring refreshes and presentations continue, without a recorded page/Worker
exception or fatal report. The final observation has 2,356 presentations.
Audio is enabled and voice activity is observed; audibility was not assessed.
No level or deeper-play route was needed.

Default WebGL initialization is unavailable in this Chrome environment:
the render Worker reports the unsupported `experimental-webgl` fallback
attempt and selects the existing software executor. No renderer override was
used. This materially limits comparison with hardware WebGL on Safari/M1.

The ordinary browser's stop releases guest memory, retires CPU/render
Workers, closes its server and removes its profile. Its native receipt is
exit 0 with `leaked=false`; the outer execution tool returned 143 for an
unknown reason, so that wrapper remains **UNKNOWN**, not a clean wrapper
pass. Its closed endpoint was never reused. Earlier scopes record a lock
refusal (no browser started) and an aborted local-port collision; neither is
a game result. Later investigation uses a separate fresh scope and an
OS-assigned port.

The Node 24 locked full build and the existing browser Threads fatal-report,
CLI register-fingerprint and scheduler-formatting tests pass. These are
baseline checks, not FAIL-before/PASS-after evidence for a new runtime fix.
The missing observation is a **current stalled owner-device run** with exact
browser/device/build, last console/Worker error, and loading/clock/producer
state. The older Safari silent exit and `_CIlog` trap in the later sections
must not be substituted for that observation. No clock, memory, wait, timeout, guest media,
configuration or readiness behavior was changed.

## CLI scheduler diagnostic formatting (2026-12-11, task 2936)

The released 2924 after-profile records 199 self samples in
`describeSchedule`. Its CLI callsite inspected every batch and eagerly
formatted the complete text and signature, although only state changes and
periodic unchanged rows were printed. `lib/cli-schedule-diagnostic.js` now
compares freshly observed primitive diagnostic fields and formats only rows
that will print. It retains no guest objects, exports, memory views or state
used for execution. All yield/wait/EIP reads still occur in their original
order, including unprinted inspections through service-clock facades. Each
eligible thread's sleep decision uses the original one Date.now observation;
formatting never rechecks a deadline. Periodic rows use the latest inspected PC.

Focused tests check exact text/signatures, native and worker state transitions,
worker in-flight/idle, suspension, thread additions/removals/ID replacement,
wait-handle changes, deadline crossing, custom clock observations and the
real service-clock facade's full read/work trace against the former code.
An explicit oracle confirms zero hex conversions across 100 unprinted wait
inspections while retaining every EIP read. Four deliberate regressions are
rejected. The prior register-fold regression and seven other focused files
pass; the Node 24 locked full build passes with the new helper's required
read-only census addition.

Evidence: `scratch/runs/spelunky-schedule-formatting-20261211T2936/`.
The short original default 1000-block/640x480 Loading smoke makes **100000
inspections and formats six emitted rows**, rather than 100000 full rows.
All emitted scheduler lines (including periodic latest PCs), guest execution
and Delphi counters match released 2924 exactly: **18804 API calls**, zero
presentations, same suspended sibling and same loaded module
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`.
The supervisor exits 0 with `leaked=false`. This confirms equal loading work
and progress only; no new first-play/deeper-cave route, capture/replay,
benchmark box or CPU/FPS/speedup claim. Initial builds stopped at the new
helper census entry and its missing pending-ownership field; both are fixed
without changing gate policy.

## CLI loading register-array removal (2026-12-11, task 2924)

The always-run CLI stuck detector constructed an eight-register array and
iterated it once per batch. The released 2880 CPU profile has samples at this
fold; a fresh original 1000-block/640x480 Loading probe counted **100000 array
iterations in 100000 batches**. `lib/cli-register-fingerprint.js` now computes
the same ordered i32 fold directly, with the same eight live export reads in
the same order. The corresponding fresh probe counts **zero** register-array
iterations. This removes one concrete piece of repeated host work; it does
not establish how much of the earlier CLI self time it accounted for.

There is no retained register, memory, process or export-function cache.
The regression compares 10000 register sets with the former implementation,
checks signed boundaries and equal-register cancellation, then changes live
memory, grows its buffer, replaces a facade function and switches export
sources. It also compares the real service-clock facade's ordered calls,
retired work, clock readings and modeled input/publication effects. Four
deliberate regressions (XOR, stale source cache, extra read and reordered
registers) are rejected. Existing actual CLI input-event, finite-wait stuck,
service-clock/WAT-clock and guest-clock tests pass, as does the Node 24 locked
full build.

Evidence: `scratch/runs/spelunky-host-overhead-20261211T2924/`. Both bounded
original Loading runs load module
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`
and finish 100000 batches at the unchanged default budget, screen and service
rate. Scheduler EIP samples, guest execution counters, Delphi fold counters
and **18804 API calls** match exactly; the suspended sibling stays suspended.
Both native supervisors report exit 0 and `leaked=false`. These short smokes
show continued loading work, with zero presentations; they do not repeat or
extend the existing first-play verdict. The after-run CPU profile is retained
for diagnosis only. Shared-box elapsed times, especially with the before
array probe collecting stacks, cannot support a CPU or speedup claim.

## Fresh-main native initial gameplay (2026-12-11, task 2892)

**PASS: title → START → tutorial cave, first movement and jump.** Evidence:
`scratch/runs/spelunky-native-20261211T2892/`. No emulator, renderer, clock,
audio, asset or control-setting change was needed. This is a guest Win98 input
compatibility observation, not a browser latency, display FPS or deeper-play
claim. The first START leads to the tutorial, not Mines 1-1.

The fresh native CLI used Node 24.18.1, the registered software executor,
`--screen=1024x768 --batch-size=100000`, the unchanged default service clock
at 5000 blocks/s, and `--control-stdin --frozen --trace-input-dispatch`.
No renderer override, intro skip, state write, snapshot or stuck-threshold
override was used. Source baseline `556894174`, empty relevant binary diff,
all 157 compiler inputs and the actual pinned module
`04160ae19f0adaf6e4857ccc02194f715e2c663bcb67fab97eeb63f7c61c3f34`
are retained. The Node 24 locked full build passes and reproduces that module;
the existing source-only production input-trace regression also passes.

Original `readme.txt` documents Left/Right walking and Z jumping; original
`keys.cfg` maps Left/Up/Right/Z to 37/38/39/90. Up at START follows the
documented original route above. All input used ordinary renderer
`keydown`/`keyup`, with no direct message posting or guest-state manipulation.

| Checkpoint | Ordinary input / actual batch | Reviewed visible result |
|---|---|---|
| Title | No input through 23000 | Player stands at right, around desktop x871; START is at left |
| START approach | Left down 23000, up 23500; settle through 23520 | Player stands at START, around x254 |
| First level | Up down 23520, up 23580; advance through 23880 | Tutorial cave entrance; HUD 4 hearts, 0 bombs, 2 ropes, $0 |
| First movement | Right down 23880, up 23900; settle through 23930 | Player moves from entrance near (104,238) to lower floor near (237,335); tutorial welcome text appears |
| First jump | Z down 23930, up 23935; stop at 23940 | At 23935 the same player is visibly airborne near (237,295), above the floor |

The live game window is `0x10005`, generation 5, process 1000/thread 1;
it has focus at the title and final observation. The harness's hidden
`mainHwnd=0x10001` is not the focused game window. Actual keydown/keyup
dequeue and `DispatchMessageA` batches are respectively Left **23001/23501**,
Up **23521/23705**, Right **23881/23900**, and Z **23930/23935**, all routed to
`0x10005`. The delayed Up release is observed, not inferred from its requested
batch. Trace IDs correlate dequeue with focus routing; dispatch correlation
remains unavailable, as documented in `docs/cli-run.md`. At 23940 all eight
edges have been dequeued/dispatched, host renderer/scheduled/pending queues are
empty, and `physicalUp=true`. The five retained PNGs are title, settled START,
tutorial entrance, settled first movement and airborne jump.

The run stops immediately after this verdict, with ordinary CLI quit,
guest/controller/supervisor exit 0 and terminal native receipt
`ordinary/scope/receipt.json` reporting `leaked=false`; tracked identities and
the receiver are absent and the emulator lock is released. An earlier boot
was deliberately canceled at batch 10000, before any input, when a delayed
board update revealed overlap with UT's diagnostic. Its separate terminal
receipt records SIGTERM and `leaked=false`; it was never reused. The successful
fresh run began after UT's actual closure. This does not alter task 2880's
separate literal-default wrapper-143 **UNKNOWN** scope, which remains unknown.

## Fresh-main Loading diagnosis (2026-12-11, task 2880)

Evidence: `scratch/runs/spelunky-startup-20261211T2880/`, main
`a2ec9631a82e3a4ff43fe1e4f6b99eaa2aa88915`, pinned module
`04160ae19f0adaf6e4857ccc02194f715e2c663bcb67fab97eeb63f7c61c3f34`,
Node 24.18.1. No runtime or app-setting change was justified. The software
executor selection and finite-wait progress fixes from tasks 2648/2676
remain effective.

Two unattended routes distinguish the documented reproduction from literal
CLI defaults. Both use the default service clock/rate, original assets,
registered software renderer, no input, and no clock or renderer overrides:

| Route | Bound and result | Actual work / process CPU |
|---|---|---|
| Documented `--screen=1024x768 --batch-size=100000` | 200 seconds, batch 22312; title room with START/SCORES and player; 2702 presents, 669566 draws, zero declines/dead executor | Main batch counter 2082265793 blocks; 4388458 API calls; whole process 197.21 user + 6.02 system seconds |
| Literal defaults: 640x480, 1000-block slices | 90 seconds, batch 1883036; Loading completed, intro text; 143 presents, 37339 draws, zero declines | Main batch counter 1882823624 blocks; 332721 API calls; whole process 69.81 user + 1.76 system seconds |

The first route closes normally under native supervision (`exit=0`,
`leaked=false`). The literal-default supervisor's tool session returned 143
without a terminal receipt; its cause is unknown. Its guest independently
finished the 90-second bound, wrote the final PNG and `/usr/bin/time` exit 0,
and the identified processes were subsequently absent. Retain this as an
**UNKNOWN supervisor scope**, not a clean supervised pass. It was never
contacted or reused after that failure.

In the literal-default route, CPU windows through batch 1800000 report
**1800024447 retired main blocks, 61.097 process CPU seconds, and zero
presentations/draws**. Scheduler samples change through Delphi string/data
loading and GM script-construction code while the sibling remains suspended.
Nearly every batch spends its whole 1000-block budget. This is substantial
guest work, not an idle blocked loader or repeated incomplete host slices.

A bounded V8 profile of batches 10000..200000 attributes approximately 74%
of sampled self time to WASM, including `uop_fast` (22.75%), `th_uop_enter`
(4.23%), return/branch/load/store helpers and the Delphi Move fold. Named
Win32 API handlers account for under 0.01%. The CLI loop closure accounts
for 16.90%, and the service-clock export facade 2.81%: small slices do carry
host orchestration overhead, but this observation demonstrates no incorrect
API behavior or dispensable guest decoding. Function names come from the
matching compiler facts, not a source-text index walk.

These are shared-box compatibility diagnostics, **not final performance or
display FPS**. The first run's native title screen establishes startup
continuation only; neither run tests keyboard responsiveness or gameplay.
The 640x480 default capture is cropped by the game's known oversized window;
the documented 1024x768 route shows the whole title. No timing/state/caps
bypass, input automation, audio/render disabling, snapshot, or deeper-play
route was used. Stop after this bounded result rather than changing a clock,
wait, timeout or loader merely because Loading remains visible initially.

The literal-default command (diagnostic CPU/profile flags omitted) is:

```sh
node test/run.js --app=spelunky_classic --no-build --quiet-api --quiet-blocks \
  --max-batches=3000000 --max-seconds=90 --no-close --png=OUT.png
```

## CLI finite frame wait detection (2026-12-10, task 2676)

Evidence: `scratch/runs/spelunky-finite-wait-20261210T2676/`. A fresh
ordinary startup reproduces task 2648's 138 presentations and false STUCK at
batch 18910. A read-only scheduler observation establishes the actual wait:
`WaitForSingleObject(0xe0004, 32)` at `0x4081c0`, called by GM8's pacing
routine at `0x49a6ba`. The scheduler records guest tick **376903459** as
the origin, hence deadline **376903491**. At poll 10 the guest clock is
376903461 and the remainder is still 30 ms. The unchanged CPU sample is an
incomplete finite wait, not evidence that the deadline or scheduler froze.

The fix adds a non-consuming `ThreadManager.mainFiniteWaitRemaining()`
query of an already-observed wait, using the same clock and origin as its
ordinary timeout completion. The CLI compares its positive remainder at
the start and end of each batch. A decrease resets the stuck count; merely
being finite does not. Infinite, unobserved, frozen and overdue waits supply
no such progress. No guest state, API result, scheduler advancement, wait
duration, app setting or detector threshold changes.

`test/test-cli-finite-wait-stuck.js` runs authored PE fixtures through the
actual unattended CLI without scheduled actions. A 32 ms wait with a dormant
sibling completes after 162 batches and the guest checks both WAIT_TIMEOUT
and elapsed guest ticks. An infinite semaphore wait, a fixed-register spin
and a finite wait with a deliberately frozen scheduler clock each still
terminate after 11 identical batches. Disabling the new progress query makes
the positive regression fail with the original false STUCK. Probe tests also
check due/overdue waits and the unsigned INFINITE sentinel.

A fresh ordinary acceptance run reaches its **20500-batch bound** with
**1196 presentations, 320301 draws, 2082200 API calls and zero declines**.
It resumes the formerly fatal wait at batch **19058**, then repeatedly
resumes subsequent frame waits. The final display has progressed from the
intro text to the moonlit cave entrance. This run uses no scheduled input,
future PNG, control session, renderer override or stuck-threshold override;
`--png` only saves the final display after the run. Node 24.18.1 locked build
and focused regressions pass. The tested module is
`ba27df4c6310d8bab61fce8bf660c3396fb442584f24a4fe64140611f8901410`;
the fix is in the host harness, so the module is unchanged from task 2648.
This verifies unattended intro continuation only, without a gameplay or
performance claim. Reproduce with:

```sh
node test/run.js --app=spelunky_classic --no-build --quiet-api --quiet-blocks \
  --screen=1024x768 --batch-size=100000 --max-batches=20500 \
  --max-seconds=180 --no-close --trace-sched=1000 --trace-api-counts --png=OUT.png
```

## Headless loader and missing executor (2026-12-10)

Run `scratch/runs/spelunky-loader-20261210T2648/`, investigated on main
`5dd9c6534`. Two different phases must be distinguished:

- During the splash, the main thread is runnable and moves through guest
  decoding, string comparison and script construction. The software probe's
  scheduler samples at batches 4035..18035 change EIP; its batch-18000 PNG
  still shows the splash. A static image at 60 seconds is insufficient to
  diagnose a stalled loader. This is the CPU-bound startup described below.
- The unfixed **plain CLI launch** passes loading around batch 18194 but
  then shows **"Failed to initialize drawing surfaces"** over the splash.
  It ends via the stuck detector at batch 18208, with 21,709 API calls and
  zero GPU presentations. The CLI's default D3D8/9 executor is `none` unless
  an app opts into software rendering or the caller requests a renderer.
  That is a real post-load initialization failure, not more loading.

The maintained fix sets `d3d9WithoutGpu: 'software'` on `spelunky_classic`.
GM8 has no alternate non-D3D rendering path. This selects the existing
software GPU-stream executor; it does not change guest state, API results,
clock speed, loading deadlines or renderer code. Explicit CLI renderer flags
retain their normal precedence.

The diagnostic software launch reaches the cave intro with 1,518 authentic
presentations, 405,995 draws and zero GPU-stream declines. Its repeated
`0x49a6bf` / WaitForSingleObject samples after load are the known **frame
pacing** loop (see the November 30 route), not texture initialization or a
deadlock. The run stops at its 240-second investigative bound, normally with
exit 0 and no tracked descendant leaks. These are progress observations on a
shared box, not performance measurements or proof of gameplay/input support.

A fresh **plain launch after the fix**, with no renderer flag or scheduled
input, reaches the intro text "MY MEMORY SLIPPING AWAY FROM ME" at batch
18910: 324,291 API calls, 138 presentations, 36,011 draws, 72,022 primitives,
zero GPU-stream declines and no dead GPU executor. Thus ordinary visible
progress after loading is verified. That scope then exits via the CLI's
11-identical-batches stuck detector at WaitForSingleObject thunk
`0x004081c0`. The guest's caller is the documented GM8 frame-pacing loop;
the longer diagnostic run resumes that same finite wait repeatedly while
frames advance. The CLI detector does not exempt ordinary finite waits.
This remaining harness termination is recorded rather than hidden with a
larger stuck threshold, scheduled input or modified guest state; this task
makes no claim that an unattended plain run reaches gameplay.

Focused D3D8 render-target/client-rect and D3D9 presentation/no-executor
regressions are recorded alongside the launch. The first focused attempt
refused concurrent render-input mutation during harness compilation; a fresh
scope passes all four against stable inputs. Reproduce without a headless GL dependency
or a renderer override:

```sh
node test/run.js --app=spelunky_classic --no-build --quiet-api --quiet-blocks \
  --screen=1024x768 --batch-size=100000 --max-batches=19000 \
  --max-seconds=180 --no-close --trace-sched=2000 --trace-api-counts --png=OUT.png
```

The original EXE and audio DLL match the hashes in `test/binaries/SOURCES.md`.
The official ZIP URL returned captcha HTML during recovery; a mirror supplied
matching files, followed by the laptop's original tree/manifest sync. The first
launch failed PE preflight during that recovery window; its cause is unknown
and its failed scope was closed. Later fresh launches accept the original
image. Missing `ole32.dll`/`shell32.dll` warnings are not blockers (see below).
The locked build passes with the installed Node 24.18.1; Node 20.20.2 exceeded
the compiler RSS budget. No build budget or compiler change was made.

The perf-suite entry remains preparation only: no new capture/seal record,
snapshot, WARP or CPU benchmark was collected.

## What the binary is

- `Spelunky.exe` is the **Game Maker 8 runner** (Delphi VCL) with the game data
  appended to the image. Rendering is **Direct3D 8** (`d3d8.dll`); textures and
  render-target surfaces go through a D3DX-style helper DLL the runner loads at
  run time (`DllMain` at runtime `0x010200d9`, CheckDeviceFormat callers at
  `0x0102410b`).
- Sound: `supersound.dll` (GM extension, DirectSound via `DSOUND.DLL`) for the
  game's own `.ogg`/`.wav` files, plus GM's built-in sound, which asks for a
  DirectMusic `IDirectMusicPerformance8`.
- Imports: oleaut32, advapi32, user32, kernel32, msimg32, gdi32, version, mpr,
  ole32, comctl32, shell32, winspool.drv, comdlg32, winmm, d3d8, ddraw, wsock32.

## Load bases (headless, `--trace-api`)

| Module | Runtime base | Preferred |
|---|---|---|
| Spelunky.exe | `0x00400000` | same |
| supersound.dll | `0x00862000` | `0x10000000` |
| msvcrt | `0x00994000` | |
| oleaut32 | `0x00ad8000` | |
| comctl32 | `0x00c6a000` | |
| D3DX-style helper | `~0x01020000` | |

## Startup sequence and what each step needed

1. **TSplashForm** carries a `TWebBrowser` ActiveX (`SplashWeb`).
   `CoCreateInstance(CLSID_WebBrowser {8856F961-340A-11D0-A96B-00C04FD705A2})`.
   Delphi's `TOleControl` then runs GetMiscStatus, SetClientSite, QI, GetExtent;
   `TOleControl.SetParent` (`0x0050f7a4`) calls `GetClientSite` and
   `IOleControl::OnAmbientPropertyChange(DISPID_UNKNOWN)`.
   Provided by `src/09a7l-webbrowser.wat` (blank control; navigation is
   `crash_unimplemented`).
2. **RichEdit 1.0** `EM_EXGETSEL`/`EM_EXSETSEL`/`EM_EXLIMITTEXT` on class 24
   (Delphi `TRichEditStrings.Insert`); without them the runner raised an
   `EReadError` while streaming its form. Fixed in `09c3-wndprocs5-edit.wat`.
3. **Loading splash**: ~170 s of wall time headless (≈ batch 19 842 at
   `--batch-size=100000`). This is per-byte stream decoding of the appended
   game data in guest code, *not* API-bound (`--trace-api-counts`).
4. **"No sound device detected. Sounds might not play."** message box. The
   check at `~0x004852cf` calls the `CoCreateInstance` thunk at `0x00409054`
   with the IID at `0x004853c0` (`IDirectMusicPerformance8`,
   `{679C4137-C62E-4147-B2B4-9D569ACB254C}`); message text at `0x004853d8`.
   Fixed 2026-11-24 by `09a7m-directmusic.wat` (DirectMusic 8 Performance /
   Loader / Segment / AudioPath / SegmentState, Standard MIDI Files sequenced
   in WAT onto the host MIDI-out device): both CoCreateInstance calls return
   S_OK, `InitAudio(NULL, NULL, hwnd, DMUS_APATH_DYNAMIC_STEREO, 64,
   DMUS_AUDIOF_ALL, NULL)` returns S_OK, and no box appears.
   The GM8 sound unit (`0x00485100..0x00486500`): probe `0x00485280`;
   add-sound `0x00485110` (one CreateStandardAudioPath per sound, kind 2 =
   3D gets type 6); load-from-file `0x00485530` (LoadObjectFromFile, then
   SetParam(GUID_StandardMIDIFile), Download); load-from-memory `0x00485684`
   (GetObject with DMUS_OBJ_CLASS|DMUS_OBJ_MEMORY); delete `0x00485820`;
   master volume `0x004858e0` / tempo `0x0048594c` (SetGlobalParam);
   play `0x004859bc` (SetRepeats, PlaySegmentEx DEFAULT for background music
   or SECONDARY, 10 stack dwords); stop `0x00485bfc`; IsPlaying
   `0x00485c90`; volume `0x00485d2c` (AudioPath SetVolume); pan
   `0x00485d8c+` (AudioPath GetObjectInPath for an IDirectSoundBuffer8 —
   still a crash stub). **Spelunky itself never adds a GM built-in sound**
   (`0x00485110` hit count 0): all its music and effects are `.ogg`/`.wav`
   through supersound/DirectSound, so after the probe it only calls master
   volume. MIDI events reach the host only for GM games that use built-in
   MIDI sounds.
5. **Direct3D 8 init**. Without `--headless-gl` the runner shows "Failed to
   initialize drawing surfaces"; with it the device, textures and LockRect all
   succeed and the first frame is presented.
6. **Game scripts**: load all `sound/*.ogg|wav` through supersound (63
   DirectSound buffers), read `settings.cfg`, `keys.cfg`, `gamepad.cfg`, poll
   `joyGetPos(0)`/`(1)` (both `JOYERR_UNPLUGGED`, fine).
7. **Render-target surfaces**: the D3DX helper walks
   `IDirect3D8::CheckDeviceFormat(usage=D3DUSAGE_RENDERTARGET, rtype=TEXTURE)`
   over 29 formats, three times. Until 2026-11-24 the D3D8 handler answered
   `D3DERR_NOTAVAILABLE` for every one, although `CreateTexture` does make
   render-target textures. With no surface the game ran its own end path:
   stop all sound buffers, `DeleteFileA`+write `stats.txt`, destroy every
   form, `PostQuitMessage(0)`, `ExitProcess(0)` (ret `0x00405851`) — a clean
   exit with no dialog, so it reads like the game choosing to quit.
   Fix: `$d3d9_render_target_texture_format` (09ae) is the one rule both
   `CreateTexture` and D3D8 `CheckDeviceFormat` read
   (`test/test-d3d8-render-target-texture-format.js`).
8. **Title**: with the fix the intro and title room render (run 15: 5180
   presents, 1.2M draws, no exit by the 280 s limit; `title-intro.png`).
   Input reaches the title room (`title-room-after-input.png`).
9. **Window scale and Present rects** (fixed 2026-11-24). `CreateDevice` is
   windowed with an explicit **640x480** X8R8G8B8 back buffer. `settings.cfg`
   (`0,1,0,1,3,15,15`; the `3` is the window scale) then resizes the window to
   966x747 (client 960x720). The runner tries `SetViewport(0,0,960,720)`,
   which returns `D3DERR_INVALIDCALL` (0x8876086c). That is correct: d3d8 and
   Wine validate the viewport against the render target, and the game keeps
   going. Every frame is then `Present(src=(0,0,960,720),
   dst=(0,0,960,720), hwnd=0x10005)`. Windows clips the source to the back
   buffer (640x480) and stretches it onto the 960x720 destination. The ring
   path ignored both rects, so the picture filled only the top-left 640x480 of
   the window with black around it. `$d9g_present` (09akg) now clips the
   source rect, takes the destination rect (or the client area when the rect
   is NULL), and stretches through a GPU COPY (LINEAR) into a present target
   (stats 88/89). The WebGL executor's RT→RT COPY is now a shader draw instead
   of readPixels + a JS resample, so the per-frame stretch never leaves the
   GPU (`test/test-d3d9-gps-present-stretch.js`, `--webgl` compares
   executors).
10. **Into a level** (2026-11-24): a 640x480 screen clamps the 966x747
   window, which reads as a cropped frame (Win98 does the same at that
   resolution), so drive the route with `--screen=1024x768`.
   Since 2026-12-14 the registry entry carries `minDesktop: { w: 1024, h: 768 }`:
   the browser shell grows its viewport-sized desktop to at least that (the
   debug shell's 760x625 area becomes 1024x843, which the 2D scale fits back
   into the page) and `test/run.js --app=spelunky_classic` defaults to
   1024x768 without `--screen`. The whole window shows, HUD's right side and
   the bottom row included. M1 Chrome Threads, tutorial level, 60 s play
   (`scratch/runs/20261214T2215Z-desktop-promote`): 57.8 presents/s median,
   p10 52.2 (load 3.9-5.4); the clamped window it replaces did 59.8 / 58.7
   (load 5.5-6.8). Spelunky Classic HD (808x628 window) got the same field.

## Title → level 1 route (control mode)

```sh
caffeinate -u -t 2
node test/run.js --app=spelunky_classic --headless-gl --quiet-api --screen=1024x768 \
  --max-seconds=3000 --max-batches=10000000 --batch-size=100000 --stuck-after=0 \
  --no-close --control=8241 --frozen
# then, with c(){ node tools/ctl.js --port=8241 "$@"; }
```

| Step | Batches (approx.) | Keys | Result |
|---|---|---|---|
| loading + intro text | `step 21000` | none | "PUTTING THE FADED PHOTO IN MY POCKET" |
| skip intro | `step 1000` between | Enter (13) down/20/up, twice | desert intro, then the title room |
| title room | `step 2400` + 600 | none | the player climbs down the rope and lands at the right |
| walk to START | `step 2500` | hold Left (37) | the player at the START door (x≈235 of 1024) |
| enter | `step 60` | Up (38) | through the door; 900 batches later the tutorial level |
| play | 300 / 15 / 8 | Right (39), Z (90) jump, X (88) whip | HUD 4 hearts, 0 bombs, 2 ropes, $0; "PRESS Z TO JUMP." |

If the player overshoots the door, tap Right (about 80 batches) before Up.
Evidence: `scratch/runs/20261124-spelunky-route/` (`s3-*.png` after the fix;
`s2-*.png` before it, picture in the top-left 640x480).

## Gameplay profile (tutorial level), 2026-11-25

Evidence: `scratch/runs/20261125-spelunky-classic-gameplay-profile/`
(`route/`, `headless/`, `browser/`, `native/`).

**Replayable route.** The first START goes to the **tutorial**; Mines 1-1
needs the tutorial finished. After the title, the route runs six cycles of
run, jump and whip, 600 batches each. Each cycle presents about 208 frames,
about 2.9 batches per present at `--batch-size=100000` and the default
200 ms/batch clock.
- `route/gen-input.js` prints the `--input=` string (`route/input-string.txt`):
  - Enter at 21000 and 22020.
  - Left from 25040 to 27440.
  - Up from 27740 to 27800, which reaches the tutorial at about 29000.
  - Cycles start at 29000.
- That string replays md5-identical PNGs to the ctl run (`route/route.sh`).
- Press Up only after the slide stops. An Up pressed mid-slide misses the door.
- Profile window: batches 29600–32600, 1046 presents (about 35 s of game at
  30 fps).

**Where the time goes**, from the headless cpuprofile (`headless/run-c/buckets.txt`):

| Bucket | Share of all samples |
|---|---|
| wasm | 76.9 % |
| uop tier | 37.8 % (`uop_fast` alone is 33 %) |
| threaded handlers | 16.3 % |
| x87 | 10.5 % |
| mem translate | 4.4 % |
| SSE | 0 % |
| D3D9/GPS wasm | ~0 % |

- **Harness, not the app:**
  - `process-desktop` `receive` is 11.5 %, almost all of it in
    `Atomics.wait` at line 141.
  - The `run.js:1758` closure is 1.2 %.
- **Headless GL:** 5 % (`getIndexedParameter` 2.6 %).
- **Block executions:** 67 % run in the uop tier. Threaded ops total 1.21 G,
  at a mean of 26.8 ns/op.
- **Unsupported uop forms, by weight:**
  - `ret` 141 M, `call` 80 M, `sahf` 20 M, `ret imm` 12 M.
  - `xchg r/m` 6.8 M (`_LStrAsg`).
  - `lock dec`/`inc`/`cmpxchg` about 1.6 M combined.
- **Declines:** threaded entries the tier did not take are 55 %
  `no-backedge`.
- **Compile churn:** 68 % of compiles are repeats from verdict-map aliasing.
  0x4abf8d was compiled 471 times.

**Guest code.** Weights are threaded instructions, then uop live blocks (`headless/run-b/attribute.txt`).

| Share (threaded / uop) | Code |
|---|---|
| 33 % / 27 % | Delphi record RTTI: `_FinalizeRecord` 0x4064e8, `_FinalizeArray` 0x406534, `_CopyRecord` 0x40674c, `_InitializeRecord` 0x406448 |
| 22 % / 22 % | GM instance core: var lookup 0x4a8a30, set x/y 0x4abf7c, per-object nth instance 0x4aee7c/0x4aeee0, depth check 0x4aef24 |
| 18 % / 28 % | GML tree interpreter 0x520000–0x52a000: node eval 0x527530, call-arg copy 0x52919a |
| 13 % / 12 % | Collision: bbox test 0x4aceec, scan 0x4e3ed0, event pass 0x539bb2, bbox recompute 0x4aa958 |
| 4 % / 2 % | `Move` 0x4030a5 |
| 3.6 % / 1.7 % | LStr (`_LStrClr` 0x405934 and `_LStrAsg` 0x405988 use `lock dec`/`inc` and `xchg`) |
| 0.7 % | FastMM |

- A GM value is a 24-byte record holding a string (TypeInfo 0x5436f0). Every
  copy is `_CopyRecord` and every temporary is `_FinalizeRecord`, so about a
  third of the guest work is RTTI walks.
- Loading-time hot spots (LStrCmp, FastMM) do not matter in gameplay.

**Browser.** Cooperative only:
- The intro text runs at 4.8 GPU presents/s.
- The title room, which is a playable lobby, with run/jump/whip keys runs at
  28 presents/s; uop is 36 % and threaded 26 % of non-idle time.
- A Threads-on profile hung in `profile-web-frames` and was killed.

## Delphi helper fold on main (default on), 2026-11-25

Fold-bench arm D landed on its own as `src/10-helpers-delphi-fold.wat`: on by
default, `--no-delphi-fold` / `?no-delphi-fold` turns it off. Arms A–C stay on
branch `fold-bench`. Evidence is in `scratch/runs/20261125-delphi-fold-land/`.

- **Handler 395**, the retired SMACK_HUFF slot. Ids 502–511 are now
  `--sse-fast`, and a 513th entry would outgrow the 512×512 handler
  pair-histogram region, which the region map has no space to grow.
- **Code writes.** The page-index cover is still only the first instruction,
  so a guest body that resumes does not retire the HLE block. Every byte range
  the native form depends on is registered as well: the body, its included
  callees (`_FinalizeRecord`→`_FinalizeArray`→`_LStrClr`,
  `_CopyRecord`→`_LStrAsg`) and the FILD/FISTP `System.Move`. A guest store
  into any of them drops that group's pages (`$dfold_code_write`), and the next
  entry re-checks the signature. The SMC cases in `test/test-delphi-fold.js`
  fail with the hook removed: the stale native form runs, and memory and the
  block count differ.
- **Threads.** Refcount changes and the `_LStrAsg` slot exchange are atomic.
  A decrement is a CAS against the count the decision was made on, done before
  anything irreversible. A lost CAS undoes what it already moved and falls
  back (`cas_lost`).
- Typical counts at 20000 batches, `--branch-clock`: native 10082, partial
  5632, fallback 643, by id `LStrClr 8073/29`, `LStrAsg 1099/558`,
  `FinalizeRecord 584/43`, `FinalizeArray 40/10`, `CopyRecord 286/3`
  (native/fallback).
- **Parity, D on vs `--no-delphi-fold`, at a fixed `--max-batches`.** Under
  `--branch-clock` every row is identical: API count, batches, end-frame md5
  and the `--present-distinct` line. That covers Spelunky through the intro
  (23500 batches at `--batch-size=100000`, Enter at 20500: 2245487 API calls
  and 1332 presents in both arms), metrojd_gm7, tetravex, castle_gm5 and
  seiklus at 20000, the heroes2_demo and sol controls (no fold fires), and
  Spelunky with `--threads` (the guest thread at 0x405880 is System unit code
  in a worker, which inherits `set_delphi_fold`).
- **The default clock is not invariant under D.** It counts threaded block
  cuts, and D does not model them. Charging D's branch counts on that clock
  too was tried and is off by 1–2 per path. The default-clock rows match for
  metrojd, castle and sol and diverge for tetravex (34366 vs 34334 API calls,
  same frame), seiklus (150711 vs 150709), and Spelunky's intro (2254351 vs
  1739765 API calls, 1338 vs 1032 presents). They still diverge with
  `--no-uop`, so the cause is D's own block collapse. Any decode-time tier
  does the same, which is why tier A/Bs use `--branch-clock`.
- Not reproduced, as before: stores below ESP, the x87 scratch left by a
  FILD/FISTP Move, faults inside a helper, and a `--break` inside a matched
  body. Use `--no-delphi-fold` for those.

### Init and Move fold (ids 6–9), 2026-11-26

Evidence is in `scratch/runs/20261126-delphi-fold-init-move/`.

- **What is matched.**
  - `_InitializeRecord` 0x406418 (id 6) and `_InitializeArray` 0x406448
    (id 7) are matched as a mutually recursive pair: each body's signature,
    plus IA→IA, IA→IR and IR→IA rel32s.
  - `System.Move` is matched in two forms. Id 8 is the FILD/FISTP form at
    0x4030a8; its absolute jump table is checked against the entry. Id 9 is
    the REP MOVSD form that Game Maker 5/7 runners link (Metrojd 0x402a90).
  - `_CopyRecord`'s leading Move runs the same native copy, and only after
    that Move's whole body is checked.
- **Init.** `$di_plan` walks the RTTI before anything is written. It
  computes the branch count and declines in these cases: an unknown kind, a
  record with no fields, a walk deeper than the limit, and a walk whose RTTI
  reads fall inside the span being zeroed.
- **Move.** Move declines a FILD-form backward copy whose `dst-n` wraps, the
  REP form under DF=1, and any copy over 1 MB.
- **Exit state.** Init and Move leave the guest's exit EAX/ECX/EDX and lazy
  flags as the body would leave them.
- **Hit counts.** At gameplay 29600:32600, `--branch-clock`
  (native/fallback): IR 1628860/625, IA 495426/1033, Move-FILD 22835788/1145.
  `_CopyRecord` fallbacks drop from 554101 to 355099, because the REP-less
  Move check now passes for more sizes.
- **Attribution against main D.** Main D is 183.8 M weighted threaded
  instructions and 352 M uop blocks.
  - Init IR/IA falls from 1.2 % threaded + 12.7 % uop to 0.2 % + 0.0 %.
  - `System.Move` falls from 2.2 % threaded to 0.6 %.
  - `_CopyRecord`'s 3.8 % uop share is gone.
  - Total uop blocks are ×0.794 and threaded instructions ×0.960.
- **Fixed-dword collision.** `$dfold_at` now tries every id whose first
  dword matches (`$d_check`). Before, the first match won.

## Reproduction

```sh
caffeinate -u -t 2
node test/run.js --app=spelunky_classic --headless-gl --quiet-api \
  --max-seconds=280 --max-batches=1000000 --batch-size=100000 --stuck-after=0 \
  --no-close --input=20500:keydown:13,20510:keyup:13 --png=OUT.png
```

- `--stuck-after=0`: before 2026-11-24 the stuck detector otherwise ended
  the run during the modal sound message box; with DirectMusic there is no
  box and the Enter input is no longer needed.
- Browser: dev server, `?app=spelunky_classic`.

A fresh worktree lacks the gitignored `test/binaries/dlls/` (`ole32.dll`,
`shell32.dll`), and the loader says so; copy them in before chasing an
`<ord>` crash.

## Browser Threads (guest main in a Worker), 2026-11-24

Reported as "hangs on the splash with Threads on, plays the intro by 50 s with
Threads off". **It does not hang**; it is still loading. Evidence:
`scratch/runs/20261124-spelunky-threads/`.

- The splash phase is ~2.06 G retired blocks (`get_blocks_now`; the CLI's
  ~20 557 batches at `--batch-size=100000`) in both modes, with the main
  thread `runnable` and no wait, CS or parked state the whole time (Thread
  state: `T1 run`, `S1/T2` = the GM runner's `CreateThread(flags=4)` thread at
  `0x405880`, which stays suspended in cooperative mode and headless too).
- On this M1 at load 7–20, the Worker retires 15–25 % fewer blocks per second
  than the cooperative page thread: CPU profiles of the two are the same
  functions in the same proportions (worker 92.5 % wasm, ~5 % idle in the
  slice round trip), but fewer blocks per wasm-millisecond, which is how a
  Worker thread is scheduled against the page's main thread on a busy box.
  Raising the Worker slice to 2 M steps (`wine.stepsPerSlice`) did not make
  slices longer: they still returned after 0.2–0.5 M blocks (5–13 ms), so
  that is not a lever.
- Measured with the same probe on the release server: cooperative crossed
  2.06 G blocks at ~70 s of page time and showed intro line 2 at ~80 s;
  Threads crossed it at ~80 s and showed "WITH THE DESERT STRETCHING BEHIND
  ME." at ~83 s (`after-threads-rel-intro.png`, `rel-threads8-c.png`).
- The original captures were at 50 s *after* the probe's `ready`, i.e. still
  mid-load in the slower mode. `tools/web-input-probe.js` also used to spend
  15 s polling for a LAN lobby after every launch, which the step clock did
  not count; it now stops as soon as a non-LAN app is running.

Watching it: `evalfile:` with `get_blocks_now` through
`wine.guestWorker.callExport` (Threads) or `wine.instance.exports`
(cooperative) gives progress against the 2.06 G target; `--ready=0` and a
single long `wait:` fit the splash into a 90 s probe only on a quiet box.

**Mouse-move crash, 2026-11-25.** Once "WARNING: GM8.0 RELEASE CANDIDATE" and
the forms after it exist, the first mouse move over the window calls comctl32
`_TrackMouseEvent` (thunk `0x4258ac`, IAT `0x70d2b0`; caller ret `0x458a31`).
The call comes from the VCL's mouse-enter tracking, with `TME_LEAVE` on hwnd
`0x10005`. It trapped on the fail-fast stub in both modes, and is now real:
`$tme_track` in `09a5`. Evidence is in `scratch/runs/20261125-track-mouse-event/`.

## Input latency and browser frame rate, 2026-11-25

Reported as "super laggy, a delay after you press a key", and about 12 fps in
the browser against a 30 fps room speed. Evidence:
`scratch/runs/20261125-spelunky-input-latency/`. Desktop Chrome headful, dev
server `--isolate`, box load 6–9.

**Two Presents per GM step.** The GM8 loop (0x53e8aa) calls step+draw
(0x53e53c), Presents from 0x4a2708/0x4a27ae, then runs ProcessMessages once
(PeekMessage, ret 0x470d89). A second Present (ret 0x4a2864 from 0x4a27cc,
after IsIconic + GetClientRect) comes from the GML builtin at 0x553180 and
from 0x49c546. That is guest behaviour, so **presents/s ÷ 2 = GM fps**. The
perf HUD's PRESENT/s counts both. In the browser timelines the present
interval is p50 18 ms / p95 105–125 ms: pairs of presents, then one GM step.

**Key → pixels**, measured with `tools/page-probes/arm-key-latency.js` +
`read-key-latency.js`, summarised by `tools/key-latency-report.js`. All
values are ms from the DOM event timestamp.

| Run | GM fps | enq | deq (guest took WM_KEYDOWN) | moved (frame shows it) | paint | frame→paint |
|---|---|---|---|---|---|---|
| title, coop (`base-coop-3`) | 10.2 | 6 | 55 | 159 | 162 | 4.2 |
| title, Threads (`base-threads-1`) | 8.8 | 0.4 | 59 | 163 | 177 | 15.7 |
| tutorial, coop (`game-coop-4`) | 8.2 | 5 | 63 | 193 | 199 | 3.7 |

- The host side is cheap: enqueue under 10 ms, composite 4 ms (coop) or
  about 15 ms (Threads; the renderer holds publication until the Worker
  slice ends, `_workerPublicationHeld`).
- Keys arrive as WM_KEYDOWN through PeekMessage once per GM step (GetKeyState
  only for modifiers), so `deq` is half a GM step on average. The frame that
  shows the key is about 3 presents (1.5 GM steps) after `deq`.
- **So the lag is the GM step rate.** At 8–10 GM fps, a key costs about
  half a step plus 1.5 steps: 160–200 ms. At 30 GM fps the same pipeline
  would be about 55–65 ms. No input-path fix changes this.
- Spin parking, peek-spin, present pacing and logical-frame counters were all
  0 in the browser title room: nothing in our timing paths is sleeping.
- Headful synthetic keyups on window blur come from
  `lib/browser-input.js` `releaseDeliveredKeys`, a focus-loss test artefact.

**Headless "30 fps" is guest-clock fps, not wall fps.** The gameplay profile
above counts presents against the 200 ms/batch clock. Wall-clock in the CLI
on the same box, title room (`headless/title-batchclock-blocks.log`,
`title-realticks.log`): 49 presents/s with the batch clock (24.5 GM fps),
41 with `--real-ticks` (20.5 GM fps). The browser runs the same room at
17.5–25 presents/s, so the browser executes GM steps about 2× slower than
Node on the same machine. (Corrected below in "Browser vs Node gap": this CLI
window was the intro, and the browser gap is guest work per present.)
- `get_blocks_now` per present is not a comparable unit across hosts (uop
  tier installs change what a block is): 312 k in the CLI, 0.87–1.04 M in
  headful Chrome, 165 k in headless Chrome. Do not use it as "work".
- A mouse over the window is **not** the cause: a CLI run with
  `22100:mousemove:480:400` ran the same window as fast as one without
  (`headless/title-mouse2.log`); an earlier slow mouse run was box load.
- The browser presenter reads back and re-uploads every frame:
  `readPixels` 8.2 % of page CPU and `putImageData` of the full frame per
  present (`prof-coop-1`). This is a few percent, not 2×.

**Remaining levers**, from the gameplay profile above (wall-clock gains
unmeasured in the browser): Delphi record RTTI (`_CopyRecord` /
`_FinalizeRecord`, about a third of guest work), uop no-backedge declines
(55 % of threaded entries) and call/ret support, verdict-map aliasing (68 %
of compiles are repeats), `fnstsw`/`sahf`. The browser/Node gap itself is
not yet explained; profile it with `tools/profile-web-frames.js` once
headful Chrome stays up (it closed 3–29 s into most runs on 2026-11-25).

**Routes** (scripts in the evidence folder):
- `latency-run.sh OUTDIR [--threads]`: load to 2.15 G blocks, Enter twice,
  wait for ≥20 presents/s, 5× Left/Right taps.
- `gameplay-run.sh OUTDIR 118 [--threads]`: as above, then hold Left for
  118 presents (110 stops right of the tutorial door, 125 left of it),
  wait 60, Up for 20, wait 300: "PRESS Z TO JUMP". Then 3× run/jump/whip.
- `rate-run.sh OUTDIR [--threads]`: `tools/page-probes/measure-guest-rate.js`
  over 8 s idle and with Left held.
- CLI `--cpu-window=A:B` now prints `draws` and `blocks` too.

## Browser vs Node gap, 2026-11-25

Evidence: `scratch/runs/20261125-spelunky-browser-gap/`. Chrome 158.0.8127.37
headful, `?debug&perf`, dev server `--isolate`; Node v24.21.0; box load 2–3.

**Correction to the section above.** The CLI "title room" at 41–49 presents/s
was the DEREK YU PRESENTS intro (`cli/at24000.png`), not the title room.
Reaching the title room needs:
- with the batch clock, Enter at batches 21000 and 22020, and a window from
  23500;
- with `--real-ticks`, Enter at 21600 and 22150, and a window from 24000.

Same room on both hosts, 218 draws per present:

| Host | presents/s | blocks/present | Mblocks/s | wasm ms/present | other ms/present |
|---|---|---|---|---|---|
| CLI batch clock (`cli/h-*`) | 36.7 | 395 k | 14.5 | 21.1 | 7.4 |
| CLI `--real-ticks` (`cli/j-*`) | 44.1 | 442 k | 19.5 | 14.7 | 8.0 |
| browser coop, before (`coop-1`) | 27.3 | 864 k | 23.6 | 30.0 | 9.1 |
| browser coop, after fix (`coop-fix-1`) | 32.0 | 870 k | 27.8 | 28.5 | 4.8 |
| browser Threads, before (`threads-2`) | 40.6 | 858 k | 34.8 | 23.4 (Worker) | — |
| browser Threads, after (`threads-fix-1`) | 40.2 | 847 k | 34.1 | — | — |

**The engine is not slower; the guest does twice the work per present.**
- Per block, Chrome is as fast as Node or faster: about 33 ns/block on both
  in coop, and 34.8 Mblocks/s on the Threads Worker.
- The per-present gap is guest work, confirmed by two counters that agree:
  - `get_blocks_now`: 860 k vs 395–442 k per present.
  - Handler hist, threaded ops per present (`hist-compare.js`,
    `hist-coop-1` vs `cli/f-hist-title.json`): 1.02 M vs 478 k.
- The section above called blocks/present "not comparable across hosts".
  That was wrong: the same uop settings apply on both hosts
  (`test/runner-experiments.js` sets only the WAT defaults).
- Presents per GM step are 2.0 on both hosts (`count-coop-3`, `cli/g-count.log`).

**Where the extra work goes.** The extra work is not uniform:
- RTTI blocks `_FinalizeRecord` 0x4064e8 and `_FinalizeArray` 0x406534 run
  2.7× more.
- The collision event pass block 0x539df9 runs 2360 vs 28 per present (84×).
- Blocks 0x40661d (a `_FinalizeArray` arm) and 0x4aeead (nth-instance) run
  only in the browser.
- Nth-instance 0x4aee6d is equal on both hosts, so the instance count is
  about the same.

So the browser's title room fires collision events, and the GML that copies
values with them, that the CLI room does not. That is a game-state or
environment difference: player position, the held Enter key, screen size.
For comparison, headless Chrome measured 165 k blocks/present in the section
above. (Resolved below in "Browser vs CLI work per present": the CLI window
was the rope-descent phase of the title room; same phase, same work.) This is
not fixed. **Next:** dump the instance list and the player's x/y
in both hosts at the measuring point.

**Coop duty cycle** (`tools/page-probes/measure-host-duty.js`, `coop-1`):
- Time split: slices 84 %, step glue 12 %, gaps 4 %, 0 sleeps.
- Step p50 3.1 ms / p95 8.4 ms; gap p50 0.02 ms.
- The page thread never idles, so scheduling is not a lever.

**Fixed: per-present readback in the coop presenter.**
- The cause: `GpuStreamHost` `_place` (any frame with a non-zero dst, which
  is every windowed D3D frame) read `frame.pixels`. That is a lazy
  `gl.readPixels` (2.9 ms/present) plus a `putImageData`, 9 % of page CPU.
- The fix: `_place` now `drawImage`s the rect (`srcX`/`srcY`, set by
  `lib/gpu-stream-webgl.js`) straight from the WebGL canvas.
- Result: coop 27.3 → 32.0 presents/s (+17 %), non-wasm 9.1 → 4.8 ms/present.
- Threads already sends an ImageBitmap and is unchanged.

**Ruled out:**
- Small quanta: CLI `set-batch-size:2048` keeps `$branch_end_at` at
  0.28 ms/present.
- Tier-up: `--js-flags=--no-wasm-dynamic-tiering`
  (`web-input-probe --chrome-arg=`, run `coop-fix-notier`) is slower,
  25.6 presents/s.
- Config: the same uop/SSE settings apply on both hosts, and the app entry
  has no flags.

The browser `$branch_end_at` family is about 2.8 ms/present against 1.0 in
the CLI. It scales with the extra guest work, which reaches more distinct
branch targets.

`--names` in `cpuprof-top` and `func-index` mis-name this wasm. Build a named
copy with `node tools/build-compile-wat.js --out=X.wasm --names --no-facts`
and read the names with `wasm-objdump -x -j name`. `prof-compare.js` takes that
listing.

## Browser vs CLI work per present: a title-room phase, 2026-11-25

Evidence: `scratch/runs/20261125-spelunky-browser-cli-state/` (scripts
`cli*.sh`, `br-*.sh`, probes in `probes/`). Chrome headful coop, dev server
`--isolate`; Node v24; box load 6–21 from other agents, so timings there are
noise and the counts are the result.

**Not an emulator or environment difference.** The 2× was two different
phases of the title room:
- **Arrival:** the player climbs down the rope (instances 388 → 397).
  About 395 k blocks/present on both hosts.
- **Steady state:** after landing, about 855–870 k blocks/present on both
  hosts.

The CLI window `23500..25000` (Enter at 21000/22020) is the arrival. The
browser route measures after it. With the route that `--cpu-window` and the
earlier notes used:

| Window | CLI blocks/present | Browser blocks/present |
|---|---|---|
| arrival (CLI 23500–25000) | 396 k | 192 k → 349 k (first 12 s after one Enter, `br-series-1enter`) |
| steady (CLI 25000–31000, no input) | 855 k (`o-win-base-alone`) | 859–871 k (`br-series-1enter` windows 4–6) |
| steady, extra Enter in the title | 854 k (`p-win-enter3-alone`) | 865 k (2-Enter route, `br-rate-2enter`) |

**Guest-exact counters agree.** `--count` / `set_count` arm `$dbg_any`, so
every block dispatches and there is no uop tier. Per GM step in the steady
state, browser (`br-state`) vs CLI (`k-tut-base`):
- `_FinalizeRecord` 0x4064e8: 15.9 k vs 15.3 k.
- Var-lookup scan iterations 0x4a8a5b: 138 k vs 137 k.

In the CLI arrival window (`e-ctl`) the same counters are 6.8 k and 26 k.
API calls per present are identical in the two phases
(`api-diff-arrival-vs-steady.txt`):
- 218 draws, 1 `joyGetPosEx`, 2 `GetCursorPos`, 4 `IsIconic`.
- Only HeapAlloc/HeapFree differ, and only during the arrival.

So nothing the game reads from the host changes. The extra work is GML
(global variable reads and writes, value-record copies) in the landed
player's step. Presumably that is the full control/physics script, which
the scripted rope descent skips; this is inferred from the timing, not traced.

**The extra Enter.** The browser route's second Enter (1.5 s after the
first) lands in the title room:
- It skips the arrival straight to the steady state.
- It leaves one more instance: object 760 at (384,144), invisible, bbox
  13×16, field +0xc4 = 760.
- A CLI Enter at batch 23100 reproduces both, and its per-step counters match
  the browser's.
- Without the Enter the browser reaches the same 860 k/present about 20 s
  later, with no object 760. So object 760 is not the cost.

A real player is in the steady state as soon as the rope descent ends, so
**the user's play is always in the 860 k/present regime**. The CLI's 36–44
presents/s "title room" figures in the section above are arrival-phase
numbers.

**Hist artefacts in the section above.** With `$dbg_any` armed on both
hosts:
- The collision event-pass block 0x539df9 runs 2240 (browser) vs 2195 (CLI)
  per present, not 2360 vs 28. Its outer loop is the per-instance skip at
  0x539c3e. The 84× came from uop/chained execution hiding block entries in
  the CLI hist.
- 0x4aeead (the `nth instance` return tail) still shows as a block entry only
  in the browser. That is a decode boundary (the block was first entered at
  that jump target), not extra work: every nth call counts it there, and the
  call counts (0x4aee7c) are equal.

GM8 structures used by `probes/gm-state.js`:
- `[0x58f124]` is the global variable list: +4 rows, +8 count, 40-byte rows
  with the var id at +0. There are 285 globals on both hosts.
- `[[0x58fac4]]` is the instance manager: +0x78 per-object instance arrays,
  +0x7c per-object counts (Delphi dynarrays).
- In an instance, x is at +0x50 and y at +0x58 (doubles); +0x108 is the
  skip/deactivated byte the collision pass tests.
- Var lookup 0x4a8a30 scans that list backwards. Its callers are global get
  0x525b34 and global set (ret 0x525e18).

## GML interpreter: structures and census, 2026-11-26

Evidence: `scratch/runs/20261126-gml-re/` (branch `opt/gml-re`). Taken with the
new `--value-probe` (docs/tracing.md) in a `--control --frozen` session at the
tutorial level. Probes arm `$dbg_any`, so the uop tier is off: every number
below is a **guest-exact count or a guest-instruction share**, not CPU time.
The window is one run/jump/whip cycle of 168–169 GM steps.

Correction to the note above: the main caller of var lookup 0x4a8a30 is the
instance get 0x525de8 (ret 0x525e18, 89%); the global get 0x525b34 is 11%.

### Structure map

- **Value**: 24 bytes, RTTI 0x5436f0. +0 tag (0 real, 1 string), +8 f64, +0x10 LStr.
- **Node**: 0x38 bytes.
  - +0 kind, +4 id (var id / op / function index), +8 owner.
  - +0x10 constant value.
  - +0x28 child count, +0x2c → holder, `[holder]` = inline child array (stride 0x38).
  - +0x30 source position.
- **Expression eval** 0x52786c (eax ctx, edx node, ecx result) is a compare chain, not a vtable:

  | Kind | Meaning | Handler |
  |---|---|---|
  | 5 | constant | CopyRecord from +0x10 |
  | 6 | call | 0x526fc0 |
  | 8 | simple var | 0x527530 |
  | 7 | var with owner/index expressions | 0x527530 → 0x527280 |
  | 1010 | unary | 0x52777c → 0x52649c |
  | 1011 | binary | 0x5277c0 → 0x5265a4 |

  - Unary ops: 203 `!`, 210 `+`, 211 `-`, 220 `~`.
  - Binary ops: 201 `&&`, 202 `||`, 101/204..209 comparisons (also on strings), 210 `+` (also string concat), 211 `-`, 212 `*`, 213 `/`, 214 div/mod. 215..222 go through the jump table at 0x526633.
- **Statements** 0x5288ac (table 0x5288d0):

  | Kind | Meaning | Handler or return value |
  |---|---|---|
  | 13 | if | 0x527f28 |
  | 16 | while | |
  | 17 | do-until | |
  | 18 | for | 0x5281f8 |
  | 20 | repeat | |
  | 21 | exit | returns −2 |
  | 22 | break | returns −3 |
  | 23 | continue | returns −4 |
  | 24 | with | 0x528358; self/other swap at 0x52831c |
  | 25 | return | |
  | 26 | switch | 0x5286b4 |
  | 30 | var decl | |
  | 101 | assignment | 0x527920; child0 is the lvalue, op [+4]: 0x65 `=`, 0x66.. compound |
  | 1000 | block | |

- **ctx**: [+0] self, [+4] other, [+8] locals, [+0xc] code object.
- **Code execution** 0x528b3c (eax self, edx other, ecx code). code+4 kind: 3 constant, 2 expression, else statement. The root is at code+0x10 and is CopyRecord'd to the stack on every execution.
- **Variable read** 0x527530 switches on owner+7 (table 0x5275ac):

  | Owner | Meaning |
  |---|---|
  | −7 | local |
  | −6 | unqualified: a byte flag at `[0x6d2a6c][id-100000]` says global, else self |
  | −5 | global |
  | −2 | other |
  | −1 | self |
  | −3, or ≥ 0 | all / object / instance-id iteration, 0x525e74 |

- **Instance get** 0x525de8. An id below 10000 is a builtin variable and calls the Delphi getter `[0x6c8e1c+id*80]`. Otherwise it looks the id up in the instance list `[inst+0x104]` with 0x4a8a30.
- **Var list** 0x4a8a30 (eax list, edx id, ecx array index).
  - Rows are 40 bytes: +0 id, +8 value, +0x20 array.
  - Lookup is a **linear backward scan** over `[list+4]`, with `[list+8]` rows (loop 0x4a8a4c..0x4a8a5f).
  - The array index `i*32000+j` is split with two `idiv`.
  - Set 0x4a88d4.
- **Calls** 0x526fc0.
  - Arguments go into a stack array of **16 Values**: InitializeArray and FinalizeArray run for every call, whatever the argc.
  - id < 100000: builtin `[[0x58fbe8]]+id*80`, handler at +0x44.
  - 100000 ≤ id < 500000: **script** 0x5290fc. Its code object is `[[0x58f13c]+i*4]+8`. The call saves all 16 `argumentN` Values (16 CopyRecords), copies argc in, zeroes the rest, runs the code, then restores 16 more.
  - id ≥ 500000: extension 0x51da48.
- **Names**:
  - Builtin function: ShortString at `[[0x58fbe8]]+id*80`.
  - Builtin variable: ShortString at `0x6c8dd8+id*80`.
  - User variable: LStr at `[[0x58f134]+(id-100000)*4]`.
  - `scratch/runs/20261126-gml-re/gml-dump.js` reads all three.

### Census (per GM step, tutorial gameplay)

- 5,470 expression evals, 1,190 statements, 640 function calls (65% builtin, 35% script), 255 code executions (87% are script calls).
- **1,300 var-list lookups costing 161,000 scan iterations**, about 124 per lookup.
  - The player's instance list has 204 variables.
  - The hot ones are near the front, so the backward scan crosses almost all of them: `state` 167 rows, `ON_GROUND` 191.
  - The ALL-CAPS "constants" (`ON_GROUND`, `RUNNING`, …) are instance variables set in the create event.
  - The global list has 299 rows.
- **Node kinds**: var 37% (simple 35.8%, owner/index 1.2%), binary 28.7%, const 22.5% (92% real), call 9.9%, unary 2.0%.
- **Var reads**:
  - 91% are unqualified (owner −6), 5% `global.`, 4% `obj.`.
  - 56% user variables in an instance list, 34.5% builtin variables through Delphi getters (`x`, `y`, `sprite_index`, `room`).
  - 95% of results are reals.
- **Operators**: `&&` 21%, comparisons 32%, `||` 13%, `+`/`-` 20%, `!` 6%, `*` `/` 1%.
- **Statements**: if 48%, assignment 22%, return 16%, call 8%, block 5%, with 0.5%.
- **Numeric-only subtrees** (real constants, vars, arithmetic and comparisons, no call or string anywhere):
  - 70% of expression roots.
  - 72% of eval entries fall inside such a root.
- **Hottest calls**:
  - `room_get_name` plus script #211: 14.7k each, called together (a room-name test in a script).
  - `round` 13.4k, `collision_point` 6.6k, `instance_exists` 5.5k, script #56 5.3k, script #20 3.8k (the collision-bounds getter).
  - `collision_rectangle` 3.3k, `collision_line` 3.2k (counts are per window).
- **Concentration**: 84 distinct code objects ran.
  - Share of interpreter work: top 1 16%, top 5 51%, top 10 68%, top 20 84%.
  - Nesting stays under about 3 script levels (the ESP spread at 0x528b3c is ~1.8 KB).
- **RTL traffic**:
  - 11.5k CopyRecord per step: 62% script-call argument save and restore, 11% var-lookup copy-out, 11% constant eval.
  - 18k FinalizeRecord per step, 80% from FinalizeArray. Most of it is the 16-Value call/script argument arrays.
  - The Delphi fold runs FinalizeRecord and CopyRecord natively, but **FinalizeArray almost always falls back**: 4.3k native vs 3.96M fallback since boot.

### Guest-instruction shares (uop tier off, 169 steps, 882 M weighted insns)

`blocks.js setB/hist.json EXE --hle=<fold entries>` (fold HLE blocks weigh 1):

| Share | What |
|---|---|
| **21.6%** | var-list backward scan loop 0x4a8a4c/0x4a8a5b (27.2 M iterations) |
| ~13–15% | object instance table: nth 0x4aeee0 (2.63 M calls, each also calls DynArray length 0x406d64), 0x4aee7c, 0x4aee54 |
| ~14% | GML tree walk itself (eval 2.4, var-read node 2.5, binary node + op 3.7, call node 1.6, script call 2.2, statements/assign/code exec ~2.5) |
| ~6.5% | RTL record + LStr remaining after the Delphi fold |
| ~5.5% | collision: bbox test 0x4aceec 3.0 + scan 0x4e3ed0 2.5 (+ collision-event pass 0x539bb4 ~2) |
| rest | unlabelled runner pages 0x4b0000 (6.5%, hot 0x4b03c0), 0x4af000, 0x55c000, … |

On main, the uop tier runs the scan loop as a resident program (the 20261126 census shows 204 blocks per entry at 0x4a8a4c), so its CPU share there is below its 21.6% instruction share. The old attribute.js "uop%" column undercounted it at 1.8%.

### Recommendation: (c) targeted folds, not a GML evaluator

1. **Var-list lookup fold**: about 20% of guest instructions; the largest single lever and exact by construction.
   - Run the 0x4a8a30 scan natively, as a Delphi-fold-style HLE on the loop or on the whole lookup.
   - Optionally add a validated per-list index hint keyed by list, checked by `rows[i].id == id` with no later duplicate.
   - Exit state is esi/ebx/edi/ecx plus the last cmp's flags. Charge the branch clock per iteration, as the Init/Move folds do, so `--branch-clock` stays invariant.
   - A generic strided-search idiom in the loop matcher would also catch it.
2. **Instance-table fold**: about 10–13%. 0x4aeee0 / 0x4aee7c / 0x4aee54 are pure bounds-checked dynarray reads; fold them with DynArray length.
3. **FinalizeArray fold coverage**: a few %. Find why the 16-Value argument arrays fall back.
4. **(a) Native numeric GML evaluator**: it can remove at most the ~14% tree walk, and only the numeric 72% of it.
   - It still pays the var lookups (item 1).
   - It must reimplement or fall back on the builtin-variable getters (34.5% of reads), GM's real/string semantics and error paths.
   - Revisit only after items 1–2.
5. **(b) Partial evaluation**: no. Its targets are tree shape and constants, while the cost is in lookups and instance loops.

## GM fold (branch opt/gm-fold), 2026-11-26

Evidence: `scratch/runs/20261126-gm-fold/`. Items 1–3 of the recommendation
above, as extra paths of the Delphi fold's handler 395 under a separate
mask (`$gm_fold`, `--gm-fold=N`, default 7; `set_gm_fold` export). The
native code is `$gmf_run` (10-helpers-delphi-fold.wat), which writes no EIP;
the handler applies its result.

- **Matching.** By body signature, never by address: first dword, FNV-1a
  over the body with rel32 bytes masked, plus callee checks. The same bodies
  are in all 13 GM5/GM7/GM8 runner PEs in `test/binaries/candidates`
  (`node tools/delphi-detect.js DIR` prints `gm=`). Metrojd GM7 has them at
  0x4aa378 / 0x4b04f0 / 0x4b048c / 0x4b0464.

| Mask bit | Id | Spelunky VA | What |
|---|---|---|---|
| 1 | 10 | 0x4a8a4c | var-list backward scan loop (21 bytes, 40-byte rows); exit at +0x15 |
| 2 | 11 | 0x4aeee0 | 2-D instance read, fields +0x84 (counts) / +0x80 (rows) |
| 2 | 12 | 0x4aee7c | 2-D instance read, disp8 fields +0x7C / +0x78 |
| 2 | 13 | 0x4aee54 | 1-D instance read, +0x7C |
| — | 14 | 0x406d64 | DynArray length, the callee of 11–13 (checked, registered for SMC) |
| 4 | 4+0x400 | 0x406534 | `_FinalizeArray` kind 0x0E (records) whose only managed field is one AnsiString |

- **Why FinalizeArray fell back.** The id-4 native path took only `ecx == 1`
  with kind 0x0A (one AnsiString). The 16-Value GML argument arrays are kind
  0x0E (RValue records, string at +0x10) with n = 16, so every call fell
  back. The record path is gated at decode on `_FinalizeArray`'s record loop
  (+0xB0) calling the id-3 `_FinalizeRecord` that calls it back (+0x21).
  A last reference mid-array (a free) hands the element to the guest: the
  path rebuilds the record loop's state at its top (+0xA7) after k elements
  and resumes there; k = 0 falls back.
- **Branch clock.** Var scan: 2 per trip; it stops at the loop head after
  any whole trip, where the threaded loop stops when the budget runs out.
  Instance reads: 1 / 5 / 6 / 7 before the RET. Records: 6 + Σ(12 +
  `_LStrClr`'s own) + 1.
- **Latent bug fixed in id 1.** The released path of `_LStrClr` did not set
  CF = 0 (its TEST does), so a caller's CF = 1 leaked through.
- **Index hint: not done.** Checking a hint needs "no later duplicate", which
  is the scan of the rows above it anyway.
- **Exactness** (`--branch-clock`, fold vs `--gm-fold=0`):
  - Spelunky Classic, the sweep2 `spel` route (32700 batches, 6 gameplay
    cycles) on the box: every arm (control module twice, fold module mask
    0 and 7, the split module mask 0 and 7) gives 3413254 API calls, and
    the same digest of the 2 MB runner image hexdumped at 29000 and 32600.
  - Metrojd GM7 (`--d3d9-gps=null --batch-size=100000`, 4000 batches): masks
    7/0/1/2/4 give the same 4407516 API calls; 7 vs 0 give the same image
    dumps at 2000 and 4000.
  - A single headless-GL pair once differed by a diagonal line. Every rerun
    of the same mask matched mask 0, and the image dumps match, so this is
    attributed to headless GL rather than the fold.
  - `test/test-delphi-fold.js` covers var-scan hits, duplicates, misses and
    page-straddling rows; every instance-read branch; record arrays; SMC
    mid-loop, mid-body and callee writes; `set_gm_fold(0)`; and every
    budget.
- **Hit counts, Spelunky route (mask 7).**
  - Var scan: 452999 native / 430 fallback, 45.3 M trips (≈100 rows per
    lookup).
  - Instance reads 2-D wide / 2-D byte / 1-D: 9.65 M / 4.14 M / 6.69 M native.
  - Record arrays: 1.15 M native, 840 resumed.
  - uop blocks fall from 1.84 G to 1.60 G (fold entries leave uop programs).
- **First layout cost.** With the GM paths inline in `$th_delphi_rtti`,
  the handler grew from 9.8 KB to 13.7 KB of Ion code (V8: 20.6 KB to
  23.8 KB). The GM paths now run in `$gmf_run` (commit 7a8196ba6), so Ion
  is back to 10.5 KB. Single box runs had suggested the inline layout cost
  ~10%; the 6-rep lane put both layouts inside the box's noise.
- **Guest-instruction shares.** Method: `blocks.js` on one gameplay cycle
  (29000..29600, `--no-uop --handler-hist-*`, box); fold entries weigh 1.

| | control | fold (7a8196ba6) |
|---|---|---|
| threaded weighted insns / cycle | 111.7 M | 61.2 M (−45%) |
| var-list scan loop | 20.4% | 0.05% |
| object instance table | 16.9% | 1.35% |
| RTL record init/finalize/copy | 4.5% | 3.6% of the smaller total |
| top of the list now | — | collision bbox 0x4aceec 7.2%, collision scan 0x4e3ed0 7.0%, var-read node 4.5%, eval dispatch 4.3% |

- **Timing.** One box: Boat 4 vCPU AMD EPYC, node 24.22.1, x86-64.
  - Method: sweep2 harness, `--branch-clock`, whole-run `/usr/bin/time`
    user CPU, 6 interleaved reps.
  - Arms: n1/n2 are the control d4cb724ef built twice; ctl2/fold2 are
    7a8196ba6 at `--gm-fold=0` / default.
  - The box was noisy: per-arm spread was 8–33%.

| Workload | Measure | n1 median | null band (n2) | fold2 vs ctl2 | fold2 vs n1 |
|---|---|---|---|---|---|
| spel30 (30 gameplay cycles, 47100 batches) | whole run | 66.24 s | +0.52% | **−5.15%** (min −6.21%) | −4.72% |
| spel30 | window 29600:47000 (gameplay) | 16.53 s | +0.97% | **−18.66%** (min −16.19%) | −16.33% |
| spel30 | window 21000:29000 (title → tutorial) | 14.20 s | +0.13% | −11.95% | −12.26% |
| spel (6 cycles) | whole run | 54.95 s | −0.47% | −6.05% (min −3.60%) | −3.27% |
| heroes2_demo (non-GM control) | whole run | 5.06 s | −0.40% | +1.57% | −3.85% (inside the ±20% spread) |

- **Native code** (V8 and SpiderMonkey, arm64 laptop and x86-64 box).
  - The var-scan loop's fast path (same page) has no call.
  - V8 keeps most of the loop in registers; one stack reload per trip on
    x86-64.
  - Ion keeps every loop variable in stack slots, on both architectures.
    Moving the loop into its own small function did not change that (Ion,
    arm64; variant not landed). The likely cause is the cold `$g2w`/`$gl32`
    calls inside the loop: SpiderMonkey's wasm ABI has no callee-saved
    registers.
  - Next lever for Firefox: a call-free inner loop per guest page.

### Collision scan fold (opt/gm-fold2, run 20261127-gm-fold2)

- **What.** The line and point collision scans' per-instance loops run
  natively in `$gmf_coll` (`--gm-fold` bits 3 and 4, default mask now 0x1F).
  - Line scan: entry 0x4e3faf (loop head inside the scan at 0x4e3ed0), its
    bbox test 0x4aceec. Point scan: entry 0x4e396b, its test 0x4ac734.
    Both tests run only as callees (sig ids 17/18), never folded alone.
  - Per trip: read row[j] through the instance read (id 11 body plus its
    DynArray length), skip self (`notme`), skip deactivated (`+0x108`),
    then the test's four compares against the shape's min/max. A trip that
    gets past all four (a hit), a nil or out-of-row instance, a NaN shape,
    an x87 push into a valid slot, the branch budget or the chunk end stops
    the loop **at its head before that trip**; the threaded code runs it.
    With no trip done it falls back (`cmp byte [ebp+8],0`, resume +4).
  - Branch clock per trip: 12 (self skip), base+12 (deactivated), base+24+t
    (test reject; base 10 with `notme`, else 0; t = 2 + jmp bit per stage
    for line, the stage number for point), as the threaded code charges.
  - Exit state: EAX/ECX/EDX/EBX/ESI, inc/dec flags, the x87 scratch slot,
    its raw shadow bit and C0–C3/TOP.
- **Scope: Game Maker 8 only.** GM7's line test (Metrojd) uses bbox
  offsets 0xc0/0xc8 and no FWAIT, so it does not match. In the GM corpus
  only Spelunky.exe and its config.exe match.
- **SMC.** `$dfold_code_write` now drops **every** range group on a hit.
  The scans at 0x4e3000 rest on code at 0x4ac000 (tests, instance read)
  and at 0x406d64 (DynArray length, System). A per-group drop missed a
  write into a callee in another group; that latent gap also applied to
  the id 11–13 reads.
- **Hits (Spelunky route, 32700 batches, box).**
  - Line scan: 4506 ran to the end, 1226 fallback, 1251 stopped at the
    head. Point scan: 7194 / 3527 / 3468.
  - 3.98 M native trips.
  - inst2w native drops from 9.65 M to 50 k because its calls from the
    scan loops are now inside the fold.
- **Exactness** (`--branch-clock`).
  - Spelunky spelx route (box): masks 0x1F, 7, 0, 8, 16 and the previous
    branch's default (285726c8b, mask 7) all give 3,413,254 API calls,
    runner-image digest c50420bc4282c74f (two 2 MB dumps at 29000 and
    32600, the same digest as the 20261126 run) and end frame
    6a4436d8e792d22f.
  - spel30 timing lane: all 24 runs give 4,845,761 API calls and the same
    end frame.
  - Metrojd GM7 (laptop, 4000 batches): mask 0x1F and mask 0 give 4,407,516
    API calls and image digest 34483b6f817da97d. The new bits are inert
    there: line/point 0/0/0.
  - `test/test-delphi-fold.js`: 19 scan cases with the x87 file compared;
    every budget; SMC in the loop, both tests, the instance read and the
    DynArray length; one x87 register in use and a full stack;
    `set_gm_fold(0)` and `(8)`.
- **Guest-instruction shares.** One gameplay cycle (29000..29600,
  `--no-uop --handler-hist-*`, box). Same `g1` module at `--gm-fold=7`
  vs default. `blocks.js` with HLE entries = the 7 Delphi RTL entries +
  Move 0x4030a8 + the GM entries; this set reproduces the 20261126 totals
  (111.73 M / 61.22 M) exactly.

| | mask 7 (before) | mask 0x1F (after) |
|---|---|---|
| threaded weighted insns / cycle | 60.99 M | 45.76 M (−25.0%) |
| bbox test 0x4aceec | 7.21% | 0.02% |
| collision scan 0x4e3ed0 | 6.85% | 0.05% |
| page 0x4ac000 (other box tests, reads) | 5.67% | 0.71% |
| page 0x4e3000 (scan bodies) | 4.99% | 0.17% |
| var-read node 0x527530 | 4.47% | 5.96% |
| collision-event pass, page 0x539000 | 4.46% | 5.95% |
| eval dispatch 0x52786c | 4.33% | 5.78% |
| page 0x406000 (System) | 3.77% | 5.02% |
| RTL record init/finalize/copy | 3.65% | 4.87% |
| extension/script call 0x5290fc | 3.53% | 4.70% |
| binary node + op | 6.74% | 8.98% |

- **Timing.** One box: Boat bx_acc8e7vw, 4 vCPU AMD EPYC, node 24.22.1
  (V8 13.6), x86-64, deleted after the runs.
  - Arms: n1/n2 = 088db1f91 built twice (default 0x1F); m7 = the n1
    module at `--gm-fold=7`; cur = 285726c8b (the previous branch's
    default, mask 7). 6 interleaved reps, `--branch-clock`.
  - The box was noisy: per-arm spread 19–40% on spel30. The whole-run null
    band (6.1%) is wider than the whole-run effect, so whole-run CPU does
    not resolve it.
  - The gameplay window does resolve it. n1 beat m7 in all 6 paired reps
    (ratios 0.63–0.83), and n2 beat it in 5 of 6.

| Workload | Measure | n1 median | null band (n2) | m7 vs n1 | cur vs n1 | paired n1/m7 median |
|---|---|---|---|---|---|---|
| spel30 | whole run | 65.27 s | 6.14% | +2.8% | +4.3% | 0.96 (−4%, inside the band) |
| spel30 | window 29600:47000 (gameplay) | 11.51 s | 4.64% | **+38.1%** | +35.3% | **0.755 (−24.6%)** |
| spel30 | window 21000:29000 (title → tutorial) | 12.50 s | 1.08% | +10.0% | +12.2% | — |
| heroes2_demo (non-GM control) | whole run | 5.17 s | 7.07% | −3.2% | −6.0% | inside the ±50% spread |

- **Native code** (box x86-64; SpiderMonkey 162 Ion, V8 16.0.133 d8
  TurboFan; `wasm-native.js --index` from `build/watx-facts.json`).
  - `$gmf_coll`: Ion 2707 bytes, V8 3200 bytes. Neither engine inlines it
    into `$gmf_run`, so `$gmf_run` (Ion 2298 / V8 15936 bytes) and
    `$th_delphi_rtti` (Ion 8913 / V8 23168) grew by 0.3–1.5% against 285726c8b.
  - Each trip's guest reads are out-of-line calls. In Ion: 18 `$gl32`,
    4 `$gl64` (the shape doubles) and 3 `$gl8` sites. V8 has 21 calls to
    one memory helper.
  - Next lever inside the fold: resolve the row, instance and bbox pages
    once per trip with `$g2w` and read them with plain loads.
- **Not folded: the var-read node 0x527530 and the eval dispatch 0x52786c.**
  - The var-read node opens an SEH frame (`push fs:[0]` with handler
    0x527728), zero-inits four managed locals finalized in its
    try/finally, and switches on owner+7 into paths that call the Delphi
    builtin-variable getters (34.5% of reads), the instance-list lookup
    and CopyRecord. An exact fold has to reproduce the frame chain and the
    finally, or fall back on every path that is not "unqualified user real
    variable", which is the part already folded below it (var scan,
    CopyRecord).
  - The eval dispatch is clean: 13 instructions of compare chain, then a
    call to the kind's handler. But a fold saves only the chain (about 4
    blocks per eval; the share is the chain itself), and its callees stay
    threaded. Worth it only as the entry of a numeric-subtree evaluator
    (item 4 of the recommendation above), not alone.
- **What next, by share after this fold.**
  1. **Collision-event pass 0x539bb4** (5.95%). It is the same machinery:
     a pair list `[0x58f550]`, A×B instance loops through the instance
     reads 0x4aee54/0x4aee7c, a deactivated byte at +0x108 and the box
     test. Its inner loop (0x539c22..0x539c5f, ~97 k trips per cycle) is
     a direct extension of `$gmf_coll`.
  2. Call-free page-local reads inside `$gmf_coll` and the var scan
     (native-code item above).
  3. The GML tree walk (var-read node, eval, binary node/op, call node,
     script call: about 29% together now) is the next large block. It needs a numeric
     subtree evaluator with fallback, not more single-function folds.

### Collision-event pass fold and call-free reads (opt/gm-fold3, run 20261127-gm-fold3)

- **What.** `--gm-fold` bit 5 (default mask now 0x3F) runs the GM8
  collision-event pass 0x539bb4 natively in `$gmf_cev`, entered at any of
  its three loop heads: outer +0x24 (sig id 19), middle +0x6E (20), inner
  +0xAE (21). The fallback performs the head's first instruction
  (`mov eax,[abs32]`, resume +5; `mov eax,[esp+8]` for the inner head,
  resume +4).
  - Signature: the 0x268-byte body (id 23, 20 rel32 + 7 abs fields
    masked). The two instance reads it calls must be ids 13 and 12. Its
    pair test 0x4ad1a0 (id 22, 0x16B bytes) is checked too. The abs
    operands must agree pairwise (0x25 == 0x37 for the pair list; 0x4A ==
    0x6F == 0x91 == 0xC2 for the object table). SMC ranges are registered
    for the body, both reads' trees and the test. The SMC group limit went
    from 4 to 6.
  - Units run head to head. The working state is committed only when a
    whole unit completes. Stops are at a head, on: a box hit, a nil
    instance, NaN, a bad read, or when the budget is used up. A pair that
    gets through rejects R1 (3 or 7 branches) and R2 (9) and reaches TEST
    (2+k for reject k) is charged as the threaded code charges it.
  - Exit writes EAX..EDI, the changed frame dwords, the flags (CF source,
    then the INC and DEC) and `d_charge(acc-1)`.
- **Call-free guest reads** in `$gmf_coll`, the var scan and `$gmf_cev`.
  - The `gmf-wa`/`gmf-ld` macros keep one translated page per stream: a
    page tag plus a wasm-minus-guest delta. The miss path is `$gmf_xl`.
    - It treats the direct window as affine.
    - It rejects the shared heap and the DIB window.
    - Otherwise it calls `$guest_page_translate`.
    - A page straddle or a NULL translation sets `$gmf_bad` and reads the
      NULL sentinel. The trip is then discarded and the guest makes the
      access from the head.
  - `$gmf_coll` keeps three streams: misc, row and instance.
- **Hits (spelx route, 32700 batches).**
  - Units: 6.10 M, plus 4.10 M middle trips.
  - By head (end/fallback/stopped at a head): outer 257/133/951, middle
    807/757/0.
  - **The pair test never ran natively (`pairs=0`).** Every unit in this
    route either ended at R1/R2, or stopped or fell back before a TEST
    trip.
  - The id 12/13 guest-called reads drop from 6.29 M and 9.97 M native
    (mask 0x1F, spel30) to 64 k and 785 k, because the pass's calls to
    them are now inside the fold.
- **Exactness** (`--branch-clock`, box bx_fnceb6w6).
  - spelx: masks 0x3F, 0x1F, 0x20 and 0, `--no-delphi-fold`, and the
    previous branch's module 420e05ad1 all give 3,413,254 API calls,
    runner-image digest c50420bc4282c74f and end frame 6a4436d8e792d22f.
  - spel30: all 30 runs (6 exactness arms, 24 timing runs) give 4,845,761
    API calls and the same end frame.
  - Metrojd GM7 (laptop, 4000 batches): masks 0x3F, 0x1F and 0 and
    `--no-delphi-fold` give 4,407,516 API calls and digest
    34483b6f817da97d. It has no event-pass match.
  - `test/test-delphi-fold.js` covers:
    - event cases for the mixed, same-object, out-of-range,
      deactivated-first, empty-pair, middle-hit, nil, first-hit and
      no-pairs cases, under every budget;
    - entry at each head;
    - SMC in the body, the test and both reads;
    - the mask (0x1F leaves the pass alone, 0xFF clamps to 0x3F).
- **Guest-instruction shares** (one cycle 29000..29600, `--no-uop`, box; e1
  at `--gm-fold=0x1F` vs default; blocks.js HLE set as above plus
  0x539bd8/0x539c22/0x539c62).

| | mask 0x1F (before) | mask 0x3F (after) |
|---|---|---|
| threaded weighted insns / cycle | 44.82 M | 42.81 M (−4.5%) |
| page 0x539000 (event pass) | 3.97% | 0.01% |
| object instance table reads 0x4aee7c.. | 0.58% | 0.38% |
| var-read node 0x527530 | 6.08% | 6.37% |
| eval dispatch 0x52786c | 5.90% | 6.17% |
| page 0x406000 (System) | 5.13% | 5.37% |
| RTL record init/finalize/copy | 4.97% | 5.20% |
| extension call 0x5290fc | 4.80% | 5.03% |
| binary node + op | 9.16% | 9.59% |

- **Native code** (`wasm-native.js --index` from `build/watx-facts.json`).
  - Captured on the box (x86-64; SM 162 Ion, node V8 13.6 TurboFan) and on
    the laptop (arm64; SM 155 Ion, V8 13.6).
  - wasm-native's own call labels come from a `combined.wat` walk that
    drifts from the compiled index space. Callees are therefore named by
    run-local tools:
    - `native-calls.js` maps a label back to its walk index, then to
      watx-facts.
    - `v8-calls.js` fits V8's jump-table slot offset against SM's callee
      set.
  - Both architectures agree:

| function | before (420e05ad1) | after (eb7e6df9e) |
|---|---|---|
| `$gmf_coll` Ion | 18 `$gl32`, 4 `$gl64`, 3 `$gl8` | 0; 25 `$gmf_xl` miss-path calls |
| `$gmf_coll` V8 | 21 `$gl32`, 3 `$gl64`, 3 `$gl8`, 2 `$g2w` | 0; 5 `$gmf_xl` |
| `$gmf_cev` Ion / V8 | — | 0 `$gl*`; 38 / 18 `$gmf_xl`, 6 `$gs32` (exit) |
| `$gmf_run` Ion | 11 `$gl32`, 3 `$gl8`, 1 `$g2w` | 9 `$gl32`, 3 `$gl8` |

  - The `$gl*` calls left in `$gmf_run` are the record-array (id 9) and
    instance-read (ids 11–13) paths. The var scan in it is call-free.
  - Each `$gmf_xl` call sits behind a page-tag/offset compare and `cbz`
    (`jz` on x64). The in-page path is a plain load. Ion keeps `$gx` in a
    stack slot.
- **Timing.** One box: Boat bx_fnceb6w6, 4 vCPU AMD EPYC, node 24.22.1,
  deleted after the runs (GET 404).
  - Arms: n1/n2 = eb7e6df9e built twice (default 0x3F); m31 = n1 at
    0x1F; old = 420e05ad1.
  - 6 interleaved reps on spel30 and on Heroes II.
  - **The box was noisy and the effect is not resolved.** The same n1
    configuration took 90.6 s in the exactness lane and 55–62 s in the
    timing lane. The null pair differs by 7% (paired n2/n1 median, range
    −5..+15%).

| Workload | Measure | n1 median | n2/n1 (null) | m31/n1 | old/n1 |
|---|---|---|---|---|---|
| spel30 | whole run | 56.89 s | +7.0% | +7.8% | +7.5% |
| spel30 | window 21000:29000 | 10.57 s | +6.9% | +5.8% | +7.6% |
| spel30 | window 29600:47000 (gameplay) | 10.20 s | +3.9% | +11.0% | +9.3% |
| heroes2_demo | whole run | 4.64 s | −4.8% | −3.3% | −1.4% |

  - Against n2 instead, m31 is −1.7% / +4.8% (whole run / gameplay window)
    and old is +1.0% / +5.2%. Both are inside the band.
  - The −4.5% instruction drop predicts at most a few percent of CPU,
    which this box cannot separate. Its earlier −24.6% window result was
    for a 25% instruction drop.
- **What next, by share after this fold.**
  1. The GML tree walk: var-read node, eval dispatch, binary node/op,
     call node, script call, var-list other. That is about 35% together
     now, and needs a numeric subtree evaluator with fallback (see the
     recommendation above).
  2. RTL record init/finalize/copy and System page (about 10.5%):
     callers of the already-folded helpers whose own prologues still run
     threaded.
  3. The event pass's TEST stage never ran natively here. The 1.5 k
     fallbacks / 950 head stops per route are where its remaining
     threaded work goes. Count why each unit stops before widening the
     fold.

## Ruled out

- The crash labelled `UNIMPLEMENTED API: ... KERNEL32.DLL#18` during splash
  setup was a **mislabel**; the trace showed
  `WebBrowserOleObject_GetClientSite`.
- Slow loading is not an API storm and not the bundled DLLs.
- The post-init exit is not a crash, a failed Present, or input: no keyboard
  read occurs between config load and the end path; the Enter keyup from the
  sound box was consumed by the form before scripts ran.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route-finder rtd (`scratch/runs/20261130-bench-more-apps/routes/rtd.json`,
generator `scripts/rtd-routes.js`). Args `--d3d9-gps=null --screen=1024x768
--batch-size=100000 --branch-clock`, 28900 batches, window 28500:28900.

- Under `--branch-clock` the old Left hold (25040-27440) walks past START.
  Release Left at 27200; the player stops in front of START (27140-27320 all
  work).
- **Input-poll gap in the title room:** about every 375 batches the guest
  sits ~158 batches in the GM8 pacing wait (0x4081c0 / spin 0x49a6bf,
  EAX=0x102 WAIT_TIMEOUT) without polling messages. An Up of 27560-27620 fell
  inside one (27505-27663): keydown and keyup arrived in the same poll at
  27664 and the door ignored it. Up 27560-27800 spans a poll and enters.
- 27900:28300 is the load (16 presents); the tutorial cave ("WELCOME TO THE
  TUTORIAL CAVE!", HUD 4/0/2/$0) is up by ~28300. In the level a batch is
  ~75 ms user and ~0.43 presents, so short holds land. Window inputs: 100-batch
  cycles of Right 40 + Z jump + X whip, Left 40 + Z + X, from 28300.
- **Pacing wait share in gameplay** (separate value-probe run, 29800:30600):
  0x49a64c called 157 times for 314 presents, 134 with 0 us (frame already
  late), 23 with 8235 us; the spin loop head 0x49a6bf ran 23 times (parked).
  About 0.19 s of 60.7 s window guest time, ~0.3%: the window is CPU-bound,
  no extra args needed.
- Exact across D x2, `--uop-opt=0x6ffdb7 --no-fpu-direct`, `--uop-opt=0xffdb7`:
  Stats `3410500 API calls, 28900 batches`, window blocks 152094121. A
  `--d3d9-gps=software` run gives the same Stats and blocks; its frames: 28505
  and 28700 player at the entrance door whipping, 28860 mid-jump right with the
  whip out ("PRESS Z TO JUMP."), end on the ledge whipping left. Loaded box:
  window user 22.4-31.1 s, run wall 133-169 s (loading ~110-135 s).

## Silent browser exit and slow desert/title phase (Safari, 2026-12-08)

Run `scratch/runs/20261208-spelunky-exit/`; the user's perf stream is in
`scratch/runs/20261208-spelunky-safari-hud/perf.ndjson`.

**Pattern.** Safari 26.4 on an M1 with Threads on. Four page sessions ended
with no crash overlay; the shell's `onStopped` put the desktop back. Three of
them (sjtol1, d0mhg0, 4h3byu) stopped at exactly presents 2170-2172, where the
"Derek Yu presents" text ends and the desert scene starts. A fourth (h1t6zj,
intro skipped with Enter) stopped at present 542, which is the same transition.
After the stop, `blocksTotal` is frozen in every later HUD record, so no step
ran at all. One session (pwiy7h) got past that transition, ran slowly for
about 30 s, and then ended the same silent way at present 2692.

**Not reproduced outside Safari:**
- Headless `--threads`, gps=null, 40k batches (h1): no exit.
- Chrome SwiftShader (b1, b2) and Chrome ANGLE/Metal (b3, b4; b4 ran 316 s):
  went desert, then cave, then rope descent, then back to the attract loop. No
  exit, no trap, no worker error.

In every run the `supersound.dll` streaming thread (start 0x865d06) is created
around the desert transition and spawns guest Worker 2. That is the one new
Worker in the window where Safari stops, and it stays the leading suspect.

**Esc and quit paths.** The `ExitProcess`, `PostQuitMessage` and `DeleteFileA`
traces stay empty in these runs:
- h3: Esc during the intro.
- h5: Enter, Enter, then Esc in the title.

So Esc does not end the game, at least at these points. Whether the h5 key
presses landed in the title room was not verified with a capture.

**Emulator bug fixed.** Every Threads-mode stop path in `host.js` called
`logToUI` and `stop()` but never `onFatal`. That covers a guest trap reported by
the Worker, an unsupported yield, and a thrown worker loop (which includes a
rethrown guest-thread Worker spawn failure). A crash in Threads mode therefore
looked exactly like a clean ExitProcess. All three now also go through
`_reportThreadsFatal`, which shows the crash report
(`test/test-browser-threads-fatal-report.js`). The next Safari repro will show
the actual error text.

**Slow phase.**
- On SwiftShader the render worker is fill-bound (getError, bufferData,
  colorMask, drawElements), and the guest worker spends 83% of its time in
  `waitDrained`. Ignore that result.
- On ANGLE/Metal the render worker is 79% idle. The guest worker is 80% wasm,
  with `$uop_fast` at 30%. This is the GML-heavy desert and title rooms at
  400-870k blocks/present (see the title-room phase above), giving 29-48
  presents/s at 8-12M blocks/s in Chrome.
- Safari's roughly 5M blocks/s in the same rooms predicts the user's 11-15
  presents/s. It is guest CPU, not a new regression.

**Not a cause:** `ole32.dll` and `shell32.dll` are missing from
`test/binaries/dlls` everywhere. The page 404s on them and falls back to the
built-in WAT implementations, and the game runs the same way in Chrome.

## Safari Threads trap at 0x881337: `_CIlog` with no msvcrt.dll (2026-12-09)

Run `scratch/runs/20261209T2330-spelunky-safari-trap/`.

**Report.** Safari 26.4 with Threads on, build c1e448052:
`guest trapped in worker: Unreachable code should not be executed`.
The state was EIP=prev_eip=0x881337, eax=0x80 ecx=0x500 edx=0 edi=0x40
ebp=0x100. 0x881337 is supersound VA 0x1001F337, `jmp [0x1002FB50]`, the
`MSVCRT!_CIlog` import thunk. The Vorbis setup reaches it when `title.ogg`
opens, the moment the streaming thread (0x865d06) starts.

**Cause.** `msvcrt.dll` was not loaded as a real PE, so supersound's CRT
imports bound to the built-in WAT CRT. That CRT had no handler for any `_CI*`
x87-stack helper except `_CIpow`/`_CIfmod`, so the thunk hit
`$crash_unimplemented`. No JSC or Threads bug is involved:
- `node test/run.js` with `test/binaries/dlls/msvcrt.dll` hidden traps at the
  same EIP with the same eax/ecx/edx/edi/ebp at batch 22049.
- Playwright WebKit 26.0 in Threads mode traps at 86 s with the identical
  state, but only when msvcrt.dll is not served.

The page fetches it from `binaries/dlls/`, which is gitignored. In the owner's
`scratch/wt/devserve` tree the game files were linked at 22:03:50, the server
started at 22:05, and `binaries/dlls/` was linked only at 22:06:12. A launch in
that window gets exactly this trap. With msvcrt.dll present, oleaut32 loads at
0x994000 (msvcrt's usual slot) and the game runs in both engines.

**Fix.** Handlers for `_CIsqrt _CIsin _CIcos _CItan _CIatan _CIasin _CIacos
_CIlog _CIlog10 _CIexp _CIatan2` in `09a6-handlers-crt.wat`. Each computes
what the matching cdecl handler computes. They pop the operand(s) from the x87
stack, push one result, and pop only the return address. When the real
msvcrt.dll is loaded its authentic exports still run: these are not native
overrides. Test: `test/test-crt-ci-x87-helpers.cjs`. After the fix:
- WebKit Threads without msvcrt.dll reaches the title room (Start/Scores) at
  260 s with no trap.
- The CLI without msvcrt.dll reaches the title at 40k batches.

`node tools/unimplemented-imports.js .../supersound.dll` still lists `fseek`,
`perror` and `__CxxFrameHandler` for a msvcrt-less launch; none was reached in
these runs.

## Safari speed: JSC split and the object-filter fold (2026-12-08)

Run `scratch/runs/20261208-spelunky-speed/`; box timing on a Boat x86 box.

### Safari gap: guest CPU, not JSC tiering

- **JSC vs V8 on the same wasm.** Title and gameplay windows were recorded
  with `tools/wasm-replay.js` (gexp module) and replayed on jsvu `jsc` and
  `d8`. On x86 JSC matches V8: title 245 vs 263 ms, gameplay 7.3 vs 7.3 s.
  The hot functions reach OMG: `--useOMGJIT=false` makes the same replay
  2.2x slower. Neither `return_call_indirect` (the dispatch macro), tail
  calls nor function size keeps them in BBQ. On the M1 laptop JSC user CPU
  was 1.1-1.2x V8's for the same windows (laptop load 100+, smoke level).
- **Safari session (dev server, Threads, HUD perf stream, laptop smoke).**
  While the tab was visible: 6-10 M blocks/s against Chrome's 10-13 M/s
  on the same laptop, at 220-290 k blocks per present in the desert/title
  rooms, i.e. 23-30 presents/s. The user's 10-20 presents/s fits the
  same blocks/s at the 400-870 k blocks/present phases. The laptop ran at
  load 55-300 from other agents throughout, which depresses Safari's
  numbers too.
- **Page/render side: not settled.** The window went hidden behind another
  app part-way, which invalidates those samples, and the `--d3d9-gps=null`
  arm was not run in Safari. Chrome's render worker is 79% idle in the same
  rooms, so the guest worker is the first suspect; a clean visible Safari
  session with gps on vs null is still the test that splits it.

### Hot list after the 2026-11 GM folds (box, main thread only)

`--handler-hist-thread=0` matters: headless runs over-weight the
`supersound.dll` mixer thread (tid 2). Rtd route, branch clock, gameplay
window 28500:28900, title window 23460:23860; uop on and off.

- **Gameplay: the object-filter instance loop at 0x55cd98** (a `with
  (obj)` / instance iteration that keeps instances whose object is `obj`
  or a descendant) with its parent test 0x4b03c0 (recursive isChild), the
  exists/get helpers 0x4afcc4/0x4afdb0 and the list read 0x4ad5fc: about 14%
  of main-thread blocks in the loop itself, about 31% with the cluster, and
  63.7 M = 27% of the main thread's uop ops (program at 0x55cdbc). Folded
  now (below).
- Then the already-folded RTL helpers' callers (`System.Move` 0x4030a8,
  `_CopyRecord` 0x40674c and its tail 0x40685c..63, `_FinalizeRecord`
  0x4064e8, `_InitializeRecord` 0x406418: 5% / 5% / 1.5% / 1.2% of blocks
  each by entries), and the GML tree walk (0x52786c, 0x5291a7/0x529297/
  0x5292a6, 0x527557.., 0x525e18).
- **Title/desert rooms are scattered**: 0x4b0234 (event list walk),
  0x406d64 (DynArray length), 0x4b1d8c, 0x4bf486, 0x53e53c, and the GML eval
  chain from 0x52770d. No single loop is above a few percent there.
- Coordinator's idiom ranking, by what remains:
  1. GML tree walk (var-read node, eval dispatch, binary node/op): still
     the largest share, needs a subtree evaluator (see the recommendation
     above);
  2. value record copy / LStr refcount: the helpers are folded; what is
     left is their callers' own prologues;
  3. page 0x4b03c0: was the object filter's parent test; now inside fold 24;
  4. Delphi SEH frames, x87 in the binary operator, event-pass TEST
     fallbacks: none shows as a top block in these windows; not measured
     one by one.

### GM fold id 24: object-filter loop (gm-fold bit 6, default mask 0x7F)

- Matched at the loop head 0x55cd98 (body 0x4E bytes, FNV over the body
  with the three `[0x58fac4]` absolutes and four rel32 masked); `$d_check`
  also requires the three list reads to be one function matching id 28, the
  parent test to match id 25 and call itself, and its exists/get callees to
  match ids 26/27 over the same object table absolutes. All five bodies are
  registered for code-write invalidation.
- Per trip: v = list[i] (stop on out-of-range or nil, which the guest would
  fault on); `[v+0xCC] == obj` is a match; otherwise walk `[v+0xD0]` up
  through `[o+0x14]` parents (`$GMF_PARENT_MAX` = 32 deep, then stop) until
  the parent is `obj` (match), negative, past the table count or a hole. A
  match clears `[v+0x109]`. EAX/ECX/EDX/CF are reproduced per path (EDX is
  the table base when a hole ended the walk); the recursion's pushes below
  ESP are not, as for the other folds.
- Branch clock: 10 for a direct match; a walk charges 2/4/8/9/14 per level
  by how it ended plus 12 (no match) or 16 (match). A trip is taken only if
  the budget covers it; else it stops at the loop head. Ends at entry+0x4E
  (the loop's `jmp`) when EDI reaches 0.
- **Exactness** (`--branch-clock`, full route 28900 batches, box): the
  control build (origin/main c53aabb7a), the fold build, and the fold build
  with `--gm-fold=63` all give 3,404,453 API calls, 2080 presents and the
  same md5 of the 2 MB runner image hexdumped at 28500 and 28899
  (325c9fbdf286c075). Fold counts on that route: 1374 ends / 141 fallbacks /
  146 head stops, 345,651 trips. `test/test-delphi-fold.js` covers direct,
  by-parent, grandparent, no-match, past-count and table-hole parents, a
  start mid-list, every budget, and SMC in the loop and in the parent test.
- **Box CPU** (x86 Boat box, gameplay window 28400..29400 from each
  build's own snapshot, branch clock, user+sys of the whole run including
  the ~1 s snapshot load). Run sequentially, the box drifted 20-37 s per
  run and the control-vs-control null was +7.9%, so the arms were run
  **two at a time, concurrently**, so that both shared the same noise. n=8:
  fold vs control median **−1.74%** (7 of 8 rounds negative; the first round
  was +9.0% with a cold-start sys spike); null (control rebuilt) vs control
  median +0.62%, range −1.24..+1.92%. The gain is small for 27% of the uop
  ops because the uop tier already ran this loop as one compiled program;
  the fold mainly removes the recursion's calls, returns and stack traffic.
- **Native code** (`tools/wasm-native.js`, module 1f6de0bec034491b):
  - SpiderMonkey Ion: 2.8 KB on arm64, 2.4 KB on x64, with 12 call sites
    to `$gmf_xl`. Ion inlines no memory accessor.
  - V8 TurboFan: 16.1 KB on arm64, 16.6 KB on x64, with the reads inlined.
    The x64 direct calls are almost all to a handful of out-of-line stubs.
  - JSC: not disassembled. By the replay above, it reaches OMG for the
    module.
  - Captures are in the run's `native/` folder.
- Note `dump-mem`'s LEN is **decimal**: `0x200000` parses as 0 and dumps
  the default 256 bytes.

### Box setup notes

- `test/binaries/dlls/commctrl.dll` is a symlink to
  `../sims-native-common-controls/kommctrl.dll`; copying `dlls/` to a fresh
  box without following it gives a DllMain ENOENT at startup.
- `--edge-hist`, `--uop-census`, `--no-uop` and `--gm-fold` are part of the
  snapshot's run-config fingerprint, and the module sha must match: each
  build and mask needs its own snapshot.

## supersound mixer in the uop tier (2026-12-08)

Run `scratch/runs/20261208-spel-x87-mixer/`; design notes in
docs/uop-tier-design.md §28.

- The streaming-music thread (tid 2) spends its time in two supersound
  heads: the float32 mixer at runtime 0x8731b0 (DLL VA 0x100111b0, 11.3% of
  the gameplay window's µop dispatches, 1019 µops per entry) and a
  clamp/compare loop at 0x87f28a (VA 0x1001d28a, 5.8%).
- The mixer is straight x87 on float32 samples:
  `fld dword [ecx-4]; fsub dword [eax+0x18]; fstp dword [esp+8]`,
  four such triplets per iteration, then `fld st(0)` twice and
  `fxch st(3)` around register arithmetic. 0x87f28a interleaves
  `fcom st(1); fnstsw ax; fld m32; fcom st(2); test ah,0x41; fnstsw ax;
  jnz`, with `fxch st(1)` on two of its four paths.
- In the uop tier, `fld st(i)` and `fxch` were service ops (a round trip
  through 06's x87 interpreter each) and every x87 write re-derived the
  80-bit image. Both fixed in §28: the window replays guest-exact and
  retires 11.3% fewer instructions on the box rtd route (`--branch-clock`,
  28400 → 28900); the thread's service calls drop from 99.6M to 17.4M.
- The music thread's guest memory and audio part are identical across
  uop-tier changes; one dword (guest 0xCD202C) differs
  between any two boots and is already different in the start snapshots.

## Cross-app interpreter census (2026-12-08, run `20261208-interp-eval`)

Full write-up: `docs/uop-tier-design.md` §31. These are the Spelunky facts
worth keeping.

- In window 28500–28900 under `--branch-clock`, **59.8% of guest insns run
  threaded**, which is 28.4% of self CPU.
  - Of the threaded insns, 24.9% are `head-unsupported`. Most of that is the
    Delphi fold entries `0x40674c`/`0x4064e8`/`0x406418`/`0x4030a8`, which
    run natively by design.
  - The remainder is 26 heads refused on the SEH frame link
    `push dword fs:[eax]`.
- The GML evaluator `0x52786c` is 21 insn/entry, recursive, 0.91
  calls/entry, verdict `poor`. Its kind switch at `0x527896` is polymorphic:
  top-1 55%, top-2 97%.
- SEH enter/leave runs at about 2.8k/2.9k per M insns (2.9% of insns). No
  locked RMWs are hot.
  - FinalizeArray's fold fallback is 2%.
  - FinalizeRecord's is **32%**: 1.60M native, 749k fallback.
- AST node stability:
  - 3789 distinct nodes, 2782 of them for 90% of evals;
  - 0 kind changes;
  - 96.8% of evals on pages never written after warm-up.
  The GM5 runner (`castle_gm5`, identical eval code) instead rewrites its
  hot node page 17.5k times without changing a byte.
- `--uop-opt 0x4000000` (FS push m32, prototype only) cuts threaded block
  entries by 23%. It is exact, but CPU is within the box's null band.

## In-level speed, M1 Chrome vs WebKit (2026-12-12, m1-browser)

Run `scratch/runs/20261212T0120Z-m1-browser/spelunky/`. Driver: `scripts/spel-drive.js` (`chromium` or `webkit`). Current main b71dc6c51, `?app=spelunky_classic&perf`, Threads, muted.

The route is closed-loop on pixels, because the intro length varies and a fixed present count missed the START door:
1. Press Enter until the title room shows, checked on the rope pixel (1000,400).
2. Walk Left 260 presents into the wall.
3. Walk Right 21 presents, then press Up at the door.
4. Confirm the level by the red HUD heart at (208,134). Retry Right 3 + Up, up to 10 times.

The level was reached in all 6 measured runs with 0 retries. Each run then measures 3 x 10 s windows while moving (Left and Right, Z jump, X whip).

| | Chrome 158 headful | Playwright WebKit 26.0 headless |
|---|---|---|
| presents/s, median [range] | 59.8 [59.8-60.0] (60 cap = full speed) | 41.8 [36.8-42.7] |
| Mblk/s | 18.1 | 13.4 |
| per present: slice / round trip / page gap | 12.8 / 13.0 / 3.7 ms | 21.7 / 22.1 / 1.9 ms |
| render Worker drain | 112 ms/s | 766 ms/s (close to saturated) |
| page fps | 60 | 39 |

- Notes on the WebKit numbers: the laptop screen was locked. Headful WebKit was occluded and throttled to 1-2 page fps, so WebKit ran headless. Real Safari cannot be automated here.
- In WebKit the render Worker is the bottleneck, with a GPS sync wait of about 7-9 ms per present. The guest slice is also about 1.7x slower than in Chrome.

## GML expression evaluator HLE, GM fold id 30 (2026-12-12, spel-gml)

Source `src/10-helpers-gml-eval.wat`; `--gm-fold` bit 7 (0x80), off in the
default mask 0x7F. Evidence `scratch/runs/20261212-spel-gml/`. Disassembly
listings for every routine below are in its `dis/`.

### What it is

The Delphi fold's handler 395 at the evaluator entry 0x52786c. When the whole
tree under the node is made of modeled kinds, it is evaluated natively and the
call returns as the guest's would; otherwise the guest body runs, and its own
nested evaluate calls come back to the handler, so a subtree can still go
native. Plan first (guest reads only), then commit; nothing is written before
the plan accepts.

Gate: the exact build. FNV-1a over 0x525af8..0x5278fa (GF, instance get, var
read, operator routines with their 80-bit epsilons, eval) = 0x329db849,
0x4a8a30..0x4a8b0f (var list) = 0x8c70cd7f, 0x405958..0x405987
(_LStrArrayClr) = 0x1417b900, 0x406d64..0x406d6c (DynArray length) =
0x567cdfc7; _CopyRecord / _InitializeRecord / _FinalizeRecord must pass the
Delphi fold's own checks; the record typeinfo [0x5436f0] is 24 bytes with one
AnsiString at +0x10. The ranges join the fold's SMC groups.

### Modeled paths and their branch-clock counts

T(node) is the branches one evaluate call retires, its CALL and RET included.
CR = _CopyRecord = 15 + Move(16) + Move(4) (nil strings only).

| Node | T | Notes |
|---|---|---|
| 5 constant | 4 + CR | |
| 8 var, index 0 | 5 + 17 + path | path: local 4+VL; global 4+VL; self/other 5+VL; unqualified 1+GF+1+(global or self) |
| 1010 unary | 6 + 5 + T(child) + UO | `!` 5, `+` 4, `-` 6; `~` declines |
| 1011 binary | 7 + 12 + IR + 10 + T(l) + T(r) + BO | IR = _InitializeRecord's plan; FR of a nil temp = 10 |

- VL (0x4a8a30) = 5 + 2 x (rows scanned) + CR; not found or n <= 0 declines.
- GF (global-flag test) = 2 below id 100000, else 6.
- BO: `+` `-` 8, `*` 9, `/` 11 (declines on r == 0); `&&` 12/12/13 and `||`
  12/13/14 by path; comparisons 5 (op 101) or 8 + 2 + inner dispatch + body + 1.
  Comparisons go through diff = l - r against eneg/epos (+-1e-13 as 80-bit
  constants at 0x526e30/0x526e3c), and store tag 0 and 1.0/0.0.
- Every operator result goes into the left record; `&&`/`||` write only the
  f64; arithmetic keeps the tag.
- Declines: call nodes, kind 7, builtin getters (id < 10000), strings, NaN,
  owner iteration (-3, -4, >= 0), reads overlapping the result record or the
  stack below the entry ESP, depth > 64, an occupied x87 TOP-1 slot.

Root exit state (EBX/ESI/EDI/EBP restored; EAX 0):
const: ECX/EDX/flags of _CopyRecord's tail Move; var: ECX = E-20, EDX 0,
flags dec(1) after add; unary: ECX 0, EDX = the child's +0x30, test al,al
(AL=1); binary: ECX 1, EDX 0, flags of _FinalizeRecord's dec.

Not reproduced by design: the dead stack below ESP and the x87 physical images
the bodies' FLD/FSTP leave in empty slots.

### Differential test

`--gml-diff`: each outermost call the plan accepts records the expected record,
registers, EFLAGS, x87 TOP/tag/status and branch count, then runs the guest
body; the run loop's debug section compares at the return. `GML diff:` in the
run.js summary.

### Builtin getters

The builtin variable table holds rows of 80 bytes (0x50) at 0x6c8dd8 + id*80,
filled at run time: a ShortString name, the getter at +0x44, the setter at
+0x48. Instance get 0x525de8 calls `[0x6c8e1c + id*80]` for an id below 10000
(eax = instance, ecx = dst). The hottest ids in the boot to batch 28400 are
argument0 53, y 1, x 0, sprite_index 24, room 69, argument1 54,
image_index 25, visible 17 and object_index 13. All except object_index are
modeled natively, each gated by a hash of its code bytes:

- x and y are the f64 at +0x50 and +0x58; image_index is the f64 at +0x10.
- sprite_index is FILD of the dword at +8; visible is FILD of the
  sign-extended byte at +0xc8; room is FILD of `[[0x58f408]]`.
- argument0 and argument1 are _CopyRecord from `[0x58f6e4]` (+0 and +0x18).

The simple getters write only the tag (0) and the f64.

### Result (box, 2026-12-12)

The run was a snapshot at batch 28400, then the window 28401..29400. Both
arms used `--d3d9-gps=null`. There were 6 rounds; the two arms ran at the
same time, alternating which started first.

- Exactness:
  - `--gml-diff` over the window: 395,997 compared, 0 mismatched, 0 lost,
    clock offset [0,0].
  - A boot with the evaluator on from batch 0 reached the same 6,459,206 API
    calls at 28400.
  - Window API calls, presents (436) and draws (96,472) were identical in both
    arms.
- Coverage: 60% of entries run natively (2.74M of 4.56M in the boot; 397k in
  the window, 940k nodes). The remaining declines are mostly call nodes
  (1.37M) and strings (245k).
- Performance: the median host change was instructions:u -0.20%,
  cycles:u +0.57% and task-clock +0.58%. The cycle numbers ranged from -4.2%
  to +3.8%, which is noise.
- Conclusion: the GML expression evaluator is too small a slice of this
  window. A gain of 2G host instructions out of 966G is roughly 5k host
  instructions saved per native entry.
- Status: landed OFF, as bit 7 of `--gm-fold` (`--gm-fold=0xFF`).
  `--gml-diff` is the differential test.
- PNG frames on the null executor are blank, so pixel identity is not shown
  here.

## µop hot loops and JIT ceiling (2026-12-12, uop-jit-bench)

The GameMaker runner's hot code is interpreter-shaped: in the top 10 programs (39% of window µops), 65% of memory µops hit the stack,
and there are 32 call/ret exits per 1000 µops (the highest in the set). Stack-slot µops are 18.2% of all µops, and
ret/indirect targets are 82% stable. This makes it the best candidate for stack promotion and return-address-guarded inlining. Evidence: `scratch/runs/20261212T1600Z-uop-jit-bench/`; design write-up in docs/uop-tier-design.md §41.

**Hot gate (2026-12-13, [uop-tier-design.md §42](../uop-tier-design.md)).**
- `no-verdict` is only 11.6% of threaded work in 28800..29000. The
  largest owner is exe+0x4a36e9, `call [eax+0xfc]`, declined
  no-backedge.
- Loosening the gate from the snapshot costs +75% to +217% instructions
  (`--input=S:uop-gate:AGE[:K]`).

**exe+0x4a36e9 is not worth a program (2026-12-13, [uop-tier-design.md §46](../uop-tier-design.md)).**
- GM8's D3D8 state code calls device-vtable slots one after another
  through `mov eax,[0x58fbe4] / mov eax,[eax] / call [eax+N]`:
  - `+0xfc` SetTextureStageState
  - `+0xf4` SetTexture
  - `+0x130` SetVertexShader
  - `+0x120` DrawPrimitiveUP
- Every target is a COM thunk, which means a host call. Each head is about
  one instruction long and has no loop, so the µop tier has nothing to keep
  in a register.
- In the window it is about 0.69 M x86 instructions per 200 batches, about
  0.01% of host instructions. The call-indirect retry tries the head 4
  times and none of them compiles. A/B: 0.00%.
- Separate finding, resolved below ("Thread 2 µop churn"): on main, thread 2 (the sound thread) reads
  664-742 K installs and 15-30 kills at exit. Those counters are cumulative
  since boot and come back with the snapshot. Thread 1 reads 1218.
  - A census log of 28800..29000 is 490 MB of thread-2 compile records,
    against 1.3 MB in §42's run on an older main.
  - The base and retry arms are the same size, so this flag is not the
    cause.
  - The churn repeats around head 0x86be60, which is retried at a halved
    span, and 0x87256c, which is evicted.

**Thread 2 µop churn (2026-12-13, [uop-tier-design.md §50](../uop-tier-design.md)).**
- Thread 2 is supersound.dll's Ogg Vorbis decoder. Its µop working set is
  about 296 KB of programs; a worker arena has 120 KB of code area, so the
  CLOCK ring evicts what the next decode lap needs. From boot to 28700:
  578530 installs, 96.4% recompiles, all evicted.
- Fix: the eviction strike rule (`--uop-evict-strikes`, default on). A head
  whose program is evicted twice before it ran 4096 blocks stays threaded
  until a flush-all, once the arena has evicted 2048 programs.
- Boot to 28700, instructions:u: 6859.8 G to 3021.7 G (-55.95%, medians of 3 interleaved reps; null 0.00%); thread 2 installs 589390 to 2333. The PNG is unchanged.
- A 512 KB worker arena would hold the whole set (-61.6%); that is the
  follow-up.
- Snapshot windows never show this: a load refreezes the workers. Measure
  thread 2 from boot.

## x87 compact state, Mode A / Mode B (2026-12-13, uop-tier-design §49)

Gameplay window 28500..29400 (snapshot 28300, the `sp` spin route).
instructions:u, 3 reps, base 504.900G: Mode A **-3.99%**, Mode B -3.99%,
null +0.36% (median; the null arm's reps span 0.47%, the audio thread).
Same blocks and API calls in every arm; the headless end frame is the
black D3D window in all of them, so it proves nothing beyond that.

Mode B finding: the first `--x87-double` build also rounded FILD m64 to
f64, and the GameMaker 8 runner called through NULL at batch 40 (prev EIP
0x0042288c), dying with 2792 API calls where the exact build makes ~18K by
batch 600. Delphi's System.Move copies 8-byte chunks with FILD/FISTP
qword; two pointers read as an int64 exceed 2^53, and the rounded copy is
a wild pointer. Mode B now keeps FILD m64 exact (it sets the slot's
needs-80 bit like Mode A); after that the GM8 runner boots and plays the
window with the same blocks and API calls as Mode A. Any Delphi program (and the Delphi
fold's Move-FILD fallback) depends on this. Evidence:
`scratch/runs/20261213T2040Z-x87-compact/`.

2026-12-14 browser fps (M1 Chrome 158 headful, Threads, origin/main 9d8fe856b, 1-min load < 10; median/p10 over 2 s intervals of 30-60 s play, run scratch/runs/20261214T2040Z-fps-sweep): median 59.5 presents/s, p10 59.0 = 30 GM steps/s, so full speed; guest 10.6 ms/present, rpcWait 42 ms/s. Tutorial cave via the START door. Ready for desktop.

## Generic µop levers: census and ceilings (2026-12-15, spel-generic, uop-tier-design §57)

Window 28500..28900 (`sp` route, branch clock, main thread):

- **Where the guest time is.** 29.7% of guest instructions run threaded:
  - Delphi fold heads, head-unsupported: 44% of threaded (CopyRecord
    `0x40674c` alone is 8.4% of all guest instructions).
  - Poor return landings: 42%.
- **SEH is done.** Only `pop fs:[0]` is still refused, with 296 weight.
- **Program entries: 6.70M.** 38% are threaded enters, 43% RET chains and
  19% CALL chains. About 40% of the threaded enters are the RET out of a
  fold helper.
- **The GML evaluator `0x52786c`.**
  - The recursion is mutual with `0x5277c0` (binary node), not self-recursion.
  - Kinds: 7–8 37%, binary 29%, CopyRecord 22%, kind 6 10%.
  - The switch `0x527896` is top-2 97.4% but worth only about 0.2% of µops.
  - Prologue/epilogue push/pop is 1.4% of µops, and the pops run in another
    program.
- **Host profile.** `$uop_fast` 41.9%, the mixer thread about 25%,
  enter/chain glue about 6%, folds 5.3%.
- **A/B.** `--uop-poor-work` 8 or 2 versus 16: null (±0.04%).
- **castle_gm5.** The AST page rewrites cause 5 invalidations in 700
  batches, so they cost nothing.
- **Verdict.** No generic lever clears the null band. What remains is
  running the fold helpers inside programs, which is the fold-fallback lane.

## GM TEST census and exact controls (2026-12-15, worker6324)

**Boot-only census; gameplay and the TEST extension remain unqualified.**
The single coordinated RTL6320 route producer stopped on an unknown incoming
SIGTERM at confirmed batch 21000, before the requested 28500:28900 window.
Its native process closed with both pipes drained and four real Worker exit /
terminate joins. The scope is parked: no restart, deadline extension or stale
control contact by this worker. There is no earned gameplay snapshot, terrain /
movement proof, complete WARP END, full-state differential or current gameplay
threaded-work histogram. Historical fallback rates and `pairs=0` supply none
of those missing observations.

The retained main-thread fold census covers boot through 21000. It records
901 recognized event-head entries (outer 499, middle 402, inner unobserved),
1,784,360 committed units and 26,986,757 branches of modeled committed work.
All 535 discarded plans stopped on budget: 258 zero-progress fallbacks and
277 stops after committed prefixes. By entry head, outer has 63 fallbacks /
277 prefix stops, middle 195 / 0. No TEST reject/unmodeled, R2 nil/out-of-row,
badread, negative-index, triangle or deactivation tag was observed in this
boot sample. This does **not** establish those paths' gameplay frequencies or
classify precise TEST outcomes as collision hits, nils or NaNs.

| Committed unit reason | Units | Starting unit head |
|---|---:|---|
| R1 A empty or outside its count table | 697,535 | outer |
| R1 B empty or outside its count table | 6,585 | outer |
| R1 B empty or outside its count table | 1,080,240 | middle |

| Branches per committed unit | Units |
|---:|---:|
| 9 | 697,535 |
| 19 | 1,073,653 |
| 20 | 6,587 |
| 27 | 6,585 |

The diagnostic overlay touches only `$gmf_cev` locals and existing
`host_log_i32` calls, gated to guest main thread 1. It adds no guest reads,
stores, globals, functions or exports. Tags distinguish R1 rejects, R2 nil /
row guards, seven integer TEST rejects, unmodeled TEST, badread, chunk and
budget; each carries entry head, starting unit head and planned branch work.
Only committed records contribute to the branch-work histogram. Stop payloads
are discarded plans, not retired work. R1 empty/range is deliberately one
bucket; this instrumentation does not distinguish its subcauses. The seven
integer rejects do not read floating-point fields, so no NaN diagnosis is
inferred from them. Erasing diagnostics restores the production function's
exact AST; source drift, duplicate instrumentation, charge/atomic-commit
mutations and 1,458 collector bins have static controls. The prepared
threaded-footprint analyzer requires main thread 0, the full histogram tail
and a reported collision count; its missing gameplay input remains missing.

Dedicated run-local event controls passed **106 full calls, 10,534 budget
cuts and six fresh-instance SMC cases** on the exact current baseline. They
compare EIP, branch count, EAX..EDI, flags, live frame, complete working buffer
and FPU state with folding off/on on the same fixtures, including incoming
CF 0/1, all three heads, equal bbox edges, signed `+1` wraparound and a readable
dword across independently backed sparse pages. Explicit modeled fixtures
must actually commit natively; an overlapping fixture using the original
sprite getter must fall back with no committed unit. SMC writes target the
event body, TEST, R1, R2 and DynArray length, require invalidation and require
subsequent refusal. These are synthetic controls, not all-memory gameplay
proof. The original sprite getter bytes replace the old harness's xor/RET
stub. Original TEST costs measured directly: rejects 1..7 retire 2..8 branches
including RET; two A-nil getter paths retire 15 each. Whole event calls for a
first bbox reject retire 45/44/36/18 branches from function/outer/middle/inner;
the corresponding nil-getter overlap retires 58/57/49/31 and falls back at
3/3/2/1 heads. These measurements do not prove nil paths occur in gameplay.
An initial coverage assertion exposed this helper's status/head counter
transpose; corrected accounting passed in a fresh scope. The failed control
and pre-spawn unpublished-helper rejection remain retained.

Source pins are separate: entry local HEAD
`9a6966c5340d5c6db89e8a9d24e023072a9667b0`, initially fetched origin
`6f13283c54e84128410524d3d6f745894e29ebb3`. Initial strict pull refused foreign
`lib/host-imports.js`, preserved unchanged. An own canonical Git source
resolver/config/audit isolates tests from foreign WIP. Runtime/compiler Node
24.22.1 is `/opt/actions-runner/externals/node24/bin/node`, SHA-256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
The RTL producer's baseline module is
`1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30`
(all 162 compiler-input hashes checked against the canonical Git inventory);
combined diagnostic module is
`8fb85e92fa4fa0f7a2c46dbe3a74cc432b0d5c8d19ed8a7dc03ff61289bde256`.
Both named-function twins are retained in the producer run. The authorized
shared-heap restore patch SHA `551a7f38…521c6` was inspected and remains a
producer run-local host view only; this worker applied no shared workaround.

No optimization/signature/detector/shared-test code was changed. A generic
TEST extension is not earned from this sample. Its prerequisites are a
separately authorized healthy route after the unknown-signal cause is
resolved, actual gameplay TEST-path observations, same-state exact controls
and a permitted quiet instruction-counter environment. The known correct
perf 6.8.12 ELF reached `perf_event_open(instructions:u)` and received EACCES
(-13), exit 255, on 6304's default Boat box; hardware PMU support remains
unknown. Do not allocate that same environment just to repeat the refusal or
change host access policy. Require at least three interleaved baseline /
candidate / null repetitions under `node --predictable`, fixed guest work,
`--snapshot-retranslate --branch-clock`, all memory/globals/host parts and
complete END replay equality, then actual instruction improvement before
landing code. No CPU/FPS substitute or accepted/unmeasured candidate is
reported. There is no new optimization variant to capture; new matching V8
TurboFan / SpiderMonkey Ion captures and ARM64/M1 evidence remain absent.

Recovery route: use the recovered
`scratch/runs/20261130-bench-more-apps/routes/rtd.json` and generator
`scripts/rtd-routes.js`, with `--d3d9-gps=null --screen=1024x768
--batch-size=100000 --branch-clock`; release Left at 27200, hold Up
27560..27800 through an input poll, verify actual tutorial HUD/terrain and
movement by 28300, then alternate Right/Left holds of 40 with Z jump / X whip.
Earn a healthy snapshot near 28400 and measure 28500:28900; use main
`--handler-hist-thread=0`, full hot-block output and separately observed
precise TEST stages. Value probes disable the uop tier/chaining, so that is a
separate diagnostic arm, never production-policy performance proof. No new
boot is authorized by this recovery description while the failed scope is
parked. Keep the same initial state rather than stripping UUIDs or memory.

Evidence: `scratch/runs/spelunky-gmtest-20261215T6324/`, with
`boot-gm-census.json`, `boot-analysis.json`, source/module audit and pins,
`event-controls.cjs` / `event-controls.json`, original guest disassembly,
`event-coverage-4/` terminal/source/pipe receipts and closed-process checks.
The source-pinned diagnostic producer is
`scratch/runs/spelunky-rtl-20261215T6320/route-native-v2/`; its full raw census
is retained there and the extracted GM key is explicitly identified here.
Reproduce synthetic controls through own `source-preload.cjs` and
`module-pin.json` with `STACK_BENCH_WASM`, `GM6324_MODULE_PIN`, Node 24.22.1,
`--expose-gc --stub-host`; run-dependent tests stay in the ignored run, not
tracked tests reading scratch. No new benchmark box was created: box ID,
state, expiry and stop receipt are all null. All owned synthetic scopes are
closed with both EOFs, fsync and recorded PID absence. Only this dated report
is intended for commit; publication status and the contained SHA-length
manifest are retained in the run, with `result.json` written last.

## Supersound TID2 mixer census preparation (2026-12-15, worker6328)

**No current gameplay mixer census or cheaper path is qualified.** The one
coordinated RTL6320 producer received an unknown supervisor SIGTERM at batch
21000, before 28500:28900. Its terminal receipt records both EOFs, exit 0,
no leaks and `terminated: supervisor SIGTERM`; all four real Worker exit and
terminate joins are retained. The 650-second deadline was not reached and
the resource guard did not abort. This closes that runtime scope: no retry,
extension or stale endpoint contact by this worker. No optimization source,
generic tier changes, detector signatures or tracked tests were edited.
Guest disassembly and memory inspection here serve Windows 98 emulator
compatibility/performance engineering.

The actual file is
`test/binaries/candidates/spelunky-classic/extracted/supersound.dll`, 188416
bytes, SHA-256
`6b58ed998f71dd4b705c357f453607b93b00c157bcb27a826e0c2571655d2007`,
preferred image base `0x10000000`, with 941 non-padding relocation entries.
The fresh producer log records load base `0x862000`. Thus mixer RVA `0x111b0`
maps to guest runtime `0x8731b0` / DLL VA `0x100111b0`, and clamp RVA
`0x1d28a` maps to runtime `0x87f28a` / DLL VA `0x1001d28a`. These are guest
binary addresses, not emulator region bases. The pinned mixer loop span is
331 bytes through its backedge; the clamp observation span is 256 bytes,
not the complete containing function. Neither span contains a relocation.
Loaded-byte verification was prepared but never executed; the runtime
mapping is a load-log observation, not a loaded-code equivalence proof.
Historical 11.3% / 1019 dispatches per entry and 5.8% remain historical leads.

The producer's batch-1000 membership query proves internal selector/tid 1,
handle `0xe1000`, is **actual guest TID2**. Its final boot-only tier counters
at 21000 have installs / enters / blocks / evictions / strikes all zero.
Boot decline totals are head-unsupported 53, no-backedge 106,
unreached-block 2 and call-indirect 5; these are neither gameplay frequencies
nor attributed mixer/clamp stops. Zero tier work does not establish zero
threaded work, an active music mixer or a speedup. The complete run ended at
1,356,279 API calls / 21000 batches. No main-thread total is used as TID2
weight, and no claim is made about current mixer fallback shapes.

Prepared run-local `collector.cjs` selects exactly one instance by
`get_current_thread_id() == 2`, verifies live module relocation and both
loaded spans, then measures existing private i64 uop histograms and tier
counter deltas. It makes no guest writes, shared-handler reset or translator
policy changes. Its arm remains diagnostic: enabling counters can select a
hooked execution path and changes counter state. Sixteen mock/negative
controls pass under Node 24.22.1: alternate relocation, wrong/duplicate TID,
ambiguous module aliases, byte drift, wrong preferred base, highest valid
opcode, invalid bucket, unsafe i64 totals, unmatched charges, arm/stop errors
and a frozen zero-work window. These are collector controls, not production
Wasm RED/GREEN or x87 correctness tests. The canonical WAT histogram accepts
opcodes 0..162 (invalid bucket 163); canonical
`tools/uop-window-attribution.cjs` still used 161 and the shared local copy
151. Those generic files were only read. The collector derives 163 from the
pinned WAT rather than silently dropping the tail.

Source/compiler pins: producer canonical Git
`6f13283c54e84128410524d3d6f745894e29ebb3`, entry local HEAD
`9a6966c5340d5c6db89e8a9d24e023072a9667b0`, fetched origin
`8aa5513882abfaa002a6d1f21adcd2c544c05bca`, recorded separately. Initial
strict normal pull refused foreign `lib/host-imports.js`; it was preserved.
Producer baseline Wasm SHA-256 is
`1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30`,
combined RTL/GM diagnostic module
`8fb85e92fa4fa0f7a2c46dbe3a74cc432b0d5c8d19ed8a7dc03ff61289bde256`.
Both named-function twins remain in the producer run. Node/compiler is
`/opt/actions-runner/externals/node24/bin/node`, v24.22.1, SHA-256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
No mixer module overlay was compiled. The inspected snapshot prerequisite
`scratch/handoff/snapfix-eshared-heap.patch` SHA-256
`551a7f38168dcd23d32168a0d28bef79f640ede748e5f6fb0459d0b500f521c6`
is producer run-local host source only; this worker applied no shared patch
and attempted no snapshot load.

Recovery recipe, after the unknown-signal cause is resolved and a fresh
ordinary scope is authorized:

1. Re-pin current canonical Git, exact own in-memory source resolver/config
   and audits, Node/compiler, baseline and diagnostic named modules. Do not
   reuse a peer preload, stale module or old snapshot seed with changed
   overlays. Original route inputs are recovered in
   `scratch/runs/20261130-bench-more-apps/routes/rtd.json`; generator is
   `scripts/rtd-routes.js`. Producer `route-command.json` retains every input
   and argument, including Enter 21000..21020 / 22020..22040, Left
   25040..27200, Up 27560..27800, and alternating 40-batch Right/Left plus
   Z/X from 28300. Use `--d3d9-gps=null --screen=1024x768
   --batch-size=100000 --branch-clock`, bounded `--control --frozen`, fresh
   control IDs and process/watchdog joins. Confirm actual tutorial HUD,
   terrain and movement; black D3D output or historical route metadata is
   insufficient.
2. Keep the producer's main histogram explicitly
   `--handler-hist-thread=0`. From frozen control boundaries, submit each
   prepared expression as `{action:"eval",code:<file contents>}` through
   `tools/ctl.js cmd` (a JS child-process argument array avoids shell quoting).
   `install.eval.js` registers existing `ctx.threadManager` instances once.
   `arm.eval.js` requires batch 28500; `stop.eval.js` requires 28900. Retain
   both JSON responses. Positive TID2 enters/blocks/ops are required; aggregate
   TID2 opcode visits do not supply mixer per-head weights or retired host
   instructions. The expressions were not exercised in the guest.
3. Only after the main histogram has stopped **and been saved**, use
   `threaded-arm.eval.js` at 28900 and `threaded-stop.eval.js` at 29300 for
   a separate TID2-only shared handler/hot-block histogram. Preserve every
   nonzero block, collisions and relocation metadata, and run
   `tools/x87-threaded-census.js --cen=<tid2-threaded.json>
   --pe-dir=test/binaries/candidates/spelunky-classic/extracted
   --json=<report.json>` through the same canonical source view. Current
   head/fallback census still needs its separately bounded production-policy
   diagnostic; do not infer missing stop reasons from aggregate rows.
4. Earn a healthy state near 28400 for main-thread same-state controls, with
   `--snapshot-retranslate --branch-clock` in every policy arm. Snapshot load
   refreezes workers, so a mixer window needs a legitimate proven same-work
   route with actual TID2 execution, including serialized audio/buffer bytes;
   boot-only churn is separate. An actual live audio-pump refusal is
   nonhermetic and must be respected. This run earned neither a closed-pump
   snapshot nor a qualified mixer replay; no dead-worker comparison is valid.

The mixer bytes contain repeated float32 FSTP/reloads between x87 arithmetic;
the clamp uses FCOM/FNSTSW, AH tests and branch-dependent stack pops/stores.
A future narrow generic path must first earn current shape/stop counts and
then test every float32 rounding point, x87 PC/RC, NaN/infinity/subnormal /
signed zero, stack/status and clamp compare paths, aliasing/tails, byte-exact
buffers and complete guest state against the old path on identical data.
Budget/branch charges, GPR/flags, faults, SMC and fallback must remain exact.
No f64 replacement or already-landed §28 / §49 / §50 reimplementation is
proposed. Laptop SEH, CALL/RET links and indirect cache remain out of scope.

Landing also requires exact API calls/presents/MEM, all memory/globals/host
parts and complete WARP END, deterministic baseline/null controls and at
least three interleaved predictable baseline/candidate/null fixed-work
`instructions:u` repetitions on a permitted quiet counter host. The known
correct perf 6.8.12 executable reached perf_event_open and received EACCES
(-13), exit 255, on 6304's default Boat environment; PMU support is unknown.
The external prerequisite is an environment provisioned to support and permit
that counter. No same-environment retry, access-policy change, CPU/FPS
substitution or performance verdict is justified. No new optimization variant
exists; new V8 TurboFan / SpiderMonkey Ion disassembly and M1 evidence are
absent. No benchmark box was created: ID/state/expiry/stop receipt are null.

Evidence is `scratch/runs/spelunky-mixer-20261215T6328/`: `binary-pin.json`,
`mixer-disassembly.txt`, `boot-observation.json`, losslessly gzipped selected
producer receipts, collector/16 controls, five self-contained control
expressions and external SHA-length pins for the immutable producer modules
and audits. No duplicate game media, 512-MiB states or module copies were made.
The producer run is `scratch/runs/spelunky-rtl-20261215T6320/`.
Only this dated report is intended for publication; publication receipts,
contained SHA-length manifest and final `result.json` remain in the run.

## Delphi RTL fallback census stopped before gameplay (2026-12-15, worker6320)

**Report only; no optimization implemented or accepted.** The one ordinary
combined RTL/GM diagnostic route stopped at batch 21000, before the requested
28500:28900 gameplay window. An incoming SIGTERM reached the native supervisor
at 01:16:57 UTC, before its 650-second deadline; its external sender/cause is
unknown. The resource guard did not abort (minimum available RAM 4670201856
bytes, disk 6428078080 bytes). This scope was parked without a restart,
extension or endpoint contact after discovering the closure. One step sent
before that discovery returned ECONNREFUSED. Its exit 0 does **not** make the route qualified. Both output
streams reached EOF, logs were synced, all four real Workers individually
exited and resolved their terminate promises, and all 32 retained process
observations across five own native scopes were absent at final inspection.

The requested first strict pull failed on foreign `lib/host-imports.js` WIP.
Local HEAD was `9a6966c5340d5c6db89e8a9d24e023072a9667b0`; fetched origin was
`6f13283c54e84128410524d3d6f745894e29ebb3`. Builds and the guest used an own
in-memory Git source resolver pinned to the latter, including Git directory
enumeration, with per-file SHA audits. No foreign source was repaired.
The authorized snapshot shared-heap patch SHA
`551a7f38168dcd23d32168a0d28bef79f640ede748e5f6fb0459d0b500f521c6`
was inspected and applied only in that run-local host source view; it is not
a repository change. No snapshot was saved or restored in this attempt.

Node was 24.22.1, x86-64, executable SHA
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
Sequential locked WATX compiles and Wasm validation passed for these exact
artifacts (compiler-only checks, **not** a full `tools/build.sh` claim):

| Artifact | SHA-256 |
|---|---|
| baseline Wasm | `1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30` |
| baseline named Wasm | `eaefa4c08a7d670dbb360de3ac082a996d2540ad3e1703f9088264474d119ff1` |
| combined diagnostic Wasm | `8fb85e92fa4fa0f7a2c46dbe3a74cc432b0d5c8d19ed8a7dc03ff61289bde256` |
| diagnostic named Wasm | `82e6f1af7c7a7955ac075b62a099e8eb8a05d5e29b4140cf3fe540639c89c94c` |

The diagnostic overlay logs already-evaluated values through existing
`host_log_i32`, only for guest main TID1. It adds no guest reads, stores,
claims, charges or mutable globals. It labels cases 3/4, the record-array
prefix of `gmf_run`, and existing RTTI helper reads. Structural controls
erase the diagnostics and compare the entire production AST; they also
reject source drift, duplicate overlays and branch-charge mutations, and
check bounded collector overflow and marker-like payloads. These passed on
the pinned Node. The runtime produced nonempty reason counts. This is
diagnostic validation, not a production differential RED/GREEN.

**Observed boot 0:21000 only:** `_FinalizeRecord` entry attempts reconcile
exactly with its production native/fallback counters and lastref handoffs:

| Outcome/reason | Count |
|---|---:|
| entry attempts | 1202748 |
| completed natively | 380368 |
| shape fallback | 628665 |
| budget fallback | 198 |
| last-reference handoff | 193517 |
| observed ownership-release reject / CAS lost | 0 / 0 |

Static original-EXE RTTI for the observed typeinfo addresses predicts exactly
628665 shape rejects. Of those, 419224 are `RToken` (56-byte record, one
`RValue` field at +16) and 206145 are `RToken2` (40-byte record, one `RValue`
field at +8). `RValue` is a 24-byte record with one AnsiString at +16. Thus
the candidate leaf offsets are +32/+24, but merely flattening those offsets
would miss nested CALL/RET work, intermediate flags and budget-stop frames.
Another 2344 rejects are `RTokenList1/2` dynamic-array fields; the remaining
952 include multi-field, interface and other managed shapes. The original
image is authenticated, not a retained live memory dump. This boot lead
does not establish the rate or benefit in gameplay, and historical 32%/7%
figures are not used as current evidence.

`_FinalizeArray` had 899856 entry attempts, 694718 native completions and
10232 fallbacks. Reasons reconcile as 3477 record-shape exits, 1313
zero-progress record-loop exits, and direct-case 4691 unsupported-kind,
594 unsupported-count and 157 budget exits. Record arrays completed 694032
calls and resumed 243 after a prefix; their 1556 stops split into 1305
lastref and 251 budget stops. Direct lastref markers count 194673 attempts;
10 fail the subsequent budget guard, leaving 194663 partial handoffs.
These markers are not all completed frees.

Execution work is retained separately: id3 native precharges total 4244484
branches (159966 nil calls at 10, 220402 counted calls at 12); the record
loop completed 1389048 elements and 18081068 element branches (1377326 nil
at 13, 11722 counted at 15). These are the specified precharges, not total
route work. Production CAS-lost and SMC-drop counters were zero. Full
refcount/count histograms have bounded overflow (215 id3 refcount payloads,
774 array-count payloads); totals remain counted. Helper shape histograms
include CopyRecord and must not be assigned wholesale to FinalizeRecord.
Readfault and caller-execution reasons remain unmeasured. Static xrefs
(232 to FinalizeRecord, 78 to FinalizeArray) are not caller frequencies or
validated caller-prologue extensions. Shared ownership/alignment rejects
were not observed, so no support claim follows from their zero count.

The recovered route JSON is
`scratch/runs/20261130-bench-more-apps/routes/rtd.json` (SHA
`2696791122014dbeb8438e17943756a043b0635f145d1128d240b01dcb32b03c`);
the old generator is absent. The guest used its Spelunky inputs, null D3D9,
1024x768, batch-size 100000, branch clock, `node --predictable`, fixed entropy
seed 6320, and main histogram thread 0. At batch 1000 the actual UI was the
LoadForm; the batch-21000 null image is black and is **not** terrain proof.
No gameplay movement, 28500:28900 main histogram, exact API/present/memory
comparison, FULL snapshot/global/host-part verification or complete WARP END
replay was earned. No source-compatible READY gameplay state is published.
There is no optimization variant, no new V8 TurboFan/SpiderMonkey Ion native
capture, and no M1 capture or performance result.

The separate hardware-counter prerequisite remains precise: worker6304's
actual perf 6.8.12 ELF SHA
`d00b2474d3ccbf15b06128e56251c97c66f615b8a7b0f89795f64ab77ad2eecc`
reached `perf_event_open(instructions:u)` and got EACCES (-13), exit 255;
hardware PMU support is unknown. A provisioned quiet environment must permit
that counter and establish PMU support before interleaved >=3-repetition
baseline/candidate/null fixed-work comparisons. No same-environment retry,
access-policy change or CPU/FPS substitute was made. No box was created by
6320: box ID/state/expiry/stop receipt are all null.

Retained evidence and run-dependent JS helpers live only in
`scratch/runs/spelunky-rtl-20261215T6320/`: exact modules/names and compiler
facts, `census-overlay.cjs`, own source/config audits, `overlay-check.json`,
`analysis.json`, original signature/disassembly/xref observations, controlled
receipts, lifecycle receipts and lossless logs. Recheck with the pinned Node
using `check-overlay.cjs`, `analyze.cjs` and `postmortem.cjs` there. The first
compile missed a Git-only included file and the first launch hit a null
preload parent filename; both exited 1 before a guest ran and were corrected
in fresh scopes. An authorized future investigation must first explain the
incoming signal, then earn and verify one healthy gameplay snapshot before
measuring the nested-record lead and callers. Preserve exact lastref FreeMem
handoffs, aliasing, array prefixes, sparse/straddling faults, SMC invalidation,
all register/flag states and every budget cut; leave generic uop/SEH/link/cache
work to the laptop lane. Only this dated report is intended for commit;
diagnostic helpers remain ignored and no production code is WIP.

## Supersound live mixer census and exactness boundary (2026-12-15, worker6364)

This lane earned a real loaded-guest collector and a fresh tutorial music
window, but did not earn a cheaper implementation. No production code,
translator policy or installed game file changed. Guest disassembly and input
analysis here serve compatibility and performance engineering for this Windows
98 emulator. Evidence is in `scratch/runs/spelunky-mixer-20261215T6364/`.

The first normal strict-SSH pull, under `/tmp/wine-git-sync.lock`, selected
published `5685a1571bc28afdd52b336aedb069d22503efc5`, including snapshot fixes
`1cdc14ad9` and `7853a80dd`. An isolated Git-backed source reader supplied that
revision's tracked JS/JSON/WAT to compilation and execution, with no overlays;
per-process source audits are retained. The named module is retained beside
the executable module. Executable Wasm SHA-256 is
`ee4431e90436261d0421a7c8cb310fc54f93f7922c32f2d508769b809a9bf686`;
Node v24.18.1 SHA-256 is
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
No deleted global snapshot patch or noncanonical saved route was used.

The supplied prior directory name was absent; the existing prior preparation
is `scratch/runs/spelunky-mixer-20261215T6328/`, as recorded above. Its unchanged
factory SHA-256
`c4ea53cab480a6b3447eddfd01d4ad42732794f4ab7c91d381ace1ddef03c249`
passed its 16 mock controls again, then actually installed and completed a
loaded-guest 1000:1400 census. The DLL is 188416 bytes, SHA-256
`6b58ed998f71dd4b705c357f453607b93b00c157bcb27a826e0c2571655d2007`,
preferred base `0x10000000`, actual base `0x862000`. Before arming and after
stopping, guest reads verified all 331 mixer bytes at `0x8731b0` and all 256
observation-span bytes at `0x87f28a`. Neither span has relocations. The factory
uses the current 163 opcodes, indices 0..162, and rejects nonzero index163 or
an incomplete row sum. No prototype wrapping was used.

**Thread identity correction:** in this fresh boot, actual Win32 TID2 is
internal selector1, suspended with count1 at `0x405880`, API count0 and zero
tier work. The supersound music thread is actual Win32 TID3, internal
selector2. Its start address is `0x865d06`, exactly live DLL base + `0x3d06`.
The collector kept the original actual-TID2 zero result separate. After the
22400 progress observation established actual-TID3 work, pending diagnostic
expressions were changed to select TID3 and require that start address,
selector2, active state and suspend count0. Old/new expression bytes and
hashes are retained in `collector-adaptation.json`; the producer logs the
exact expression it executes. This was an explicit diagnostic-input change
after launch, not an unchanged initial source pin or a guest code/data write.

The successful `fresh-v3-native` scope is an ordinary boot, not a restored
snapshot: software D3D9, branch clock, entropy seed6364, batch size100000,
1024x768. Exact arguments and inputs are in `capture-v2/command.json`.
After the historical pre28500 inputs, this route adds Right28500:28590 and
eight three-batch Up pulses starting28510 at ten-batch intervals. The measured
29400:29800 window adds Right29400:29480, Z29410:29425, X29440:29445 and
Left29500:29580. Named screenshots show tutorial terrain and HUD (4 hearts,
0 bombs, 2 ropes, $0), then the player moves from the entry ledge into the
tutorial, with “PRESS Z TO JUMP.” visible. `end-null.png` is a historical
filename only: the exact command and both screenshots use software rendering.
The CLI is frozen between control commands, but the music thread demonstrably
runs during stepped work. This is tutorial gameplay evidence, not a full-game
compatibility or completion claim.

No main-thread shared histogram was armed in this scope. Only after reaching
29400 did the producer enable the music thread's shared handler histogram;
its private uop histogram and the separate private TID2 histogram coexist.
Both loaded spans were verified again at the actual music arm and stop.

| Observation, batches29400:29800 | Actual result |
| --- | ---: |
| Music actual Win32 TID / internal selector | 3 / 2 |
| Private uop dispatch visits, reconciled sum of rows0..162 | 826271651 |
| Private tier blocks / entries | 85912593 / 7907673 |
| Shared threaded handler dispatches | 633171290 |
| Shared threaded block entries / collisions | 32931045 / 0 |
| Mixer `0x8731b0` threaded block entries | 1580144 |
| Clamp observation start `0x87f28a` threaded block entries | 22 |
| Music API calls, start -> stop | 3676 -> 6439 |
| Actual Win32 TID2 private dispatch visits / tier entries | 0 / 0 |

The 65536-byte playing music ring, voice720902 at `0x1813734`, changes SHA-256
from `5d1d75cfe04138c837654cb1d5a57051747b64d77e7a4afc5c5eca690875e783`
to `d6ea69c19fafa18245d7847d7ee4db9e8027c6c3c81981be1c1896dd23f14bae`.
The headless audio backend calls its voice mode `snapshot`; that mode is not
evidence of a restored guest. Actual thread work, API progress and changed PCM
rule out a frozen-music explanation for this census. There is no baseline vs
candidate audio/state/API/presents differential here. Aggregate uop counts
have no per-head weights, so neither the historical ~11% uop share nor any
speedup follows from these numbers.

The mixer span decodes completely to 120 x86 instructions, 112 x87, ending
at the backward JNB. Multiplying its 1580144 threaded entries by static length
gives 189617280 instruction-entry units, including 176976128 x87 units; these
are neither retired host instructions nor exact uop dispatches, and a budget
or fault can shorten an entry. `head-analysis.json` retains the full decode.
The existing `x87-threaded-census.js` stops decoding at64 instructions, so its
retained report truncates this331-byte block and its percentages must not be
used as a complete mixer census. At both endpoints the mixer head has
`uop_head_live=0`, marker1; the clamp observation start has live0, marker0.
The clamp observation is not a complete function or even its loop head
(`0x87f243` is observed separately, 3631 entries).

Production original-byte fixtures exposed an exactness boundary before any
new fold was attempted. An isolated fixture executes the original331 mixer
bytes plus its four-byte epilogue through the production threaded and tier
paths. It initializes x87 and flags with ordinary guest instructions and
compares EIP, all GPRs, flags, block/yield accounting, controlled data and
stack bytes, x87 metadata/file/image and MMX bytes. Across zeros, subnormals,
adjacent finite values, infinities and NaNs, the special-value suite fails at
seed8, CW `0x0b7f`: data+8 is `0x7fc12345` threaded versus `0x7fc00000` tier.
Other compared endpoint fields match. Raw endpoints and the failed native
receipt are retained; this is an emulator differential, not Windows reference
behavior. The later parameterized fixture source is retained for reproduction;
the initial failure did not have a pre-execution script hash, so that raw
failure is not presented as a fully source-pinned benchmark.

A separately declared finite-input suite (excluding exponent255 inputs,
without masking output bits) passes 89 comparisons with88 real tier entries,
including representative budget cuts. The isolated first clamp compare cell,
`0x87f298..0x87f2d5`, passes891 comparisons with887 real tier entries: 12x12
operand pairs at six control words plus27 budget-cut comparisons. Its harness
RET is appended only at the isolated cell's natural join, not in the game.
The six control words are `037f,007f,027f,077f,0b7f,0f7f`; clamp inputs cover
equality, neighboring floats, signed zero, subnormal, infinities and unordered
NaNs. These fixtures do not prove complete-loop aliasing, sparse/straddling
faults, SMC, every exit or all budget positions.

Keeping float64 temporaries across the mixer's explicit float32 stores is
also unsafe without proof. A retained scalar counterexample uses raw float32
inputs `c001e601,35715bdb,b41080c5`; rounding the subtraction to float32 before
the following multiply gives `3492a574`, whereas retaining float64 gives
`3492a573`. This illustrates one-bit sensitivity, not a production replacement
proof. A future narrow helper must preserve each store/reload, x87 stack and
status, comparison/unordered flags, access ordering, aliases and exact
budget/fault/SMC exits, with justified complete semantic comparison.

Lifecycle evidence is `fresh-v3-native/terminal.json`,
`capture-v2/producer.ndjson`, `guest-terminal.json` and `workers.ndjson`.
Native ran02:43:29.300..02:50:11.819 UTC, exit0, no signal, both streams EOF,
logs synced and no leaks. The primary has a570-second deadline, guest550,
native600 plus20 cleanup; every control child shares the primary cancellation
signal and has a50-second timeout. All four actual Node Workers have observed
exit and awaited terminate-join receipts (intentional terminate exit1), then
the process exits0 with no live Workers. The pair of emulator locks was
released; no compiler/guest overlap or foreign kill was used. Two earlier
pair queues expired before spawning any guest. A separate earlier launcher
race read a log before opening it, exited1 and sent its own known SIGTERM to
its child; it was corrected with synchronous file opens in this new producer
scope and new endpoint. No unknown-signal scope or stale endpoint was reused.

The exactness boundary and absent complete candidate proof prevented landing
a helper. There is no instruction A/B, quiet-box benchmark, V8/SM candidate
native disassembly or performance claim. No Boat box was created: box ID,
state, expiry, watchdog and stop receipt are all null. Only this dated note
is published; run-dependent collectors and fixtures remain ignored. Recheck
the successful live arithmetic with `node <run>/analyze-live.cjs`; use the
retained source-view/config and pinned Node for `analyze-head.cjs` and the
fixture scripts. Recovery needs the pinned Git revision, original DLL/assets
and named module build command in `compile/pre-spawn.json`, not an archived
source tree or patched game binary.

## GM event-pass stage census (2026-12-15, worker6360)

This investigation concerns compatibility and performance of the original
Win98 guest inside the emulator. No production fold extension is qualified
by the synthetic controls below. Evidence lives in
`scratch/runs/spelunky-gm-test-20261215T6360/`.

The requested prior path `spelunky-gm-test-20261215T6324` does not exist;
the sealed predecessor is `spelunky-gmtest-20261215T6324`. Its result,
collector, report and controls were read before changing instrumentation.
That predecessor stopped during boot: 535 budget stops comprise 258
fallbacks plus 277 prefix stops, with no TEST tags. Those observations
remain boot-only; its UNKNOWN termination has not been retried or explained
by a control-client timeout.

The new source-pinned diagnostic uses published
`5685a1571bc28afdd52b336aedb069d22503efc5`, including the proper snapshot
fixes. It changes only `$gmf_cev` in
`src/10-helpers-delphi-fold.wat`, through an ignored build overlay. The
production AST is identical after erasing logging; all non-code Wasm
sections and every other function body are byte-identical. No additional
guest loads, stores, functions, globals or exports are introduced. The
executable production module SHA-256 is
`ee4431e90436261d0421a7c8cb310fc54f93f7922c32f2d508769b809a9bf686`;
the diagnostic module is
`2827a53e6c94a1f0ef2f8c6a3fded9a4858f325f01c646d9732cd260484e6abd`.
Neither lane1-owned functions nor installed game files were edited.

The frames distinguish planned O/M/I/TEST/MT/OT stages, atomic commits and
exclusive terminal outcomes. A TEST reach may belong to a discarded plan;
only commit frames charge retired work. Calls are **end + fallback +
prefix**; stops are **fallback + prefix**, never an additional count of
calls or plans. Actual `delphi_fold_stat` exports 49–51, 59–61 and 69–71
provide the three outcomes per entry; 52/53/54 are committed units, middle
trips and integer reject pairs. Counter 54 does not count every TEST call
or collision hit. Entry PCs are `0x539bd8`, `0x539c22`, `0x539c62`; normal
completion resumes at `0x539e14`.

`source-tags.json` identifies every current helper stop: initial badread,
65536-unit chunk cap, R2 A/B out-of-row, R2 A/B nil, TEST-unmodeled,
badread at the atomic boundary, and insufficient signed branch budget
(`budget < committedWork + plannedWork - 1`). TEST-unmodeled means all
seven integer guards passed; it does not establish collision, precise
sprite result, nil or NaN. `$gmf_cev` has no direct SMC stop guard. Export
4 and cache invalidation counters must be observed separately rather than
inventing an SMC reason for a normal stop.

The single-instance production fixture passes 106 full calls and 10414
event-pass budget cuts, comparing 10520 fold-off/on endpoint pairs. The
original sprite getter is installed, not the predecessor's early getter
stub. Endpoint hashes cover EIP, fixed branch work, registers, lazy flags,
FPU, live frame and the complete 8 KiB fixture working buffer; this is not
a complete gameplay-memory/API/present comparison. Six fresh SMC controls
invalidate event body/TEST/R1/R2/DynArray shapes and require subsequent
folding to stop. The fixture closes native 0/BOTH_EOF without leaks.

Its 26128 real-export-reconciled calls comprise 376 ends, 18300 fallbacks
and 7452 prefixes: 25752 distinct stops, of which 19478 are budget, 4646
TEST-unmodeled and 1628 R2-B-nil. It commits 79531 units and 1862556
branches. These frequencies are **synthetic**, not gameplay estimates.
The predecessor's 10534 cuts also included direct-TEST/sparse controls;
those extra 120 are not relabeled as event-pass cuts here. The framed
collector passes 171 accounting/negative controls, including malformed
streams, exact signed budgets and incorrect unit charges. Separate static
controls detect production branch-charge and atomic-commit mutations.
Both modules retain separate name-section builds for source attribution.

The retained fresh-boot collector has explicit primary/control
cancellation, an independent native deadline, actual Worker exit and
terminate-join observations, and exact asset/module/input pins. A
candidate-v2 tutorial seed offered by lane6332 is deliberately unused:
its module hash differs from canonical 5685 and its producer did not
observe Worker joins. Snapshot metadata and guest memory are not patched
to manufacture a compatible route. The real capture outcome is recorded
below only after its own scope closes.

**Authenticated tutorial census:** a new ordinary current-5685 software
boot reaches the tutorial with the original input route and corrected UP
pulses. Its 28500:29400 window is an **entry transition**, starting in the
title hub and ending at terrain/HUD with the jump prompt. Its 397 calls
are 115 ends + 150 fallbacks + 132 prefixes; 282 stops are 206 budget +
76 TEST-unmodeled. These counts are not presented as 900 batches wholly
inside gameplay. The primary/native both exit 0/BOTH_EOF, all four actual
Worker exits and termination joins are observed, and no process leaks.

The saved `gameplay-diagnostic/END.wasnap` SHA-256 is
`f67eadcfdbedc0843e893a59c34e6b7ea4c569ce87fecfd84a84ef146bb4a885`.
A new finite continuation uses that exact snapshot and diagnostic module
without changing metadata. Its initial readiness check exposed a
controller race: the server listens before snapshot restoration finishes.
That scope read batch 0, canceled its own guest with SIGTERM and closed
native 1/primary 3/BOTH_EOF without leaks. Its endpoint is retired. The
changed controller waits for the exact snapshot-loaded path/batch marker
before its first request; a new port/output/scope then completes normally.
This is a known launcher failure, not another UNKNOWN gameplay termination.

`tutorial-continuation-restored/` measures **29400:29800 entirely in the
tutorial**. Its start PNG is byte-identical to the producer's final PNG.
The end retains terrain/HUD and shows a slightly shifted player after
balanced right/left/jump inputs; this is a short gameplay window, not a
long traversal or level-completion claim. Actual present counter 4 grows
4466→4626 (160 presents), and API calls grow 6944651→7186453 (241802).
The fresh producer accidentally labeled GPS counter 3 as presents; those
raw files are retained unchanged and that field is explicitly excluded
from present claims. `counter-schema-correction.json` records the repair.

| Entry | End | Fallback | Prefix |
|---|---:|---:|---:|
| 19, outer `0x539bd8` | 15 | 28 | 77 |
| 20, middle `0x539c22` | 62 | 68 | 2 |
| 21, inner `0x539c62` | 3 | 13 | 11 |
| Total | 80 | 109 | 90 |

All nine actual outcome exports reconcile individually, as do units
453200, middle trips 306652 and integer rejects 786. Thus 279 calls have
199 distinct helper-call stops, **not** 279 + 109 + 90 stops. Of these, 144 are budget
(68 fallback / 76 prefix), and 55 are TEST-unmodeled (41 fallback / 14
prefix). Resume PCs for stopped calls are outer 56, middle 130, inner 13.
Initial/atomic badread, chunk, both row guards and both nil guards each
occur zero times in this window. SMC group drops are zero; 80 cache
invalidation requests and 396 retired invalidations are separately
observed and are not reclassified as SMC stops.

Planned stage counts are O 153947, M 306816, I/TEST 841, MT 306788 and
OT 153936. All 841 planner TEST reaches partition into 786 committed integer
rejects and 55 unmodeled stops. The integer rejects are 687 guard1,
77 guard2, 19 guard3, 3 guard4; guards5–7 are zero. Other committed units
are 145908 R1-A-empty/range and 306506 R1-B-empty/range. Exact
entry/head→next-head transition bins are retained in `analysis.json`;
no planner transition is counted as another retired unit. A prefix can
resume at an inner head and encounter the same guest TEST again; these
are helper attempts, not 841 distinct guest TEST function calls or 55
distinct precise collision outcomes. Original guest TEST call count is
not independently measured by this diagnostic. Committed fold
work is 7223351 branches; the main guest retires 152664336 blocks in this
window. These are work counts, not time or speedup measurements.

Budget stops discard whole units: 19-branch plans account for 115 stops,
9-branch plans 22, 28-branch plans 6 and a 20-branch plan 1. Signed
budgets span 0..88268, with shortfalls 1..20 relative to
`acc + w - 1`. Raw terminals retain exact budget/acc/work/head/PC tuples,
including fallback versus prefix. This is measured production behavior;
neither removing the budget guard nor charging discarded work is exact.

The continuation closes native/primary 0/BOTH_EOF with all four actual
Worker exits and termination joins, no live owned PIDs, and no deadline
extension. `closure.json`, `export-check.json`, `stage-summary.json`,
`census.json`, named Wasm builds, immutable-source audits, original input
pins and selected screenshots retain the evidence. Native resource
receipts keep the admission/run minima. Both scopes use maintained native
supervision, atomic emulator lock pairs and disk-backed evidence.

**No widening is earned.** The 55 real unmodeled TEST helper stops establish
frequency of encountering the precise sprite/x87 boundary, but do not identify its
precise outcomes or prove an exact replacement. Existing faithful
production fixtures establish fallback correctness and causal SMC/budget
negatives; they do not supply a complete gameplay-memory/API/present
equivalence proof for a new precise TEST implementation. That remains the
specific optimization boundary. No full guest-state comparison, quiet
fixed-work A/B, instructions:u result, V8/SM candidate disassembly or
speedup is claimed. No Boat box was created: box ID/state/expiry/stop
receipt are all null. Only this dated note is committed; collectors and
run-dependent checks remain ignored, with recovery commands in the run's
`README.md` and `result.json` written last.

### Fold helpers inside uop programs: DOESNOTLAND (2026-12-15, worker6332)

**No optimization landed.** This is the owner-authorized fold-specific
program/return-chain experiment, replacing RTL fallback widening. The
candidate executes validated Delphi helpers inside uop programs and avoids
rechecking a DFOLD decline, but its source-isolated warmed CopyRecord
workload regresses **3.42691% instructions:u**. Full cross-tier internal
memory equality and an exact tutorial end-marker capture are also
unqualified. The recoverable candidate remains ignored WIP, not a production
commit. Earlier 6320/6324/6328 reports retain their original scope.

Evidence is `scratch/runs/spelunky-fold-in-uop-20261215T6332/`, with
`candidate-recovery.patch`, the exact-blob recovery recipe in
`candidate-recovery.json`, `source-isolated-quiet-summary.json`, native
captures, finite native receipts and a final SHA/length manifest. This is
Windows 98 emulator compatibility/performance work; original guest bytes,
input and memory were inspected solely to implement the emulated APIs and
execution semantics.

**Source pins and implementation.** The initial strict normal pull failed
on somebody else's `lib/host-imports.js`; no foreign repair, stash, reset or
rebase was attempted. Actual local HEAD then was
`a08af4f680ff5e17db9acab4f49e66a5c0c89336`, separately from fetched origin
`ab7db3e77b13a5601810c3de20e557300c7656a7`. All candidate WAT and original
controls use the latter exact Git source through the maintained audited
in-memory resolver, plus only this worker's candidate overlays. Shared
production files were never edited. These are not builds of subsequently
advanced shared main. Snapshot qualification uses six explicitly pinned
published JS fixes from `7853a80dd06c92abf8d8e837dd965d8ee4f0cafd`, enumerated
in `proper-route-config.json`, with the same ab7 WAT. The earlier run-local
ESHAREDHEAP_TARGET workaround remains confined to its failed/old captures;
it was not reapplied over the proper fixes.

The candidate changes only `07d-uop-engine`, `07e-uop-compiler` and
`10-helpers-delphi-fold`. It removes the fold-head compiler exclusion,
admits a validated single-record fold program, and adds the decoder enter
seam that folded blocks otherwise skip. DFOLD's execution result distinguishes
native completion, an untouched admission-decline head, and an exact partial
continuation. A decline executes the original first-instruction fallback
prefix once through a shared macro, without calling the validator again.
Last-reference/free continuations and CopyRecord's tail Move use the same
partial contract and branch charge as the threaded helper. Native completion
pops the actual return PC/ESP and uses the existing emitted return path and
program-incarnation/epoch guards. No generic SEH, CALL/RET, PIC, indirect
cache or generic program-link knob was changed. Production admission still
validates helper signatures; the fixture's guest addresses are not new
hardcoded compiler shortcuts. Original comments describing native-only
service semantics still need correction before any future landing proposal.

Raw candidate module SHA-256 is
`47b262bfecacf4e51f7104fdc34e5c550581a01ab296f2f33f14f6c2ce87239a`.
The original-source globals-export module used by the final synthetic
control/null is
`eeed53adeca9e242ca6f2d13eed4d4abe140c6092380565fa2357594c233b444`;
candidate globals-export is
`d8077dca7c7e5cb0e881170a031cfccc4bf416c65f84850bbe31f57620fc8ee4`.
The shared-memory snapshot capture module is
`92b1b605a1e4dfaa69b8602cef369348531cbeeebe95da19500dd2f779461296`.

**Production differential evidence.** The original compiler fails the fold
head admission probe. The corrected candidate executes CopyRecord at
`0x40674c` inside a program and chains each of two actual return sites:
one native DFOLD, one return chain, exactly one threaded program entry,
with no threaded return bounce. The production fixture passes 375 selected
cases and 8786 budget cuts, including alias/refcounts, last-reference/free,
nested record/array handling, Init/Finalize shapes, malformed type information,
FILD/Move64, all GPR/EFLAGS/ESP, branch work and nonzero dead stack bytes.
A separate edge suite passes 2456 cuts across FP control words
`027f/077f/0b7f/0f7f`, small/exhausted budgets, malformed typeinfo and
fresh guest-store SMC of CopyRecord/Move. Twenty-eight return-edge cuts cover
live code, invalidated return code, flush/recompile and a yield before the
export. That last check is **not** asynchronous Worker-interrupt timing proof.

A diagnostic overlap case is RED on original source: one service validator
call followed by one threaded validator call. It is GREEN on the candidate:
one service call and zero threaded calls. Valid Wasm mutants that pop the
wrong ESP or repeat validation are rejected by the corresponding tests.
Existing production `test-delphi-fold` passes its 445 available drivers and
15639 branch-budget cuts; absent optional binary cases were not relabeled
as passes. Fold priority, fast-entry state, compiler (both clocks), and
same-block SMC smoke tests pass. Compiles were serialized under the build
lock with Node 24.22.1; **this worker did not run or claim the full
`tools/build.sh` gate**, and no code commit was made.

Selected architectural state is exact in those fixtures. An additional
unmasked audit hashes all 536870912 linear bytes and finds 280 differing
bytes across 36 pages, entirely attributed to named tier/cache regions.
The complete changed-page hashes are retained. This is **not** a complete
semantic bijection and does not establish full raw C/V memory equality.
No masks or progress forcing were used.

**Qualified quiet synthetic measurement.** Both control and variant have
DFOLD enabled, so this comparison isolates the source change rather than
the entire pre-existing feature flag. Each executes the same guest CopyRecord
loop, one million warmup trips before the window and one million measured
trips. The caller is threaded; the continuation is a real uop program.
Marks 10/11/12 include a real SNAP, full memory, every mutable global in
every native instance, and FULLEND. Every trial passes those exact checks.
The candidate records one million in-program folds in the measured window;
the original records zero. Their guest code hash, registers, flags, stack,
working memory and branch work agree. This workload does not establish the
performance of a complete uop CALL-program → fold-head → return-program chain.

On an otherwise quiet four-core AMD EPYC Boat box, Node 24.22.1/V8
13.6.233.17-node.58 with `--predictable`, three rotations
C/V/N, V/N/C, N/C/V give these actual user PMU instruction counts:

| Arm | Three trials | Median |
| --- | --- | --- |
| Original DFOLD-on control | 3522055109, 3521927414, 3522073806 | 3522055109 |
| Candidate DFOLD-on | 3642753457, 3642752791, 3642737054 | 3642752791 |
| Repeated original null | 3522052484, 3522049630, 3522057687 | 3522052484 |

Variant/control is **+3.42691%**, null/control **−0.0000745%**; the complete
control/null range is 0.004157%. The real ELF perf 6.8.12 uses
`instructions:u`, FIFO enable/disable and exact five-byte `ack\n\0` frames;
all trials have 100% counter coverage. The separate warmed-Wasm outside-noise
probe changes 356305658 to 356422313 instructions, while inside noise raises
it to 706340521, passing exclusion/positive controls. PMU access worked;
there is no EACCES excuse or CPU-time substitute.

Matching x64 native captures exist for the exact measured modules in V8
TurboFan and SpiderMonkey Ion (V8 15.7.57 / SM 158), plus Node 24's actual
V8 13.6 TurboFan via validated jitdump. The raw candidate increases
`uop_dfold` native size 2432→3072 bytes in V8 and 430→469 in Ion;
`dfold_run` 18176→19392 and 2955→3918, respectively. The new fallback
prefix helper is 7360/921 bytes. Existing return-chain code is unchanged.
These are native-code observations, not ARM results or Ion PMU timings.

**Real route and exactness limits.** One new ordinary production boot used
the recovered rtd route, branch clock from boot, `--d3d9-gps=null`,
1024×768 and batch size 100000. Later arms restore its exact-module saved
28500 seed. Ordinary frozen `tools/ctl.js` input uses balanced right/UP
pulses to enter the tutorial, then walking, turning and Z jumps, choosing
**28500:29400 identically for all three arms**. The first hub-only 400-batch
attempts are retained and explicitly disqualified as tutorial evidence.
The corrected 900-batch window includes the hub-to-tutorial transition;
it is not 900 batches of pure tutorial gameplay. Selected supplemental
journal rendering shows actual tutorial terrain/HUD and “PRESS Z TO JUMP”.
Its journal has resource-loss markers [1,3,4], so those images are not an
exact graphics proof.

Control, variant and null producers all close native 0/BOTH_EOF without
leaks. Their producers did not separately observe every Worker terminate
join; process closure is not promoted to that missing observation. Across
all active instances, real API totals and presents agree (main 6944651
calls / 4466 presents; music instance 3556 calls). Variant main records
3177240 full native DFOLDs, 1125688 more return chains and 1518976 fewer
threaded entries. These are whole-flag off/on/off effects in a common
candidate module, **not source-isolated gain from this patch**. Counter
141544 combines partial continuations with admission declines.

The strict full-memory replay at mark 29400 fails even in control. A
separate diagnostic, which is expressly forbidden as a qualifying runner,
finds exactly one post-marker MEM write: byte 69014640, `$SERVICE_CLOCK+16`,
changes 1→0 in every arm. After that write, the full footer hash matches
the native end-boundary hash, and all native-instance mutable globals
match. Original recorder `mark()` scans before the marker only in all/all
sync mode; heavy mode drains that pending host byte in `finish()` after the
marker. The raw marker FAIL remains FAIL; there is **no qualified tutorial
PMU result**, no masked hash, and no claim that the diagnostic repaired
the production recorder.

The maintained 900-batch snapshot verifier passes independently for
candidate DFOLD off and on with the proper published JS fixes and
retranslation only when adapting the original seed. It compares all memory,
all globals and all host parts using its checked complete shared-heap
identity bijection. Raw origin/shared-heap UUID byte roundtrip remains
**FAIL**, separate from that supplemental identity-aware PASS. In unmasked
C/V/N END snapshot comparisons, control/null MEMM and GLOB agree; C/V tier
memory/globals differ, and META/shared-heap identity bytes differ.
All 20 other HOST chunks, including audio, input and renderer state, compare
byte-for-byte across the three END snapshots. FP/global comparisons remain
separate. Full ordered tutorial API-crossing equality is not qualified by
the failed strict runner; there is no complete cross-tier gameplay state
equivalence claim.

An earlier snapshot-verifier scope received UNKNOWN incoming SIGTERM at
02:19:01.533Z; sender remains unknown. Its failed prefix, downstream known
cancellation and EOF cleanup are retained, and its endpoints were never
reused. The original boot-recording scope also closed on a known controller
65-second deadline at batch 28508. Other preguest harness failures,
invalid no-SNAP warmup captures, the first noisy FIFO qualification and the
cold/hub-only matrix remain labeled failures or superseded scopes. No
unchanged failed endpoint was contacted. The old hub matrix's apparent
−0.284% whole-flag count is not tutorial or patch-gain evidence.

**Bench lifecycle.** Unique evidence was copied back and SHA/length checked
before stopping each assigned box. All four are verified archived, not
running; independent finite watchdogs and native custody receipts are
retained. No other box was modified.

| Box | Original expiry (UTC) | Verified archived (UTC) | Stop receipt |
| --- | --- | --- | --- |
| bx_vbhwt8ea | 2026-12-15 03:13:35.718 | 02:15:10.037 | stop_4359bee15eafd48b |
| bx_ugaymmkf | 2026-12-15 03:16:47.471 | 02:17:18.299 | stop_39a202def0a9dc92 |
| bx_ey9tdsxe | 2026-12-15 03:19:45.729 | 02:22:09.466 | stop_117e7fd4a88371bd |
| bx_m4ycgx3d | 2026-12-15 04:00:29.297 | 03:01:15.395 | stop_55a0383500a9880e |

This assignment stops with a recoverable, tested implementation experiment
and a measured regression. Landing would require a faster candidate, full
cross-tier state qualification, a corrected exact capture boundary and a
fresh current-source build/test gate. Generic fallback widening and prior
null generic levers were not substituted for the requested work.

## Supersound x87 register NaN exactness (2026-12-15, worker6368)

**Production correctness fix.** The original Supersound mixer seed 8,
CW `0x0b7f`, can store `0x7fc12345` at data+8 under threaded execution
but `0x7fc00000` under uops. The first divergence is instruction 77
(zero based), `DE CA / FMULP ST(2), ST`, mixer+0xd6
(runtime `0x873286`). Every preceding instruction prefix agrees. Immediately
before it, physical slot 3/ST0 holds canonical NaN
`0x7ff8000000000000`; physical slot 5/ST2 holds payload NaN
`0x7ff82468a0000000`. Threaded arithmetic preserves the latter in slot 5;
the old native uop arm selects the former. Both pop to TOP 4. Later exchanges,
addition and the store propagate this difference; they are not its origin.

The exact choice depends on host Wasm compilation. Node 24.18.1 with only
old-module `uop_fast` (function 1653) tiered up reproduces the reported
payload direction; Liftoff-only can conceal it, and all-optimizing execution
exposes other NaN sign/payload differences. Matching source operand order
at separate arithmetic sites is insufficient. The register service now calls
the same `th_fpu_reg` handler as threaded execution, preserving the caller's
steps and resume pointer. Native register arithmetic routes NaN results there
before any slot/tag/image write or pop. Finite native arithmetic remains in
its existing arm. This establishes equivalence to the current threaded
emulator, with no Windows architectural reference claim.

**Focused proof.** Self-contained generated-instruction regression
`test/test-uop-x87-nan-payload.js` runs the production module and checks
116,801 threaded/uop pairs: D8/DC/DE arithmetic, rm 0/1/2/7 including the
original DE CA, all 12 legal PC/RC combinations, TOP 0/3/7, special and finite
values, signed zero, empty tags, and every branch-budget cut of the generated
instruction/store sequence. It compares all GPR/EIP/flags, x87 state and
images, MMX metadata, memory, yield and budgets without masking payloads.
Additional controls cover a guest opcode write invalidating compiled code,
unaligned/aliased output, a sparse page seam, and a real faulting store after
a NaN operation (one measured tier entry before the fault). Optimizing and
Liftoff-only executions pass; the identical test against the old module
fails with a raw NaN-payload/MMX-image mismatch. The ordinary test command
also exercises the optimizing Wasm tier.

The original-byte mixer passes 648 special-value and 504 finite comparisons
across six asserted control words and all relevant branch-budget cuts.
Special values also pass 648 comparisons each with Liftoff-only and mixed
host tiers, plus 119 original-instruction prefixes in the mixed configuration.
The original clamp control passes 891 pairs. Existing `x87n-reg`,
`x87n-faults`, `x87n-cw` and `x87n-moves` compiler cases pass in both
clock modes. Required locked Node 24 build and load-PE caller checks pass.

**Evidence and limits.** Ignored run
`scratch/runs/spelunky-x87-exact-20261215T6368/` authenticates all 240 files
of worker6364's sealed evidence and pins source, fixture, original DLL and
modules before execution. Original DLL SHA-256 is
`6b58ed998f71dd4b705c357f453607b93b00c157bcb27a826e0c2571655d2007`.
Old module SHA-256 is
`ee4431e90436261d0421a7c8cb310fc54f93f7922c32f2d508769b809a9bf686`;
fixed module is
`6bdcb0e0887af66e8a2163ae142099dbcd745fc365b7ca8d681933d2aa01813f`.
The valid first-divergence trace asserts the actual CW. Earlier diagnostic
scripts that relocated FLDCW without relocating its entry ran CW037f and are
excluded from multi-CW evidence. Build-reader setup failures also remain
labeled failures, followed by a fresh successful scope. All final scopes have
native exits, both EOFs and no leaks; these fixtures create no Workers.
No fresh gameplay qualification, cheaper mixer implementation, performance
measurement or speedup is claimed. No Boat box was created.

## 2026-12-15 GM precise TEST6380 — original pixel boundary; prefix remains experimental

Run: `scratch/runs/spelunky-precise-test-20261215T6380/`. Guest instruction,
input and memory analysis here implements compatibility/performance of the
original game inside this Windows 98 emulator. No optimization was landed.

Three successful original-input probes restore the exact source5685 diagnostic
module `2827a53e6c94a1f0ef2f8c6a3fded9a4858f325f01c646d9732cd260484e6abd`
and its matching `f67eadcf…885` snapshot; no metadata relabeling or snapfix.
Each covers tutorial **29400:29800**, with API delta241802, actual presents160
and retired work152664336. Each has primary/native0, both EOFs, and four actual
Worker exits and terminate-promise joins. The corrected controller waits for
the exact loaded snapshot path and batch before its first control request.
Start/end PNGs were inspected: the tutorial terrain/HUD4/0/2/$0 remains, with
small player displacement after balanced right/left/jump inputs. This is not a
long traversal. Value probes disable uop/chaining: these are path/work counts,
never host timing or instruction measurements.

The 55 prior helper-stop attempts revisit **14 original precise TEST calls**.
Both sprite overrides are -1; A's sprite IDs are `0x11` (3), `0x56` (4),
`0x333` (7), with frame counts1/1/6; B is `0x450`, count1. All getters return
valid nonempty sprites, and all14 actual TEST/caller results are AL1. Thus
integer-guard success cannot become a native false reject. Seven original
code spans were authenticated against the PE before/after execution; snapshot
bytes additionally authenticate the complete mask body and its original
`0x4033f4..0x4034c5` and `0x4238e8..0x42391f` math helpers.

Corrected **function-entry** probes show ten horizontally mirrored A masks
(xscale-1, all other scales+1), four identity cases, and zero angles throughout.
The original path reaches the transformed mask branch `0x48a69f` ten times,
the identity pixel-hit branch `0x48a67f` four times. Inside these TEST calls it
invokes the original floor wrapper616 times, including588 in the mask body.
From TEST's sprite-path entry `0x4ad228` to caller `0x539c94` it retires6459
work units;6235 follow the first x87 instruction `0x4ad280`;5801 run from mask
entry `0x48a4f0` to the caller. Isolating the actual mask body reproduces5773
units, exactly two fewer per call than mask-entry-to-caller. These counts do
not establish a CPU saving or a bound on host cost.

The retained **original-body causal control** uses all14 captured minimal
mask inputs and genuine original mask/math code. Original pixels return AL1
in all14; clearing A's pixels or B's pixels alone returns AL0 in all28
controls with geometry unchanged. In a separate state control initialized at
each captured CW with an empty FPU, all14 original-input calls modify stack
scratch and nine modify retained raw x87 image bytes. This is a pixel/state
causal test, not full production-state equivalence. An integer-only collision
answer or an AL-only shortcut omits observable original work and state.

Actual implementation work is retained as `prefix-candidate.cjs`, a WAT
source overlay changing **only `$gmf_cev`**. Both candidate module audits prove
all other bodies, non-code sections, functions/globals and layout unchanged.
The candidate handles only initial inner-entry21, no prior committed unit,
negative sprite overrides and valid nonempty authenticated original getters.
It commits the original seven stack words, registers and lazy flags, charges
35 original branches, and resumes **before** the first x87 load. It never
fabricates a precise result, executes an event early, or retires speculation.

The genuine production-fold fixture uses original getter26/TEST363 bytes,
not the old getter stub. Corrected isolated event-mask32 tests pass105 pairs
(all budgets1..35 for the three observed sprite IDs), with three real native
prefixes.315 additional pairs cover NaN coordinates, empty/full FPU stacks,
stack/table and stack/sprite aliases, sparse-page straddles, unmapped data,
and post-decode guest SMC of getter/TEST. Another35 fault-stop pairs include
nine actual unmapped-access traps and zero native prefixes. Raw stack bytes,
working data, registers/flags and FPU metadata are compared at every cut.
The original module meaningfully fails the required-native-prefix control.

The unguarded candidate meaningfully fails an alias control: original CALL
writes return address `0x4ad237` into a table slot at S-28 **before** the
getter reads it, so original EDI becomes `0x4ad237` while the candidate keeps
`0xa03800`. The guarded candidate refuses this case after physical backing
checks. Those19 extra translation checks remain unmeasured. Even before
that cost, this prefix covers at most490 guest work units in the observed
window and leaves the actual precise body intact. It is not a full precise
TEST extension and has no qualified profitability evidence. No claim is made
that a future exact mirrored-mask fold is impossible.

Failures remain explicit: first probe initialization failed before gameplay;
the first body observer exhausted its bound by recording unrelated global
floor calls. Both scopes closed and their endpoints were retired; fresh
scopes corrected each cause. A conservative RAM admission refused another
control before launching a child. Broad Delphi tests with `--stub-host`
report the same240 LStrCmp memory-route failures on unchanged original and
candidate modules; this is not a passing regression suite. The initial
mask127 budget10 raw-stack failure precedes the new prefix and belongs to
the existing R2 fold; the isolated event-only controls do not hide that limit.

Only this dated note is published. Candidate code remains ignored WIP with
recovery/configuration hashes in the run. There is no candidate gameplay
whole-guest-byte/API/presents equivalence, quiet instructions:u A/B/null,
V8/SpiderMonkey native capture, full-build qualification, or performance win.
The full-build/native-capture phase was deferred once the prefix was judged
unqualified; no code commit is made. The pinned Node24 caller check passes.
No Boat box was created (id/state/expiry/watchdog/stop receipt all null).
The predecessor6360 rejected final-seal/temporary-cleanup compound remains
untouched and unreconstructed; this run records only its own evidence.

## Supersound linear-work eviction experiment (2026-12-15, worker6388)

**Implemented and rejected: the tier policy changes a budget-state value.**
No production optimization is published. Evidence is
`scratch/runs/spelunky-mixer-fast-20261215T6388/`; source is pinned to
`1317d71a54fefeb3f4238068ee4539c7151c46ec`, including the register-service
NaN correction. Original guest byte analysis and memory observation here
serve emulator compatibility/performance only.

The predecessor6368 manifest (669 files) and predecessor6364 manifest
(240 files), their result hashes, and all listed sizes/SHA-256s authenticate.
This preserves6364's original raw-script limitation; retrospective sealing
does not prove a script was pinned before its historical execution. This
run pins its own scripts, modules, fixture inventory and inputs before each
accepted child. Supersound is188416 bytes, SHA-256
`6b58ed998f71dd4b705c357f453607b93b00c157bcb27a826e0c2571655d2007`.
Fresh live observations verify its actual base `0x862000`, original base
`0x10000000`, and all331/256 bytes at mixer `0x8731b0`/clamp `0x87f28a`.

### Actual refusal and concrete implementation

The full-DLL original mixer compiles:120 x86 instructions,548 uops,2605
words, no lowering decline. A new source-pinned SOFTWARE tutorial boot
through batch29400 records, on internal2/Win32TID3,146 successful mixer
compilations and146 arena evictions,10267 entries/81947 blocks, no poor-loop
retirement and no compiler decline. Its dominant exit is the normal
`0x8732fb` exit (10265 entries); the final head marker is dead1. The last
four retired lifetimes have365/267/288/787 blocks, below the4096 block
strike floor. Thus repeated arena eviction/strikes, rather than a missing
x87 lowering or a measured per-head uop fraction, motivates this candidate.
These are this boot's counts, not a replacement for6364's400-batch counts.

The ignored candidate changes only `$uc_lower`, `$uc_exit_work` and
`$uop_strike` in07e/07d. For a nontrace loop with one basic block, it assigns
existing depth metadata the instruction index and reuses the trace exit
work calculation. A consecutive one-block body has no internal branch;
reaching instruction k retires at least k instructions. Natural completion
of this original body earns120 conservative instruction credits. Strike
accepts existing credited work at the existing4096 threshold as an
alternative to blocks. Multiblock loops retain their old zero work. Guest
lowering and every explicit float32 store/reload remain unchanged; no
float64 value is retained across those round trips, and NaNs are not
canonicalized. All noncode Wasm sections and all local declarations match;
only those three function bodies differ. Candidate SHA-256 is
`b82b0c8f0338aa161d93110ecb91deac162d82bf8e6867e8082768261241d080`.

The self-contained generated eviction control executes a50-instruction
loop for five trips. Original work0/blocks5 becomes dead1; candidate
work50/blocks5 becomes marker0 at a genuine arena eviction (2868 evictions
each). Original-byte mixer special648, finite504 and clamp891 comparisons
pass the original fixture's architectural/data/stack/FPU/budget checks.
An extended same-tier crossbuild comparison of648 special and504 finite
pairs also matches all128 FPU bytes,32 bytes of80-bit image metadata,
MMX64, GPR/flags/data/raw stack, steps, block budget and yield state.
These passing controls do not establish that changing tier selection is
exact.

### Decisive budget counterexample

`mixer-policy-budget-v3.cjs` uses original mixer bytes plus generated cold
loops. It executes40 actual mixer entries:40 blocks, candidate work4800
versus original work0. With explicit strike settings N=1/regime=0 and the
ordinary4096 floor, real eviction takes5717 candidate/5719 original cold
compilations. Candidate marker0 permits automatic recompilation through
ordinary guest jumps; original marker1 prevents it. There is no manual
compile/install after eviction. Over512 further entries, candidate records
299 automatic tier entries/live1; original records zero/live0/dead1.

The final identical seed1/CW037f/budget4 invocation ends with **steps253
candidate versus254 original**. GPR/EIP/flags, raw stack, data, all128 FPU
bytes,80-bit image metadata, MMX, last-run blocks, remaining block budget
and yield state match. `policy-budget-v3-comparison.json` retains the raw
inequality; fresh repeats reproduce both complete reports exactly. Separately,
forced threaded versus forced tier execution on
unchanged1317 already gives steps255 versus256 for54 of648 special
fixture cases (first seed1/CW037f/budget4), even after initializing steps0.
The new policy exposes this existing tier accounting difference; it does
not satisfy the required preservation of every budget state. Same-tier
crossbuild equality cannot excuse that failure. Earlier policy harnesses
that flushed the tier during initialization, or never entered through a
guest branch, are retained as insufficient controls and superseded by v3.

### Live health, failures and qualification limits

A strict-module snapshot is newly saved at tutorial29400. A fresh ordinary
400-batch restore verifies loaded path/batch readiness, Win32TID3 work
+108104242 blocks and changing65536-byte music PCM. Win32TID2 remains
suspended with zero work. Primary/native exit0, both EOFs, all observed
Worker exits and termination joins are recorded. Start/end PNGs show
movement/jumping in the tutorial; this is not a pure-gameplay perf entry.

Two heavy WARP attempts remain UNKNOWN:400 batches timeout on the first
25-batch request; the shorter8-batch attempt completes three single steps
then times out on the fourth. Both scopes are canceled and close with
native SIGKILL/both EOFs/no leaks; forced closure earns no Worker-join or
complete-END claim. Their endpoints are retired, their partial logs are
excluded, and trailing memory/footer state is never inferred from a MARK.
A fresh2-batch attempt expires its75-second pair admission without a child;
that is resource waiting, not a game regression. Prepared replay modules
and an unused replay observer are not accepted replay evidence.

Because exactness fails, there is no candidate whole-game memory/API/
presents/work equivalence, complete-END qualification, canonical gameplay
perf-suite entry, quiet A/B/null timing, instructions:u result, native
V8/SpiderMonkey comparison or speedup claim. Only a source-pinned candidate
compile was run; a full build is not claimed and no production code/test
is committed. The pinned Node24 caller check is recorded separately in
the run (PASS;16 string/template/comment call sites excluded). No Boat box is created (id/state/expiry/watchdog/stop receipt all
null). Foreign WIP and the frozen6360 rejected compound remain untouched.


## 2026-12-15 — Mixer contract6400: chain residue is not retired work; retention remains unlanded

Evidence: `scratch/runs/spelunky-mixer-contract-20261215T6400/` (ignored;
`result.json` written last). This investigation uses original guest bytes
only to implement emulator compatibility/performance. It changes no production
source, counter, guest invariant or tracked test. Both published fixes,
NaN1317d71a5 and FTOL8961279c7, are preserved.

### Authenticated current-module reproduction

The6388 seal is checked against all477 manifest entries, including its
result, original DLL pin and policy counterexample. Initial strict normal pull
under `/tmp/wine-git-sync.lock` succeeds. The canonical source pin for6400
is `2af9abb2623a9f11aaf8762405f29fa903d418ab`. Before any candidate build,
the existing published module SHA256
`1a6b2267e85d9585f228bd209a8961f289b729b7e26b5b84071bab034f8af45a`
reproduces the natural dead marker and steps254 in the pinned v3 fixture.
No code or binary from a foreign working edit is used.

The same6388 three-function transformation is applied in a run-local overlay
only: `$uc_lower`, `$uc_exit_work` and `$uop_strike`. A real Node24
`flock /tmp/wine-build.lock bash tools/build.sh` exits0 through all gates
under the canonical source reader, not merely compile-only. The retained
candidate module SHA256 is
`3f76f7ae68b3e4e7ce128c163a2a376687c3c43e17ab556ca13727ac1f6a21cf`.
Structure comparison finds exactly those three changed function bodies,
identical locals and identical non-code sections. This is a scope check,
not an execution-equivalence proof. Recovery uses the pinned Git source,
`tier-candidate.cjs`, source-view/configuration and build receipt in the run.

### Actual engine contract and the reduced difference

`get_steps` exports the global `$steps`. In this engine it bounds an
internal threaded dispatch chain. It is not the retired branch/block clock.
`$run` normally debits one `$block_budget` per entered block; branch/tier
paths account further retired blocks. `get_last_run_blocks` is the run's
delta, and `$blocks_now` includes the running/nested deltas plus banked
retirement. Service time reads that retirement ledger. The run epilogue restores
the caller's block budget, so a root `get_block_budget()==0` alone does not
prove the debit. Both delta and cumulative retirement were compared here.

The two actual `$next` call sites in `$run` reload steps256: normal
block dispatch and decoded `resume_ip` continuation. `dispatch-next`
tests the chain bound and can park a decoded continuation. Chain/branch ends
and several fused handlers charge this bound. The uop loop instead debits its
local block budget. Its exit to threaded code adds back the block that
`$branch_end` would charge, because the internal tier exit is not another
retired x86 transfer. It does not refund the independent steps decrement.
Section54.2 of `docs/uop-tier-design.md` explicitly describes the tier's
uncharged steps bound; the earlier Clock discussion must not be interpreted
as proof that every exported private residue is identical across tiers.
No incorrect retired-block debit is established by the6388 counterexample.
Refunding steps merely to make254 equal253 would change chain pacing without
such a proof.

A five-byte synthetic loop, `40 49 75 fc c3` (INC EAX; DEC ECX;
JNZ back; RET), with ECX4 and other folds disabled, reproduces the phenomenon
on the unchanged published module. Across11 budgets, nine raw steps values
differ between forced threaded/tier execution while all compared guest
registers, flags, stack position, EIP, retired blocks, halt and yield agree.
At budget2 both retire two blocks with EAX2/ECX2; steps are255 versus256.
This removes the mixer arithmetic, NaNs, eviction policy and new retention
credit from the explanation. The raw reports remain in
`reduced-{published,candidate}.json`.

### Continuation boundaries and limits of inertness

A whole-engine assertion that steps is dead residue would be wrong.
`$run` can halt on zero EIP, budget/input/debug/yield boundaries or dispatch
a thunk before the ordinary refill. Its entry services run before that
refill as well. API return paths test zero/nonzero; fault handling can test
nonpositive plus redirected state; pending I/O uses zero as a parked signal.
Fused execution measures or limits work using steps within its active chain.
WAT callback helpers and production JS continuation/worker/storage helpers
save and restore the exact value. Some helper frames store it in memory.
These uses cannot be erased by normalizing the export or by declaring the
value globally unobservable. `steps-source-readers.json` records88 source
read/export sites in21 pinned production files, and `steps-callers.txt`
records the relevant exported uses and both direct next callers. This includes
readonly examination of reserved SEH/CALLRET code; none is edited.

The narrow observation proven here is that the tested253/254 positive
residues do not alter the following scoped executions. On branch clock1,
the natural policy fixture keeps the raw254 original/253 candidate difference
with zero/two automatic entries. On branch clock0 the concrete case is254/254
with zero/one entry. Both clocks retire three blocks for that invocation,
reach cumulative2725, and give the service-clock wrapper545ms. This wrapper
measurement is not an actual guest API/audio/scheduler proof. A zero-EIP
`run(0)` preserves the old value without retirement. An actual production
`ComGuestContinuation.invoke` executes a stdcall callback, returns
0x12345678, retires one block and restores the parent's raw steps value.
Thirteen subsequent mixer budgets, including0/1/2/3/4 and255/256/257, followed
by budgets0/1/2/256/257/1000, preserve every compared guest field, retired
work, halt/yield and service ledger; private policy and steps inequalities
remain explicitly listed in `contract-comparison.json`.

A separate270-block push/pop fixture compares initial steps253 versus254
across11 budgets and both clocks, including quantum boundaries. It verifies
final EAX270, balanced ESP and natural return, and equal guest/retired results
on each continuation. Zero-work calls retain their unequal raw residue;
actual dispatch refills it. This is22 comparisons per module. The first
harness incorrectly demanded equality even on run(0); its failed receipt is
retained and excluded, rather than relabelled as a pass.

These finite observations do not prove overwrite-before-use on every entry
service, callback, fault, asynchronous input/scheduler boundary or subsequent
run. In particular they do not prove equal guest memory for helper-frame
writes or an equal access stream. No global snapshot field is excluded from
the established exactness contract, and no existing failing snapshot is
reclassified. The retention candidate therefore has no valid whole-engine
exactness certificate and remains unlanded.

### Validation and disposition

The original335-byte mixer is compared at648 special-value/prefix budgets
per module on each clock and504 finite-value/prefix budgets per module on
branch clock1. GPR/EIP/flags, data, stack, all128 FPU bytes,32 image bytes,
64 MMX bytes, retirement and yield match; raw threaded/tier step differences
are retained (54 of648 special,42 of504 finite). Same-tier current published
and candidate reports, including those raw differences, are identical.
The original isolated compare/clamp cell has891 comparisons per module;
871 threaded/tier raw step differences remain, and the complete published/
candidate reports are identical. Its first strict raw-state assertion failure
is retained separately; the later diagnostic compares guest fields and
records both raw states, not a restored blanket exactness claim.

On the candidate, the published NaN regression passes116801 comparisons,
93471 actual tier entries and71871 native services, including a real faulting
tier entry, alias/unaligned/sparse memory and guest self-modifying-code cases.
The static FTOL regression passes24 values. The pinned caller check and full
build both exit0. An experimental additional linear retirement-prefix fixture
never achieves its compile precondition in the selected fault case; its
failures are retained and provide no fault-prefix credit proof. No successful
full-game or universal retirement-credit proof is inferred from these tests.

No production optimization or correctness fix is committed: there is no
established accounting bug to repair, and no requested400-batch gameplay
fixed-work candidate proof, exact API/presents/whole guest/audio/scheduler
comparison, quiet source-isolated C/V/N CPU/instructions matrix or V8/SM
native capture. The6388 short8-batch WARP remains diagnostic; its
snapshot-health400/snapshot-warp8 UNKNOWN forced-closure scopes remain closed
and unqualified. They are never contacted here. Earlier healthy boot and
ordinary no-WARP400-batch live Win32TID3/PCM evidence remains separate;
Win32TID2 was suspended. No new gameplay or PMU result is claimed.

Only this dated findings section is published. Native receipts, unsuccessful
fixtures, admission-only resource refusals and raw inequalities are preserved
in the ignored run; `closure.json` verifies actual EOF/absence for the
owned command scopes. All runtime fixtures use finite native supervision and
SINGLE admission; the full build takes all three emulator slots. No Boat box
is created: id/state/expiry/watchdog/stop receipt are all null. Foreign work
and the frozen6360 rejected compound remain untouched.

## Threads sync RPCs (2026-12-15)

The IsIconic + GetClientRect pair per present was also ~153 page round trips
a second in Threads mode. `$window_handle_valid` asked the renderer
(`get_window_info/4`) even for a local window, because its `i32.or` evaluated
the host call eagerly. Fixed: box Chrome gameplay went from 254 to 157
blocking calls/s and from 99 to 26 ms/s of Worker wait
([worker-sync-rpc-census-20261215.md](worker-sync-rpc-census-20261215.md)).

## Fold heads and return landings, CPU6412 (2026-12-15; rejected)

**The fold-service/return-retention prototype is rejected. No optimization or
hash-policy change is enabled.** The source-isolated Classic comparison
increased whole-window instructions by 2.126%, despite a 0.233% main-thread
reduction. HD's main-thread reduction was only 0.133%, with a slower second
variant repetition. These short gameplay assays do not establish a material
two-game CPU improvement or a browser frame-rate gain.

### Which control failed in 6332

The earlier warmed, source-isolated synthetic control was valid: median
instructions were 3,522,055,109 for C, 3,642,752,791 for V and 3,522,052,484 for
N. **The candidate regressed +3.42691066%; the control did not fail.** That
candidate's helper-program entry did not exercise an actual uop CALL → folded
helper → uop RET chain. Its separate tutorial off/on/off comparison used the
same candidate source, so could not isolate a source change, and failed the
strict MARK check on a trailing `SERVICE_CLOCK+16` byte. Neither result is
imported as a proven optimization. CPU6412 observes complete WARP END,
including writes after MARK; the old mismatch remains a failure.

### Implemented and tested, then left unlanded

The new prototype admits a validated Delphi/GML helper head as a uop service
program. A partial helper returns its precise continuation. An untouched
decline has a distinct sentinel and executes the original first-instruction
fallback once, avoiding repeated admission. Poor threaded-entry programs that
have chain heat retain their covered code for CALL/RET, while their threaded
entry is disabled. A sign marker in the strike field distinguishes these
programs; counters and strike history are retained. The existing heat field
also includes compiler links, so it is not an exclusive count of executed
returns. Code guards, generation/stamp checks and SMC invalidation remain.
This is emulator compatibility/performance work; original helper bytes and
memory/input analysis are confined to the emulated guest.

Fixtures passed 17,418 helper cases/cuts and 2,456 FP, partial-body,
malformed-type and guest-write cases. A real indirect CALL → CopyRecord → RET
fixture is old-code RED/new-code GREEN, including retirement after 256
threaded entries, subsequent return chaining, exact guest architectural state
and SMC invalidation. Twenty access/fault cases include nine actual unmapped
traps and recovery. COM (60 pairs) and production Send frame-method (108
pairs) boundary checks retain raw step inequalities. They prove exercised
boundaries, not blanket inertness of `$steps`. Published NaN and FTOL
scratch/flags fixes remain unchanged and pass their regression tests.

### Actual two-game evidence

All prototype modules and replay dependencies derive from Git
`4bb8cd7f4ef55c45a031dace37a287e4f5df6d1b`, with source/module/media/input
hashes retained in the ignored run. Both games earned fresh branch-clock
snapshots with `tools/snapshot-verify.js`, for common-mask C/V and separate
stock controls. No old snapshot fingerprint repair was used. Six complete
captures and four common/stock cross-source comparisons passed the exercised
contracts: same fixed work, complete API sequences, presents, PNG, HOST state
(with an audited shared-reference bijection), register/FP images and every
nonprivate byte of the 512 MiB guest projection at start and END. Each capsule
also passes own-source FULL memory/original GHASH and all **5,149 prepared
mutable globals per instance** through END. The raw module has 5,148 mutable
globals; preparation adds one.

This is **not raw cross-source 512 MiB/all-global equality**. Translation
stores and compiler globals differ; Classic also retains differences in
`$ip`, `$ea_temp` and raw `$steps`, whose real readers are inventoried. No
counter was reset and no field was declared universally unobservable. The
private-store diagnostics and prototype recorder changes are archived, not
landed as a new acceptance policy.

The quiet box used three interleaved C/V/N repetitions of `instructions:u`
for each measured scope, actual perf 6.8 with authorized sudo and five-byte
ACK, and at least 99.99% counter running time. Negative percentages mean
fewer instructions. All accepted samples, including HD's modes, are retained.

| Game/control | Whole window V/C | Main Win32 TID 1 V/C | Main null/C |
|---|---:|---:|---:|
| Classic, same explicit `0x766ffdb7` | +2.1258% | −0.2332% | +0.0026% |
| HD, same explicit `0x766ffdb7` | −0.1225% | −0.1325% | +0.0390% |
| Classic, stock C `0x666ffdb7`, V `0x766ffdb7` | −3.4319% | −0.8376% | +0.0104% |

The stock Classic arm combines activation of the existing DFOLD bit with the
new source. Its apparent improvement cannot rescue the isolated source
regression. HD's stock PMU batch never started. HD whole-window C/N
peak-to-peak spread is 0.6855%, and its second V main repetition is +0.7281%
against its paired C; no outlier is discarded.

Classic's 29,400..29,440 window contains 15,903,287 main blocks, 27,182 APIs
and 18 presents. Its active music instance is **Win32 TID 3/internal 2**,
with 11,418,400 blocks, 273 APIs and no presents. The historical inactive
instance bearing the same TID is separately identified. Main uop blocks rise
from 5,784,840 to 12,433,263 in the common comparison, but that coverage is
not a material CPU win. Music uop entries rise from 638,235 to 813,585 while
uop blocks fall slightly; retaining poor landings introduces churn. HD's
213,550..214,550 window has 3,933,486 main blocks, 5,012 APIs and five
presents; it executes **zero DFOLD services**, so tests return retention only.
Its active audio is TID 2/internal 1; timer TID 3/internal 2 performs 200
blocks. The main measurement suspends nested other-TID work instead of
reporting audio as main CPU.

Prepared named twins preserve measured standard module sections. Native V8
and SpiderMonkey captures are retained, including Node 24's actual measured
V8 version. Node 24 uop-run code grows 17,856→17,920 bytes, fold dispatch
2,240→2,688, and threaded entry 9,856→10,304; return-retention checks also
add entry work. This supports investigating transition/admission cost rather
than equating fewer dispatch boundaries with a speedup. It is not a
cross-engine timing result or a laptop ARM measurement.

### Scope closure and reuse

The local quiet driver hit its disk guard at 09:29:44 UTC. I missed that
closure while reading completed progress files and corrected the earlier
“still running” report. Two 18-sample common batches had verified backcopies
and command receipts. A fresh **files-only cleanup** recovered the completed
18-sample Classic stock batch, with every manifest SHA/length and native
engine closure checked; its original command receipt is unavailable. Thus
54 samples are retained, not the intended 72. No old command endpoint was
queried, no cancelled benchmark was resumed, and HD stock remains unmeasured.
The original child watchdog was also swept by native supervision; the server
TTL remained its backup. The cleanup watchdog was launched independently.
After all unique evidence was verified locally, owned box `bx_gkdakd8j` was
archived at **09:44:51 UTC**, before its 10:22:09 expiry, with completed
stop receipt `stop_c8580db5cd743e78`.

Earlier failed capture/deadline/resource scopes and three build-loader inventory
failures remain recorded. The final Node 24 locked full build on pinned main
`09b71d87342b4eadb58c032db3757ed2259963b8` passes, as do the preparation
schema checks and existing NaN (default/optimized) and FTOL regressions.
Neither a frozen 6360 action nor a failed runtime
endpoint was reconstructed. Prototype source and supporting-code patches are
retained with hashes; all owned supporting-code changes were removed, and
production WAT was never replaced. Evidence and recovery live in
`scratch/runs/spelunky-cpu-20261215T6412/`, especially
`quiet-bounded-negative-distribution.json`, the four gameplay comparison
reports, `prepared-native-review.json` and `stop-receipt.json`.

The reusable [Classic preparation](../perf/recipes/spelunky_classic/folds-6412/README.md)
and [HD preparation](../perf/recipes/spelunky_classic_hd/folds-6412/README.md)
retain earned routes and recovery instructions. They deliberately remain
`game-preparation`: these 18/five-present windows do not meet the canonical
measurement-window policy. Re-earn current-main identities before reuse.

## 2026-12-15 CPU6596: caller-integrated fold rejected at the host-state gate

No optimization or DFOLD flag activation landed. This is a bounded negative
compatibility experiment, not a new performance measurement. All helper,
input and memory analysis concerns original guest programs inside the emulator.

CPU6596 first verified CPU6412's sealed inputs, source/layout, media and six
paired native captures. New instruction-sampling diagnostics replayed the four
original Classic/HD common-mask C/V capsules through their complete original
END/FULL/GHASH with exact own-source state. These remain **4bb8cd7f** short
assays, not current-main gameplay or canonical measurement windows. Their
`instructions:u` samples were gathered on the busy ops box for attribution
only, with exact five-byte perf ACKs; they provide no final timing comparison.

The transition is caller → program admission/entry → `$uop_dfold` admission →
`$dfold_run` → caller continuation/return program. A declined service previously
returned to the threaded helper and validated again. CPU6412's recovery patch
avoids that second validation but adds standalone service heads, ordinary-entry
marker checks and retention machinery. Paired optimizing native code confirms
that added structure: Node24 TurboFan `$uop_dfold` grows 2240→2688 bytes and
29→36 static calls, `$dfold_run` 18048→19136 bytes and 279→315 calls;
SpiderMonkey C158 Ion gives 451→487/4→5 and 2963→3929/90→126 respectively.
`$uop_ret_chain` is unchanged in both engines. These static counts are not
executed-call counts or a measured explanation of the entire regression.

Actual Classic whole-window samples across all guest instances place
`$uop_fast` at 23.03% self and the software
renderer among the largest consumers. `$uop_dfold` self is only 0.05% control
and 0.07% old variant; inclusive ancestry is 0.97%/2.08%, with different fold
coverage and possible stale frame-pointer ancestry. Entry self is 0.78%/1.11%.
Main threaded-uop entries fall 184967→139928, but the active music instance
rises 638235→813585 while executing no folds. This supports investigating
caller coverage without universal entry checks; it does not establish that
all lost instructions came from validation, nor that more folds guarantee a win.

The one new candidate keeps recognized Delphi CALLs inside the caller when
`uc_nocall` retries would otherwise cut them. It uses existing in-region DFOLD
emission and return continuation, plus native partial/untouched-decline recovery
that validates once. It adds no standalone helper program, generic CALL/RET
link change, ordinary-entry marker or GM evaluator extension. The source pair
is pinned to **8d1d0dc9dec8999e51a44f52c1a33519696dd7c8**, through a Git-backed
read overlay that excludes foreign/frozen WIP. Both modules have identical
all-global declarations/initializers, allocated layout, and data segments.
The first experiment accidentally inherited CPU6412's default-mask activation;
its raw evidence is retained and excluded. Corrected v2 leaves the default
unchanged and explicitly sets **0x766ffdb7 in both arms**. No stock/common
comparison is used as a source gain.

A large second callee forces the real compiler retry. Across 100 callable
Delphi cases, v2 gains native service coverage in 78 cases and agrees on
registers, EIP, flags, retired guest blocks, stack/buffer and raw FP state at
**14,157 budget cuts**. The unchanged-source RED control fails the added
coverage requirement. This is coverage/architectural evidence, not acceptance.

The stricter proof compares all **512 MiB** and every mutable global at ten
cuts without resets, normalization or a private-state mask. It retains every
raw differing byte span and global word. Memory inequalities are confined to
seven declared compiler/cache regions, including the fixed threaded cache;
58 unequal global names are classified individually in the retained report.
Live state is not equal: at the budget-3 decline/continuation cut inside the
natural CopyRecord CALL/fold/return fixture,
control/variant leave **steps 253/254**, and previous-caller history is
**0x0040674c/0x009a0000**. All three production Send frame source methods save,
serialize and restore those distinct raw bounds. Actual production
`ComGuestContinuation.invoke` returns the same result and preserves the
253/254 difference. Production `host._exitSiteText` prints the different caller
before the callback. These are real host consumers, so a generic “private
scratch” exemption would be false. The Send check exercises the actual frame
methods, not a full SendMessage/vblank integration. This is a decisive failure
of the requested strict host-state equality gate; no changed-game-output bug
or eventual guest fault is inferred.

A fresh current-source Classic boot reached batch 25040 before an incoming
SIGTERM whose sender remains **UNKNOWN**; it produced no snapshot, PNG or
qualified active window. The finite scope closed with both EOFs and no leaked
child, without its own RAM/disk/deadline guard firing. It was not resumed or
queried through an old endpoint. Coordinator diagnosis also found no sender
proof. Its four created Workers have no JavaScript exit/join receipts after
the forced process retirement; it is a failed scope, not a joined successful
producer. Capture cost has therefore not been established as a producer bug.
No range/purity workaround was introduced, no old snapshot/global ordinal was
migrated, and no new canonical Classic or HD window was earned. The 237
retained media pins match, but that alone does not qualify a new window.

Exactness failed before candidate native/quiet qualification. No quiet box was
created (box/state/expiry/stop receipt: **null**), no current-source C/V/N PMU
batch ran, no per-app flag was activated, and no speedup is claimed. The
[preparation recipe](../perf/recipes/spelunky_classic/folds-6412/README.md)
remains preparation only. Recoverable patch, modules, original-capsule profiles,
raw negatives and observer/state reports live in
`scratch/runs/spelunky-cpu-20261215T6596/`; see
`candidate-v2-archive.json`, `caller-integrated-v2.patch`,
`causal-review.json`, `natural-observer-proof.json.gz` and
`state-classification.json.gz`. CPU6596's `result.json` is sealed last.

Focused Node24 checks pass on both actual C/v2 modules: the existing Delphi
suite (native/partial/fallback, aliases/refcounts, malformed RTTI and SMC),
24-value static FTOL, and x87 NaN/fault differentials with default and
`--no-liftoff` compilation. The first full Delphi-suite attempt used stub host
imports and failed shared-reader observations on unchanged control; that
harness negative is retained, and the corrected checks use real host imports.
No tracked regression test or production code changed. A new full build was
not required for this documentation-only negative publication; compile-only
C/v2 modules and focused checks are not relabeled as a full build.
Both app registrations and existing test discovery pass; both preparation
recipes validate and are correctly refused as canonical measurements. The
closure audit finds all 93 tracked/receiver PIDs absent across 23 closed scopes.


## CPU6632 accounting diagnosis and unpromoted counter experiment (2026-12-15)

This bounded follow-up publishes evidence only. No emulator code, default,
renderer or route registration changes. The callable-helper goal remains
unearned. CPU6412's common-mask Classic **+2.1258% regression** and CPU6596's
strict host-state rejection remain negative evidence.

Pinned Git `70761e3b342fb9d8d3ca41e7788ed35afae34c2e` readers excluded foreign
WIP. Diagnostic overlays use the existing log import without adding functions
or globals. They reproduce integrated v2's real guest CopyRecord path; logging
modules are not equality or timing modules. Evidence is under
`scratch/runs/spelunky-cpu-20261215T6632/`, especially `diagnosis.json` and
`transition-trace.json`.

| Natural budget | Control / integrated v2 steps | Observed transition |
| --- | --- | --- |
| 2 | 256 / 256 | Cold helper entry reaches the outer loop, records helper history and refills the quantum. Service entry skips that history. |
| 3 | 253 / 254 | Cached helper entry charges one dispatch step and history update in control. Both execute the untouched decline's first instruction once, then reach the same fallback and adjacent Jcc fall-through. |
| 31 | 253 / 254 | One helper succeeds and returns; the repeated caller later reaches another cached partial helper entry. |
| 66 and full | 216 / 217 | Both retire 65 blocks and reach the same final guest architecture; the natural residue still differs. |

`steps` bounds threaded dispatch depth, not x86 instruction count. A successful
threaded helper also returns through a caller landing that can refill 256 on a
cold entry; an in-program service continues without that entry. Later cold
entries erase earlier differences. A constant subtraction per helper call is
therefore not a valid repair. Target resolution, hot probes, cache preparation,
history and return landings must agree at the transition itself. No scalar
correction, global mask, reset, weakened guard or repeated helper decline was
accepted. The predecessor's seven private-region inequalities remain
unaccepted; no missing hash span substitutes for their reader/owner proof.

A separate CPU lever replaces only `dfold_tick`'s counter-selection ladder
with `br_table` and stays **unpromoted**. Only this Wasm function body changes
(706 to 644 bytes); every other function and section is byte-identical,
including defaults, global initializers, imports, layout and data. There is no
translation/private-state difference to exempt. `tick-owner-proof.json` retains
all 42 counter owners/readers across the pinned WAT inventory. The changed
function has no host call, memory access, FP operation, trap or suspension;
exchanging the id29 and aggregate increments has no intermediate observer.
Unknown ids still increment only the aggregate; all nonzero fallback selectors
retain their meaning. No reader changes or counter resets were used.

Real-host-import checks pass on both actual modules: 156 direct cases
(including unknown/negative ids and noncanonical nonzero selectors), 100 caller
cases/14,157 cuts, existing Delphi native/partial/fallback/RTTI/SMC tests,
static FTOL and x87 NaN/fault checks with default and `--no-liftoff` compilation.
The three existing focused tests remain discovered in the unit tier. At ten
natural budgets every byte of 512 MiB and all 5,150 mutable globals match
without normalization, alongside registers, flags and FP images. Three
production Send frame source methods plus JSON roundtrip, actual COM callback
invoke and actual host diagnostic text also match. These Send controls do not
claim a full SendMessage/vblank integration test.

Both engines' native disassembly is retained. The counter function grows from
1088 to 1536 V8 bytes and 1093 to 1352 SM bytes despite the smaller Wasm body;
code size is not a CPU result. CPU6596's preparation-only control profile had
0.05% self samples in `dfold_tick`: weak prioritization evidence, not a current
game ceiling or a measured gain. No canonical gameplay route, new snapshot,
original END/FULL/GHASH gameplay qualification, quiet C/V/N interval or
instructions:u result was earned. No Classic gain, HD-neutral result, ARM or
browser FPS is claimed. No fresh producer or old failed endpoint was launched.

Both admitted finite ALL3 scopes closed normally with stdout/stderr EOF and
all tracked identities absent. Sampled RAM minima were 4238 MiB (trace) and
4522 MiB (counter). An earlier avoidable `wasm-native --help` invocation
unexpectedly extracted SM code outside ALL3, completed exit1 in 0.629s, and
is retained as an admission/harness negative. Its own temporary binary was
hashed and removed; it supplies no accepted native/perf evidence. CPU6596's
incoming-SIGTERM scope, four unjoined Workers and UNKNOWN sender remain closed
and unretried; all 325 sealed manifest artifacts rehash correctly. No CPU6632
box exists: ID/state/expiry/stop receipt are null. Recovery is in the dated
recipe addendum; `result.json` is sealed last. This docs-only negative does
not claim another full build or an enabled optimization.

## CPU6652: entry/return repair and exact Classic coverage (2026-12-15)

The source experiment repairs the concrete entry/landing defect. It lets the
original uop owner settle its accounting, then admits only an already cached
Delphi helper with a known cached return landing and sufficient quantum. It
performs the original page resolution, hotness, history, steps and budget
events before one helper-body admission. Cold, unsupported and quantum-cut
cases keep their original threaded path. Untouched declines execute their
original first-instruction prefix once; partial continuations use the original
branch end. Successful returns retain stack/fault order and revalidate the
landing's current generation and owner before chaining. This calls the helper
after `uop_run` returns, within its settled owner; it does not add a compiler
opcode or broaden legacy opcode 151. No post-run correction is used.

V16 uses Git `c6c8aee8a0a0c2582c0de85ba475e87955518a44` and the identical stock
mask `0x666ffdb7` in both arms. Compiler, defaults, globals/layout and generic
CALL/RET/SEH/PIC work are unchanged. The two-file candidate is retained in
`scratch/runs/spelunky-cpu-20261215T6652/exit-v16-source.patch`. Original guards,
callback/Send/COM behavior and cache/SMC ownership remain in scope. Natural
budget 3 retains cold steps256 and warm steps253; a fixed minus-one is wrong.

Both actual modules pass 375 caller cases and 21,752 natural cuts, including
275 `_LStrCmp` cases. Twenty representative cuts compare every byte of 512 MiB
and every raw global. Selected active, partial and actual chain states also
match across production Send-frame methods/JSON, actual COM invoke and host
diagnostics. These controls do not claim full SendMessage/vblank integration.
The portable regression ran against both actual modules; tracked test discovery
and the required code-publication build were not performed. `_LStrCmp` is
helper29; GML record arrays belong to `_FinalizeArray` helper4. The new path
admits Delphi IDs1..9/29; GML expression ID0x400 keeps its threaded path.

Fresh independently supervised Classic C/V captures use the original
100,000-block batches and route 29400..29700. Both close normally with both
EOFs, eight actual Worker exits and four natural scanner joins. Both add 126
presents with identical healthy tutorial PNG bytes. Main retires 122,836,658
blocks; active music (Win32TID3/internal2, instance3) retires 83,896,425. An older
inactive instance also carries TID3; attribution is per instance.

Original END/FULL/GHASH, complete 512 MiB, every raw global, FP boundaries,
architecture, API sequence and complete event grammar pass the strict source
comparison. All 21 HOST components are raw-byte exact except the maintained
shared-heap actor-incarnation mapping, checked with guest-byte and foreign-actor
negatives. No guest/compiler memory is projected out. The separate diagnostic
replay observes 618,720 new return-chain admissions; untraced control sees zero.
This does not prove that every subsequent S1 pick succeeds. Qualification is
recorded in `qualify-v16-300-source-qualified.json` and the canonical pair's
comparison/grammar/activity reports.

Matching x86-64 native captures exist for Node24 V8 TurboFan, V8 15.7.57
TurboFan and JavaScript-C158.0 Ion. Added guards, calls and spills are visible;
code size supplies no CPU result. Earlier cold/cached/budget, untouched-decline,
even-EIP admission and V15 diagnostic-counter failures remain retained.

The fresh HD control stopped at its original finite deadline before the required
endpoint; the [HD dated section](spelunky-classic-hd.md) retains that negative.
No HD variant, quiet fixed-work C/V/N, CPU gain or HD-neutral result was earned.
This publication is documentation only: the source repair remains an ignored
patch, with no production adoption or new full-build claim. The callable-helper
performance objective remains open.

Final closure audit finds 60 admitted scopes with receipts, 52 detached watchdog
receipts, 1,793 recorded native PIDs absent and 529 recorded identities absent.
Of 230 Worker creations, 24 historical scanner exit/join observations remain
missing in `postboot-current`, `classic-cal-fullheavy-v4` and `preparation-v4`.
Those negatives are retained; process absence does not retrospectively prove a
join. Accepted Classic C/V and the latest incomplete HD control each have eight
observed Worker exits. No CPU6652 box was created: ID/state/expiry/stop receipt
are null. All earlier source and custody negatives remain evidence.

## CPU6844 recorder lifecycle diagnosis, no CPU landing (2026-12-15)

The [HD CPU6844 section](spelunky-classic-hd.md) identifies a producer
finalization cycle: observer intervals wait for scanner exits, while the CLI
defers the finish that stops those scanners to process exit. The8100-second
cleanup then retires scanners before the exit handler's final scan. Exact
historical loaded-source reconstruction and four Node24 source-only VM
controls reproduce the ordering defect and the successful finish-before-join
order. Native Worker/timer scheduling is simulated; no repaired producer is
runtime-qualified or adopted.

CPU6652's375 callers/21752 cuts and original29400..29700 Classic300-batch,
126-present exact result remain historical evidence. CPU6844 verifies both
physical helper files still match their pinned stock bytes and leaves V16
unapplied. It does not requalify current-source callers, faults, SMC,
callbacks/Send/COM or the original full-state game route, and claims no new
native captures, actual measured tiers, quiet instructions:u, null/spread or
gain. The authentic `scratch/perf-suite/spelunky_classic/recipe.json` still
classifies its loader route as `game-preparation`; no suite entry was updated.

Concrete negative findings are retained under
`scratch/runs/spelunky-cpu-20261215T6844/`. All work stayed source-only behind
the active D3DTex6644 capture. No compiler/guest/queue/benchmark box was
launched, no deadline changed, and no failed endpoint contacted. The original
inside-uop helper/chained-return objective remains open for both apps; no
generic/compiler/default/global/layout change is substituted. Box ID/state/
expiry/stop receipt are null.


## CPU6860 recorder completion repair (2026-12-16)

The CLI now explicitly awaits recorder completion in its main promise's
finally path: finish the original stream while scanners are alive, request
scanner stop, await every actual exit (and any requested terminate promise),
then allow process exit. The recorder refuses a missing scanner within a
finite scan bound and has a finite exit-join bound. Repeated finish/close
cannot rearm stopped scanners. Missing the original final MARK records an
error; a valid partial END is not successful completion. Max-seconds remains
failed even if an earlier recorder window completed.

This repair has actual Node24.22.1 qualification in
`scratch/runs/spelunky-cpu-20261215T6860/`: twelve real Worker controls cover
raw/gzip success, early cutoff, producer error, cancellation, unstarted
window and bounded missing-scanner refusal. Each observes four actual
scanner exits; the forced arm awaits the actual terminate promise. Complete
streams replay through FULL and guest checks. Five real CLI controls cover
success, early cutoff, max-seconds, cancellation and producer error with six
actual Worker exits and every requested termination joined. All scopes
require actual close and both pipe EOFs. Referenced observer intervals
recreate the diagnosed keepalive cycle; the four VM models remain simulated
controls, not the qualification.

The maintained real-Worker contract is discovered in the unit tier. All nine
focused recorder tests and the required Node24 flock build passed under
ordinary ALL3 admission after the GL capture closed. The first focused
attempt failed because the absorb-copy test compared serial/worker scanner
IDs as content statistics; its replacement asserts scanner inventory
separately and retains all original WARP/memory/global/endpoint comparisons.
Earlier authored fixture failures and their closed receipts are retained;
they are not successful qualification. No historical final stack is inferred.

The two V16 helper source files remain unapplied and stock. Fresh pinned-Git
C/V compiles and the100+275 caller checks/21752 cuts pass, but these are not a
CPU gain or a qualified original-game pair. The original fold-helper and
chained-return goal, stock flags, full-state/crossing/fault/SMC/callback/Send/
COM gates and strict quiet CPU/null/noise requirements remain in progress.
No compiler-region widening, new global/layout or transport change is added.
No benchmark box has been created at this stage (ID/state/expiry/stop receipt
null), and there is no deployment.

The original Classic29400..29700/300 batches/126-present historical result is
not relabeled current. The authentic perf-suite recipe remains
`game-preparation`, unchanged SHA-256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`.

## Safari slow windows and repeated presents (2026-12-15)

Evidence: `scratch/runs/20261215-spel-safari/REPORT.md`. The owner’s target is
steady **30 GM steps/s**. The original runner submits twice per step. One
visible update per step suffices if game-step cadence and frame output hold.

- The retained Dec 12 first-cave fix has a three-second nearest-rank p10 of
  **24.3 inferred steps/s** and a worst window of **23.8** in Playwright
  WebKit (18 windows), against **29.3** for both in Chrome (9 windows).
  A separate WebKit run that stayed on bitmap reached **18.0**. These are
  historical attribution windows. The matched worst WebKit window needs
  about **4.3 ms less elapsed time per raw present** to achieve 30 steps/s.
  Main guest slices cost 15.9–18.3 ms/present, including 1.8–2.0 ms of page
  RPC and 0–0.43 ms of GPU wait. Render work overlaps the guest. Earlier
  bitmap sync waits account for much of the original apparent 1.7× slice
  gap. The fresh bounded headless WebKit and Chrome runs from `e17f992ad`
  stayed in loading, so current Safari p10 and later scenes are unmeasured.
- Both instrumented browsers fetched the tail-call artifact under localhost
  isolation. A current loading WARP (batches 600–640, zero presents) passed
  full verification in d8 and JSC with shared memory. A strict index-only
  WARP adaptation for compatibility dispatch passed the same full and guest
  digests. Compatibility dispatch was faster on this loading window in JSC.
  The prior gameplay results and artifact selection remain the relevant
  gameplay evidence. Forced JSC native diagnostics compiled `$uop_fast`
  (18,478 Wasm bytes) in BBQ and OMG with the default candidate size limit.
  Shared fast memory generated less BBQ code than forced explicit bounds.
  Bulk CPU includes setup and hash verification. Background shell policy
  enlarged elapsed time on this loaded M1, with Safari Worker QoS unobserved.
- Live cave hashes show three adjacent equal pairs within eight sampled
  presents in each browser. A separate playable title-room GPSD provides
  the full draw split: all 49 complete even→odd pairs in a 100-present
  window match by pixel hash. The even present has two draws and the odd
  present has 432–433 draws into an offscreen target consumed by the next
  even present. Both presents copy the same source to the presentation
  target. A general coalescing proposal must preserve the offscreen work and
  guest Present semantics while proving the output image stays reusable.
- Rank worst-window work first: verify isolated launch and whether auto
  falls into bitmap at the slow moments, then attribute RPC and page handoff
  in slow pixel-mode windows. The transport re-probe historically had
  roughly 350 ms of extra render work over 30 bitmap trial frames. That is
  a cost ceiling for the probe, with its current Safari cadence effect
  unmeasured. Sustained interpreter work remains the largest serial cost
  after the renderer stabilizes. No production change qualified. The h3-walk
  clock and sound lane and d2-speed texture lane stay separate.

### Isolated transport and geometry sizing (2026-12-16)

Evidence: `scratch/runs/20261215-spel-safari/followup-sizing/REPORT.md`.
Removing the clock-only `SLOT.GEN` advance in a diagnostic broker cut
720 of 960 geometry calls in a tick-only schedule and zero when another
blocking import preceded each query pair. A page-side move and resize then
returned stale rect and screen values until a normal state publish. The
newer historical Chrome census caps all remaining RPC waits at 26 ms/s,
or 0.57 ms per present. The current Safari geometry share is unmeasured.

In an isolated WebKit 26 Worker, transport p90 was 9 ms per two 960×720
submissions, 4 ms with a known duplicate omitted, and 5 ms with two
640×480 readbacks scaled on the page. Skipping the known duplicate left the
sampled image byte-identical. Page scaling changed 69,291 channel bytes by
one. Wrapping the transferred buffer in `ImageData` at full resolution
preserved the sampled pixels and removed 0.60 ms of mean page work per pair,
with page p90 holding at 2 ms. These are synthetic transport measurements.
Exact output provenance and a game-step p10 improvement remain to be proven.


### CPU6860 fresh Classic pair and HD preparation (2026-12-16)

The genuinely fresh source cohort is pinned to
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`; subsequent shared-main
commits are not relabeled as this cohort. Classic's original29400..29700
C/V300-batch pair now passes both complete native producers, real Worker
exit/terminate joins and both EOFs, full replay, all512MiB/every raw global,
FP/FULL/GHASH/END, host effects, original crossings/work, grammar and all25
fold-counter-writer gates. Both produce126 new presents and identical final
PNG. Fresh original-payload tracing proves618720 return-helper executions
(instance0/thread1); the untraced control records zero markers. The trace
changes only that helper body and preserves every non-code section and
complete replay state. This is coverage, not timing or proof of every next
S1 selection. Evidence: `fresh-source-ff8f0f9eb993/original-classic-pair-qualified.json`
and `current-canonical-trace-continuation-qualified-v1.json` beneath
`scratch/runs/spelunky-cpu-20261215T6860/`.

All four HD full/bounded four-batch calibration producers and both same-arm
strict comparisons also pass. The original HD control26000-batch producer
was admitted at18:03:46 UTC with its predeclared21400-second native and
21000-second guest bounds; its complete pair remains pending. Original
214550..240550, batch1000/tick5/input, every state/host/fault/SMC/callback/
Send/COM gate and the separate failed historical8000-second cutoff remain
unchanged. No shortened route, deadline extension or old endpoint reuse
is accepted.

V16 is still unapplied. Both original games, native and actual measured-tier
evidence and quiet interleaved instructions:u C/V/EXACT unchanged-null with
strict gain/noise and exact HD<=1% gates are required before a CPU outcome.
No quiet box has been created at this stage (ID/state/expiry/stop receipt
null). The authentic perf-suite Classic entry is still game-preparation at
SHA-256 `42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`;
the HD directory remains absent. These observations do not promote either
recipe or claim CPU-time/FPS gain.

### CPU6860 completed recorder repair and helper CPU qualification (2026-12-17)

Run: `scratch/runs/spelunky-cpu-20261215T6860/`. Recorder repair published as
`2da9200cf` (strict pull/push merge `b2687ae12`). The producer now completes the
original final MARK/hash/GHASH/END before scanner retirement, awaits actual scanner
exit and terminate promises, and only then permits process exit. Twelve real Worker
controls (success/early cutoff/error/cancel/unstarted/missing scanner, raw/gzip), six
real CLI controls, discovered unit coverage, nine focused tests and the full Node24
flock build pass. Incomplete/max-seconds scopes remain failed even if a prefix END
exists. The historical final native stack was not observed; the old four VM models
remain simulated controls, not repair qualification.

Fresh C/V builds and both games were genuinely re-booted at sealed source
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`, with stock `0x666ffdb7`. This is the
experiment's exact source, not a claim that later shared-main commits were measured.
All 375 caller cases/21,752 natural cuts, original fault/SMC/callback/Send-frame/COM
gates, FP observers and 25 guarded counter writers pass; full SendMessage/vblank
integration is not claimed. Classic retains original 29400..29700, 300 batches of
100000 and 126 new presents. HD retains original 214550..240550, 26000 batches of
1000, tick5, original input and 107 new presents. Every original crossing, full
512MiB, every raw global (5151 per instance: Classic4/HD3), FP, HOST, fixed work,
grammar, END/FULL/GHASH and matching named end PNG pass in both C/V pairs. Each
original producer joins all eight actual Workers (four scanner natural exits and
four actual terminate promises), both EOFs, normal0 and no leaks. The earlier HD
8000s/19606-batch cutoff stays failed and separate from the cleanup defect.

The canonical trace-only helper module records 618720 return-helper entries
(diagnostic activity key `0:1`: 618720), with exact final state. This is coverage, not CPU
evidence or proof of a subsequent S1 pick. V16 changes neither globals/layout,
compiler regions nor pending transport.

All 36 predeclared quiet instructions:u samples completed in their original
interleaved C/V/EXACT order: three rotated repetitions for each game and all/main
scope, unchanged-null module and replay. Eight real complete-END local trials were
used only to plan finite bounds. Nine-sample grouping was refused before allocation;
the new twelve three-sample jobs were sealed before launch (90s sample, 550s batch,
600s API; no extension, prefix acceptance or accepted-batch repetition). Raw PMU
receipts prove actual Node PID/start/euid, FIFO ACK, inherited user-only counting,
at least 99.99% running and exact original END/full state/work. Local wall and incidental CPU
fields are not final performance evidence.

| Game | Scope | V16 instruction gain | EXACT-null delta | Largest arm range |
|---|---|---:|---:|---:|
| classic | all | -0.281150% | 0.017247% | 0.042249% |
| classic | main | -0.480757% | 0.019670% | 0.075587% |
| hd | all | -0.016564% | 0.002532% | 0.062531% |
| hd | main | 0.043221% | -0.145973% | 0.277640% |

Strict Classic above-noise/every-round acceptance: **FAIL**.
HD exact-state <=1% every-round/median regression gate: **PASS**.
This is a genuine fixed-work performance negative; **V16 remains unapplied**.
The recorder repair is retained. No CPU-time, FPS, browser or ARM gain is inferred.

Native evidence contains all six fresh forced captures (Node24/V8 TurboFan and
SpiderMonkey Ion, both C/V) and four separate original-game measured-Node captures
with actual observed tiers. Classic return-helper materialized only Liftoff; HD
materialized no new helper functions. Actual entry/opt-entry code grows128 bytes
in both games; these static observations do not assign the measured CPU delta.
Manual native findings are in `manual-native-review-v1.json`;
module hashes, engine versions, code/tier offsets, commands and complete custody
receipts are retained. Forced engine versions: node24 Node v24.22.1 / V8 13.6.233.17-node.58; v8 V8 version 16.2.39; sm JavaScript-C163.0.

Owned quiet box `bx_4ef8k42f` (AMD EPYC,
4 cores) has verified API creation 2026-12-17T00:20:35.970Z, expiry
2026-12-17T03:20:35.970Z, and was verified **archived** at 2026-12-17T00:41:18.557Z, after
SHA/length-verified unique evidence backcopy. Stop receipt: `stop_591896af73027066`.
Independent detached watchdog actually joined with both EOFs and no surviving
process. No foreign box was acted on.

Authentic perf-suite status is unchanged: Classic still has only its historical
`game-preparation` recipe (SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`);
HD has no perf-suite directory. These qualified run-local replays and CPU-negative
measurements do not silently promote either suite. Recovery recipes and exact Git
plus relevant binary diffs/new-file patches remain with the run; no binary or run
artifact is committed.


## 2026-12-17 — CPU6948: CopyRecord continuation bounded negative

Run: `scratch/runs/spelunky-cpu-20261217T6948/`. This is Windows98 emulator
compatibility/performance work; guest code/input/memory observations establish
how the original game runs. The sole new candidate is **unapplied**. V16 remains
a measured CPU negative (+0.281150% Classic all / +0.480757% main instructions),
not an accepted baseline. No second optimization was attempted.

Canonical experiment source is Git `a7e8c94e1f655bea8476d2faae22612799aa7fff`,
strictly pulled before work, plus only the owned explicit patch. Foreign WIP was
excluded by the sealed Git source loader. Later peer main changes are not claimed
as measured. Only `$th_delphi_rtti` changed: successful CopyRecord would return
directly into an existing cached opcode-470 uop head, avoiding the threaded RET
and its second dispatch. No new globals/helpers or broad entry/exit probes.

**Why it fails:** the safety check requires the page's settled no-bump bit and
then a live opcode-470 destination. The only stock `page_nobump_mark` caller
marks nonzero `uop_try` verdicts (settled declines/dead heads); a live map or
successful install returns zero. Installation retires the page entry. The
original Classic300 diagnostic recorded **0 committed continuations**.
Of 760999 probes reaching destination checks, 405771 fail no-bump; the remaining
355228 pass opcode470 but fail the live map lookup. No committed continuation
remains. Detailed stage counts and exact-state receipt are in `trace-coverage.json`;
`causal-review.json` retains canonical source excerpts and hashes. The fresh
natural caller coverage test also failed: all 509 surviving lookups declined at
the no-bump gate, with no committed continuation. Its 738 full-memory/raw-global
comparisons passed, but that is **not positive path coverage**. The earlier 1856
zero-coverage caller comparisons are likewise not seam acceptance. Failed scope
closed exit1 with both EOFs; no old endpoint was reused. No bit, flag, budget or
hotness counter was forced to manufacture coverage.

All four current C/V replays qualify the original CPU6860 Classic 29400..29700
(batch 100000) and HD 214550..240550 (batch 1000/tick5) unchanged inputs. Every
original START/MARK/complete-END/FULL/GHASH, complete 512MiB, every 5151 raw global
in all 4 Classic / 3 HD instances, all original FP crossings, work and API deltas
match. Classic retires 206733083 blocks / 126 presents; HD 191641709 / 107. Original
native HOST/API/GPS/PNG and all original 8-Worker actual exits/awaited joins were
authenticated separately; these are reused producer proofs, not new replay
Workers. Recovery recipes and exact input/module pins remain in the run.

Matching local V8 TurboFan and SpiderMonkey Ion captures precede any performance
claim: helper code grows 21056→21952 / 5923→6450 bytes; entry handlers and RET stay
unchanged. Separate ordinary Node24 `--predictable` C/V captures on both exact
game routes retain **actual** observed tiers, code and spills in
`manual-native-review.json`. Classic actually materializes this helper in Liftoff (9088→10432 bytes)
and TurboFan (15680→15808); HD never materializes it in either arm. Entry/opt-entry,
RET and branch-end code sizes match between C/V in each game. Local forced
engines are V8 15.7.57 and SpiderMonkey JavaScript-C158.0; actual Node is
v24.22.1 / V8 13.6.233.17-node.58. Forced tiers are not actual-tier evidence. Static
size and local wall times are not dynamic CPU results. No quiet box or PMU trial
was allocated: box ID/state/expiry/stop receipt are all null. Thus this is a
coverage/causal negative, not a new measured instruction-regression claim.

The full canonical `test/test-delphi-fold.js` suite passes, including cold,
partial and SMC cases; unit discovery passes. Node24 flock `tools/build.sh`
compiled the candidate, then stopped at callback-census because the changed
helper's lifetime/writes/targets require review (38 later steps not started).
This failed build is retained honestly; no code or test is landed from it.

Next causal target for a separate assignment: inspect the existing
`bx_hot_bump/uop_try` transition **after** its original hotness/page-resolution
effects, and prove a real live destination before designing a fold return
continuation. Do not retry this gate, drop its effects, repeat V16, or infer a
CPU gain from endpoint equality.

Earned perf-suite status is unchanged: Classic remains historical
`game-preparation` (recipe SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`); HD
has no perf-suite directory. These run-local qualifications do not promote
either game. `RECOVERY.md`, owned source/new-file patches, relevant binary diff,
failed scopes and final `result.json` stay ignored in the run.
## 2026-12-17 — CPU6984: reachable continuation, qualification incomplete

Run: `scratch/runs/spelunky-cpu-20261217T6984/`. The one candidate remains
**unapplied and CPU-unqualified**. The final HD verification scope stopped on
its original disk guard; this is a resource stop, not a semantic counterexample
or measured performance negative. No second optimization, quiet box or PMU
trial was started. This work concerns the Windows98 emulator; guest code,
input and memory observations establish how the original game runs.

Discovery preceded design. `reachable-before-design.json` seals the original
29400..29700 gameplay route and observer before candidate selection. It observes
406463 CopyRecord destinations with a live map after the original RET branch
resolution effects, including an actual `bx_hot_bump` age decrement. This does
not retry CPU6948's impossible no-bump/live-map conjunction or force its bits.
The sole patch expands the original successful CopyRecord dispatch, RET and
`branch_end_at(0,0,0)` transition once, preserving their guards, counter, page,
access, history, quantum and pending callback effects. Only the final resolved
opcode470 tail directly calls the original `th_uop_enter`, retaining that
owner's generation, start, EIP, tier, stamp, variant and window checks. Declines
and partial folds retain their original single body attempt and dispatch.
Generic CALL/RET, SEH and program links are unchanged.

The actual source is pinned Git plus explicit own transforms, excluding foreign
WIP: discovery `876c5a4039ac2efc309bd71eb11b43ce90717585`, candidate compile
`1ef245e65ef2a5797f0546cc2a80e5604140f5bf`. Forward proofs identify later
documentation and recorder changes separately; fresh named verification uses
`8f35a35e485e39090e8ce5e356d670e456f422b7`, including canonical endpoint-drain
fix `ed3a520eb`. Raw C/V SHA256 are
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6` /
`8e80feead9ef073ffd0db7ce3f916ed03c3e7523e67527b1963cb26d0a2132f5`.
Only existing function14629 (`th_delphi_rtti`) changes; every non-code section,
index and local layout is exact. Named compiler output has separately recorded
identities and identical code; no snapshot/module metadata is relabeled.

Positive natural caller tests pass 718 complete512MiB/all7002-actual-global
comparisons, with 3680 committed markers and actual FP reads. Completed fresh
Classic gameplay records 405177 eligible continuation markers and 28812
recycled-header declines at the candidate seam. Control and trace-candidate
complete END memory and every7003 actual global across four instances match,
including the appended snapshot run-depth cell; this is END preflight, not
complete replay qualification. Both scopes exit0 with both EOFs and four actual
Worker exits/awaited joins each. The diagnostic module is not a timed variant.

Focused history, SMC, actual active COM caller, production Send-frame methods,
return observers and real RTTI/return-stack faults pass their scoped controls.
The fresh quantum-boundary unit passes315 full-state cuts for common postfold
seeds[-1,0,1,2,256]; these are explicitly controlled unit seeds, not natural
quantum-zero game coverage. Full SendMessage/vblank integration is not claimed.
`lifetime-review-before-implementation.md` anchors write/target/lifetime owners;
the run-local census shape revision has positive and18 rejection controls,
maintained review-chain controls and unit discovery. Ownership stays pending.
Node24 flock full build and the complete canonical Delphi-fold suite pass for
the exact candidate. The WAT, checker, review and test remain unapplied.

Forced V8 TurboFan and SpiderMonkey Ion captures retain the candidate. Helper
code grows21056→22720 /5923→7537 bytes; the SpiderMonkey frame grows96→112 bytes.
Its catalog maps the direct original uop-enter tail and preserved hot-bump call.
V8 concatenated capture displacements cannot support external-target attribution.
These are structural observations, not actual measured Node tiers or CPU gain.
No actual-game Node tier capture or interleaved instructions:u C/V/exact-null
qualification was completed, and no HD<=1% claim is earned.

Old CPU6860 fixtures were refused before execution because module/export and
HOST/importer compatibility changed. Genuinely fresh named Classic control A/C/R
verification passes the original300-batch/126-new-present window, all512MiB,
all7003 globals in all four instances, HOST/GPS/API/PNG, every META field's stated
rule, and12 actual Worker exits plus12 awaited joins. Actual wall-time/physical
identities are explicitly checked, never rewritten. This is a control snapshot
proof, not a C/V WARP or FP99/every-crossing proof. No fresh WARP was executed;
START/MARK/actualEND/FULL/GHASH and both games' full crossing proofs remain open.

At06:23:46 UTC, `native-followup-v1` hit its unchanged1700000000-byte disk guard
at1677893632 bytes during HD control A/C/R. The group closed SIGTERM, both EOFs,
no leaks; all23 tracked PIDs were subsequently absent. Partial HD files are
retained but unqualified, and the closed endpoint was not contacted again.
Earlier failed harness scopes remain failed. `fault-report-collision.json`
records an accidental overwrite of RTTIv2's detailed JSON; its original hash,
setup/stdout/closure survive, and a fresh exclusive-output RTTIv3 passes15 cuts.
No reconstructed report is substituted for the lost bytes.

`RECOVERY.md`, exact own patches, source/module pins, scope closures and storage
roundtrip proofs live in the run. Only own closed duplicate outputs were
losslessly encoded, with actual-file SHA/byte roundtrips before retirement;
original inputs/modules and recovery bases remain. Box ID/state/expiry/stop
receipt are null. Classic's earned perf-suite status remains `game-preparation`
at recipe SHA256 `42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`;
HD remains absent. Reachability is earned; two-game acceptance and CPU benefit
are still unproven.

Final custody review also finds a harness limitation: `scope.cjs` retries at
3500ms but does not enforce a global post-release3500ms cooldown. The final
focused unit scope admitted668ms after ROOT7088's recorded release. Exclusive
ALL3/floors/deadlines held, but fair-handoff compliance is not earned for that
scope. `handoff-custody-limitation.json` records it; no old receipt is rewritten.

## 2026-12-17 — CPU7148: two-game native checks, recorder setup failure

Run: `scratch/runs/spelunky-cpu-20261217T7148/`. The sole reachable CPU6984
CopyRecord continuation remains **unapplied and CPU-unqualified**. This is
Windows98 emulator compatibility/performance work; guest code, input and memory
observations establish emulator behavior. No CPU6948/V16 retry, second candidate
or generic CALL/RET, SEH or PIC change was attempted.

Strict initial pull succeeded while preserving peer WIP. Transferred inputs and
modules were checked against the sealed CPU6984 inventory; 238 media/bootstrap
pins were streamed and verified. Git source `a2d614fdfeb45241f252b7acfd2e44579db073b1`
includes canonical recorder `ed3a520eb`. Relevant compiler/WAT code matches the
candidate base. Run-local source loading excludes foreign WIP. The original
single CopyRecord fold and resolved470 `th_uop_enter` tail are unchanged.

Fresh native control/candidate A/C/R checks pass the original Classic
29400..29700/300 and HD214550..240550/26000 windows. Each game has 24 actual
Worker exits and 24 awaited joins across both arms, normal exit0, both EOFs and
no leaks. Comparisons cover complete512MiB and all7003 actual mutable/immutable
global cells across four Classic or three HD instances at START and actualEND,
restore/roundtrip snapshots, original work, GPS, PNG, META and HOST parts. Physical
shared-heap identities are checked through the complete original authority graph
bijection; their bytes are not asserted identical or rewritten. Actual A/C API
sequences are byte-equal C/V: Classic222600 bytes/6367 lines per sequence;
HD2571386 bytes/89660 lines. These are native snapshot/endpoint proofs, not
WARP, MARK, FULL/GHASH or every-game-crossing acceptance.

The missing SendMessage/vblank control now passes in scope: real x86
SendMessageA yield10 from a second actual WASM instance, production cooperative
routing, original CopyRecord WndProc, DirectDraw vblank park, two early reentries,
completion and both context restorations. C/V compare six full512MiB/raw-global
cuts and all178 actual import/export entry/return/throw events, reading every
memory byte and all7002 cells including99 FP globals in both instances. The
separate receiving control observes two positive live470 markers. This synthetic
caller integration does not establish complete game crossing coverage.

Ordinary Node24 automatic Liftoff/hot-TurboFan and forced V8/SM native disassembly
were collected using a synthetic original CopyRecord caller. Helper sizes are
9088→11776 (LF),13824→15424 (automatic TF),21056→22720 (forced V8) and5923→7537
(SM); only SM's frame grows96→112 bytes. These observations are not actual game
measured-tier or CPU results. The incremental queue has tested global
peer-release3500ms and sampled ALL3-free3500ms admission, finite21600s deadlines,
4500MiB/2100000000-byte floors (HD used2200000000 bytes) and continuous
2500MiB/1700000000-byte guards. Old6984's668ms handoff remains invalid.

The fresh Classic control recorder scope failed at08:03:02 UTC, exit1 with both
EOFs, no leaks and all tracked PIDs subsequently absent. Its inherited6860
command retained experimental `--replay-sync-exports=ranges-heavy`; the canonical
recorder rejects that mode at `tools/wasm-replay/record.js:104`. Hash/source
preflight missed this command-grammar incompatibility. No START, MARK or
actualEND observation was produced. `capture-failure-disposition.json` pins the
command, canonical source and original stderr. This is a setup failure, **not**
a semantic or measured performance negative. The scope was closed without retry;
dependent captures/replays and prepared v2 drivers were never launched.

The earlier observer unit's unsigned-word expectation failure is retained;
corrected signed-word and actual immutable-cell controls pass47 checks. An
initial unadmitted queue was administratively retired to replace its costly
whole-board reader, preserving its original deadline. CPU6984 failures, lost
report limits and permanently unqualified partialHD remain unchanged. Only own
closed duplicate outputs were losslessly archived after actual-new-file recovery
and SHA/byte checks; protected old inputs/modules and raw control recovery bases
remain. `RECOVERY.md` describes nested recovery dependencies.

No maintained code/checker/test patch was applied, and no new full build was
claimed. Full two-game WARP/FULL/GHASH/FP99/every-crossing qualification, actual
game Node tiers and quiet interleaved C/V/exact-byte-null timing remain missing.
No Boat box was created: ID/state/expiry/stop receipt are null. Classic's earned
perf-suite status remains historical `game-preparation`, recipe SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`;
HD remains absent. No CPU gain or HD<=1% regression claim is earned.

## 2026-12-17 — CPU7184: canonical controls, bounded capture stop

Run: `scratch/runs/spelunky-canonical-capture-cpu-20261217T7184/`. The sole CPU6984 CopyRecord-to-uop continuation remains **unapplied and eligible**. No semantic or measured CPU rejection was established.

CPU7148's failed attempt is preserved: its inherited experimental
`ranges-heavy` setting was rejected by the canonical recorder before START/SNAP.
A new driver removes inherited replay options and uses supported canonical
`sync=all, syncExports=all, syncImports=all`, without an alias, projection,
mask, reset, allocator guess or checker waiver. Before any original game,
Node24 actual-constructor oldRED/newGREEN, nested import/export memory changes,
missing-import/export negatives and unconsumed-region coverage negative/positive
controls passed. Existing export-ranges, retained-input, MARK-sync and
ROOT7088/ed3 service-clock MARK/END regressions also passed. These are harness
controls, not game equivalence.

The fresh original Classic control scope loaded the retained batch29400 snapshot.
Its complete512MiB SHA and all7003 actual raw globals in all4 instances at START
exactly match the inventory-authenticated7148 native START proof. The actual
original right-arrow event reached the guest input path. The declared CLI
2300-second limit then stopped the run at **batch29408**, before29700; the
recorder reports `window final batch 29700 never reached`. The scope closed
09:36:29 UTC, exit1/no signal/no supervisor cause/no leaks/BOTH_EOF. All8 actual
Workers exited and joined:4 fulfilled IPC termination promises and4 canonical
scanner joins. The partial recorder reports210 imports/108505 exports. Those
counts and its terminal FULL/GHASH values are stopped-scope evidence, not the
required original-window endpoint, crossing or timing acceptance. The named
terminal PNG is from29408. Original MARK and actualEND remain absent.

Admission held ALL3 with sampled-free3560ms and global-release7452ms,
5045.5MiB/2131791872B entry. Continuous minima were3386.3MiB/2037915648B,
with neither resource guard triggered. The outer2400-second bound was fixed
before launch and unchanged. Canonical source documents all/all as calibration
with full-memory scans at crossings; it also warns that blindly switching to
heavy can miss nested light-export consumers. No alternative policy was tried.
This is an actual bounded capture stop, not an emulator/candidate negative.

Source/input/module pins, raw START transfer, Worker events, closure and the
corrected summary are in `capture-stop-disposition-v2.json`. The first summary
and its wrong literal launcher token remain alongside the receipt-authenticated
metadata correction; no runtime was repeated. Earlier pre-runtime preparation
schema/path errors and their separate repairs also remain honest. All old
6860/6948/6984/7148 inputs, modules and recovery bases, and foreign WIP, remain.
`RECOVERY.md` retains the exact recipes; every runtime path here is spent and
closed. Partial output must not be replayed as an eligible original corpus.

Candidate/HD captures, complete WARP/FULL/GHASH/FP99/every-original-crossing
qualification, fresh focused caller/fault/history/SMC runs, actual game-trained
Node LF/hotTF and V8/SM review, and quiet interleaved C/V/exact-byte-null timing
were not launched. No maintained code/test change or full build is claimed.
Classic remains historical perf-suite `game-preparation`; HD remains absent.
No CPU gain or HD<=1% claim is earned. No Boat box: ID/state/expiry/stop receipt
are null. No deployment or DESKTOP_APPS change.

## 2026-12-17 — CPU7228: capture coverage prerequisite remains open

Run: `scratch/runs/spelunky-feasible-capture-cpu-20261217T7228/`. The same sole
reachable CPU6984 CopyRecord continuation remains **eligible and unapplied**.
This is Windows98 emulator CPU/input/memory work. No semantic or performance
counterexample to that candidate was found. No original game was run here.

Strict pull preceded investigation. All 210 retained CPU7184 inventory entries
and all 1,360 CPU6984/7148 entries authenticated. ROOT7208 source pins and
ROOT7216 closed-report pins also match. Reviewed recorder, host write/consume,
clock and render-arena owners match canonical producer Git `a2d614fdfeb45241f252b7acfd2e44579db073b1`.
Prior7148 native C/V A/C/R and controlled SendMessage/vblank evidence retains
its original scope; it is not WARP/every-crossing or measured-game-tier proof.
CPU7184 remains a closed partial29400..29408 capture, never a29700 endpoint.

Fresh authored512MiB controls establish concrete policy limits. Canonical
heavy exports with all imports miss a host write consumed by a nested LIGHT
export, including a retained typed-array alias and delegated host caller.
Canonical ranges with the guest-allocation map pass complete two-endpoint
mapping controls, but miss one-endpoint mappings, allocations retained before
the recording window, direct render-arena copies/reuse/overflow, and unknown
host writes. Each corresponding all/all full-memory control passes. An
explicit missing-import control rejects at the consuming Wasm result and its
full-sync counterpart passes. Existing export-ranges, retained-input,
MARK-sync and MARK-clock regressions also pass under Node24.

These are supported-policy coverage controls, not evidence that no possible
bounded configuration exists. The concrete missing proof is a complete export
write-set authority covering initial retained allocations, every instance's
transient/persistent arena backing and overflow/reuse, ring/clock aliases and
nested consumers, with full synchronization **before consumption** whenever
that authority is unknown. The existing allocation contract accepts only
`(i32)->i32` guest allocators plus both observed mapping endpoints; actual
`d3d_render_arena_alloc(size,persistent)` returns a linear-memory pointer and
its backing is obtained through internal Wasm calls. Adding its name to that
contract is rejected. Recorded written chunks are observations, not proof of
future write coverage. No arbitrary seed range or LIGHT trust was adopted.
The tested misses are documented conditional-policy limitations; no failing
canonical all/all case established a necessary generic recorder defect.

Recorder overhead was measured before gameplay using full512MiB authored
memory and a sample weighted by the authenticated **closed partial**7184
census:574 export calls/22 imports, retaining every observed function name.
The final sample reports all1195 scans/22055 scan-ms, heavy433/5432 and
ranges1195/741. Each policy closed four actual scanner Workers and awaited
their joins. These local instrumentation observations are neither game CPU
measurements nor full-window cost qualification; the faster policies still
lack the required complete write-coverage proof.

Own harness failures remain preserved: a fixture omitted `maxPages:8192`, and
an additional negative initially failed to consume its missing bytes before
MARK. Separate repaired callers and fresh output/process scopes passed;
recorder/replayer/hash checks were unchanged. Earlier overhead-only logs had
the same maximum-page declaration issue; final fresh samples declare8192 and
8MiB segments. No failed endpoint was reused or routine harness error treated
as candidate rejection.

Four finite ALL3 scopes closed1/0/1/0, each BOTH_EOF/noLeaks/no supervisor
termination cause. Original14:13:29Z admission cap,4500MiB/2100000000B entry,
2500MiB/1700000000B continuous floors, global and sampled3500ms handoff held.
No peer interruption, scope extension, guard lowering or evidence unlink.
No supported efficient configuration was selected without complete coverage;
the result is a bounded infrastructure blocker, not candidate noneligibility.
Fresh original Classic29400..29700 and HD214550..240550 qualification, actual
game LF/hotTF/native evidence and quiet C/V/exact-null gates remain unearned.
No maintained code/test change or full build is claimed. Classic stays
historical `game-preparation`; HD remains absent. Recovery/control recipes and
exact missing proof are retained in the run. Box ID/state/expiry/stop receipt
are null; protected modules, snapshots, recovery bases and peer WIP remain.

## 2026-12-17 — CPU7248: retained-original source/ABI reuse blocker

Run: `scratch/runs/spelunky-original-reuse-cpu-20261217T7248/`. SAME6984 remains
**eligible and unapplied**; no semantic or measured CPU rejection was earned.
This is Windows98 emulator CPU/memory compatibility/performance work only.
Strict pull preceded work; no workers were spawned, peer WIP was edited,
protected input was changed, or spent runtime endpoint was contacted.

The concrete final6860 lead was authenticated rather than confused with the
older top-level6860 module. All1,903 retained6984/7148/7184/7228 inventory
entries and final6860's result-pinned evidence authenticate. Independent
maintained grammar audits of the actual finalff8 control recordings pass
Classic29400..29700/300 (301marks,3,477,335exports,6,367imports,4instances)
and HD214550..240550/26000 (26,001marks,4,367,373exports,81,868imports,
3instances), complete original FULL/hash and actualEND at EOF. Original
source snapshots, host-only capsules, separate raw global/native records,
FP99 receipts and all8 actual producer Worker exits/awaited joins/BOTH_EOF
are pinned. This is authentication of earned6860 evidence, not fresh execution.

The named sibling SHA`b2b5733c5f21d95700fde466d2b34d8195676d179b5994c7a70957d677a719f8`
passes unchanged `Q.compatible` against6984 named control with sole8335.
Actual compiler facts identify8335 as `$gl_sw_lod_sample`; SAME6984 changes
14629, `$th_delphi_rtti`. Named sibling→candidate therefore changes8335+14629.
But original `command.json`, WASNAP META and WARP pin the **unnamed** raw
module SHA`11649e90405f0c425ab17327bc5cc9c1b7f18ce6e3ccbd99594d7702dfbe6b1f`
and exact recorded twin
SHA`36db6dd941a4166020d10cd1dfd9c3b53c989567e428eb32f87b6d4d6a24cb01`.
The named sibling has identical code but additional identity metadata; it is
not the recorded byte source and fails maintained snapshot source/schema checks.
Original baseline identity follows the existing byte-equality branch, never
`compatible(original,original)`.

Exact failed invariants are retained in `structural-gates-v2.json` and
`module-relationships-v2.json`. The maintained `loadInputs` prerequisite
`prepareModuleBytes(originalBase).equals(originalTwin)` is **false**:
current preparation adds1,852 actual immutable-cell read-only exports in section7.
Original twin has7,003 cells but exports only5,151 mutable cells. The maintained
read-only observation transform produces exactly the new prepared bytes; no
immutable aliases were removed. Actual original raw→6984 C/V refuses for missing
complete function/global identity names; direct twins refuse section7. Even
read-only-observed original→prepared C/V still refuses missing identities.
Across269 frozen original host paths, six current files differ: `host.js`,
`lib/apps.js`, `lib/byte-provider.js`, `lib/cli-recorder.js`,
`lib/snapshot/wasm-state.js`, `test/run.js`. This identifies concrete source,
ABI and host-contract blockers, not a successful loadInputs/qualification.
No new original, META remap, name insertion, index guess, hash/fingerprint
rewrite, expected-state alteration or Q exception was attempted.

The coordinator's H3-7200 lead was also implemented in fresh authored controls:
exact SHA-authenticated binary proof omits only memory-independent LIGHT
exports, all imports scan, every unproved export fully synchronizes512MiB
**before consumption**, including unknown/nested consumers. Six authored
controls pass: delegated retained alias, prewindow allocation, missing mapping
endpoint, arena transient/persistent reuse/overflow, unknown host write and a
deliberately rejected missing-import omission. Proof-unit positives/negatives
and four existing focused recorder suites pass. These controls do not establish
complete game lifetime coverage or a selective arena/clock write authority.

On the actual CLOSED PARTIAL7184 census, this proof omits only1,090 of108,505
exports;107,415 remain full-scanned, including71,786 `svc_flush` calls. The
full512MiB596-call weighted authored sample records all1,195scans/12,546scan-ms
versus conservative1,033/10,322; each sample joins all4 actual scanner Workers.
These are local recorder instrumentation observations, not game performance,
a whole-route fit estimate, or permission to spend another original. A useful
bounded producer still needs more efficient, source/owner-bound complete
consumer/writer authority for service-clock/render-arena/ring effects and
conservative unknown-before-consume fallback with nested/lifetime/overflow
controls. No unsupported ranges-heavy, pure-import trust or guessed arena
range was adopted. The7228 negatives remain intact.

Ordinary own caller errors remain oldRED: native HOST-only containers were
mistakenly read as META/GLOB; one H3 inventory lookup used a basename; a focused
command used `.js` for the historical `.cjs` mark-sync test. Fresh finite
scopes repair the callers, preserve original failed outputs and reuse no stale
endpoints. Preliminary read-only display/probe errors are described honestly
in `metadata-probe-errata.json` and `preparation.json`.

No new original/C/V game qualification, actual game LF/hotTF/native acceptance,
quiet interleaved C/V/exact-byte-null timing, gain or HD<=1% verdict was earned.
Prior7148's scoped178 outgoing SendMessageA/vblank proof remains historical;
source/state match to the authenticated6860 originals was not established.
Maintained code/tests and candidate remain unchanged, so no full build or
code adoption is claimed. Only these dated app notes are published. Classic
stays historical `game-preparation`; HD stays absent. Original14:13:29Z cap,
finite bounds, ALL3/floors and global+sampled3500ms handoff remain unchanged.
Evidence, caller repairs, cleanup and recovery recipes stay ignored; result.json
is written last. No quiet box: ID/state/expiry/stop receipt are null.

### Main Worker slice target in the tutorial cave (2026-12-16)

A muted isolated Playwright WebKit 26 run reached the tutorial cave with
Threads and Apple GPU. In the same stationary room, four windows per arm
counted 120–121 actual GM steps, alternating the stock 12 ms adaptive
main Worker target with an 18 ms diagnostic target. The stock median
was 29.79 GM steps/s (29.40–30.16), versus 29.86 (29.34–29.98) at 18 ms.
The longer target reduced the median from 1.89 to 1.46 Worker slices per
game step and reduced Worker round-trip overhead from 0.50 to 0.38 ms
per step. The median main Worker interval was roughly 17.6 ms per step in
both arms. All windows used `auto:pixels` and 6.86–7.76 one-minute load.
Across the eight windows, `get_screen_size` and `get_window_rect` together
charged 0.25 ms of main Worker RPC wait per GM step. No target change was
made. This is an idle-room cadence diagnostic, with no active gameplay,
high-load, real Safari, or CPU-replay qualification. Measurements and
the browser-only scheduler probe are in
`scratch/runs/20261216-spel-cadence/`.


### 2026-12-17 — CPU7280 binary memory effects and complete observer fallback

Windows98 emulator CPU/memory compatibility and recording work only. Evidence:
`scratch/runs/spelunky-bounded-clock-recorder-cpu-20261217T7280/`.
The SAME6984 reachable CopyRecord inside-uop continuation remains eligible and
unapplied. There is no candidate semantic or CPU rejection and no replacement.
Prior6984/7148/7184/7228/7248 inventories were authenticated before reuse;
ROOT7272 supplied a source lead, not binary authority. The7248 unnamed-original
preparation/export7/complete-name/six-host-source failures remain unchanged.

The maintained recorder now has a closed binary complete read+write proof.
It checks actual transitive direct callees/opcodes, module-defined immutable
initializer, atomic width/alignment/bounds and the actual imported Memory.
The production svc_flush closure has scalar global arithmetic/updates and one
aligned64-bit atomic RMW at the compiler SERVICE_CLOCK, with no imported callee.
Unknown instructions/imports/indirect calls/mutable bases/nesting/probes use full
synchronization. Only recorder-owned compilation from private exact bytes gets
bounded authority; same-byte external Modules do not. Import accessors resolve
once into the actual engine bindings. The native Memory buffer getter avoids
an overridable .buffer spoof. Numeric argument/result conversion now matches
native ToNumber/ToBigInt, runs once and publishes its JS effects in order.

A required counterexample changed the observation contract: actual2 C/V each
had344 full-state crossing events with different full-all vs bounded chains,
despite identical MARKs/END. A retained outside host alias is pending before
svc_flush; its binary footprint cannot publish that byte for a full-state
observer. Complete mode therefore defaults to full-memory synchronization at
EVERY crossing. This is the sound fallback for unknown complete host writes.
Explicit MARK-only observation can use the binary footprint, and its crossing
chain mismatch is a retained negative; it cannot qualify a whole original.
Every observed MARK drains pending writes. No canonical comparator was weakened.

The authored full512 matrix covers aliases, middleMARK, nested/import/MIDI,
throw and coercion paths, ring consumer atomics, arena lifetime/overflow/reuse,
wrong module, mutable base, extra opcode and binding/native-buffer authority.
Deliberate missing-sync/incorrect-footprint controls reject. Numeric controls
compare112 native outcomes and8 exactly-once conversions. Actual scanner Workers
exit AND are awaited. Authenticated7228 controls were reauthored on this recorder
and compared with fresh full-all. Old preguest caller failures, coercion rows,
resourceguard v5 closure and its old endpoints remain retained with errata.

Current authored production C/V all+complete-mode acceptance uses four actual
instances, the active service-clock facade, real ring consumer and actual
transient/persistent arenas, overflow, reuse and retirement. It compares native
and replay full512/all7003 raw cells at all344 actual crossing events, alongside
the unchanged maintained crossing comparator and flat512MiB SHA at three MARKs.
All four arms agree, with four actual scanner exits/awaited joins per recording.
These are production-module fixtures, not the requested game originals. The
ordinary snapshot preparation (standard run-depth global/wrapper plus exported
globals) is separately fingerprinted and is never called original identity or used to repair an old META/export/source gate.

The closed7184-weighted full512 census still needs full scans at every observed
crossing in complete mode. MARK-only scan reduction cannot demonstrate feasible
full-state original capture. No new Classic300/HD26000 original was admitted;
the exact routes and ORIGINAL absence of snapshot-retranslate remain pinned.
Authenticated7148 native C/V A/C/R and scoped178 SendMessageA/vblank proofs stay
historical. Current whole-original START/MARK/actualEND, FP99/raw80 EVERY actual
crossing, complete HOST/API/GPS/PNG/work, actual-game Node24 LF/hotTF and V8/SM
native disassembly, and quiet interleaved C/V/exact-null gates remain unearned.
No fold adoption, game CPU/FPS claim, NaN waiver, reset, forced-tier substitute,
perf-suite promotion, DESKTOP_APPS change or deployment. Box ID/state/expiry/
stop receipt are null. Generic recorder/tests and these dated notes are the
publication scope; Node24 focused regressions and locked full build are required.
Original14:13:29Z cap, finite ALL3 phases, resource floors and global plus sampled
3500ms handoff remain unchanged. Recovery/corpus recipe and result.json LAST
are retained in the run.

### 2026-12-17 — CPU7304 private-page observer; actual shared route still blocked

Windows98 emulator compatibility/performance work only. Evidence and recovery:
`scratch/runs/spelunky-complete-writer-cpu-20261217T7304/`. SAME6984 remains the
only eligible candidate, unapplied; no semantic or CPU rejection is earned.

The recorder has an optional Linux native page observer bound by N-API to the
actual private/unshared Memory backing store, after an exact full baseline.
It compares the union of every soft-dirty chunk at every crossing; it never
consumes dirty hints or trusts writer ranges. New baselines invalidate earlier
epochs before resetting process-wide bits. A process-unique abstract socket
refuses another physical native-library copy. Missing support, changed bindings,
invalidated epochs and shared memories retain full scans before consumption.
The normal recorder has no native dependency or runtime compiler invocation.

The discovered unit test and identical512MiB fixture compare exact WARP bytes,
the unchanged complete crossing observer, FULL and GHASH over every byte, two
instances and raw floating globals. Retained/late aliases, Buffer/DataView,
kernel copies, coercions, nested imports, throws, reused ranges, overlapping
observers and growth are covered. The fresh MARK-only negative retains equal
endpoints but different crossing state. Shared scanner Workers actually exit
and are awaited. These authored fixtures are not the games/all7003 acceptance.

A native counterexample changes shared bytes through a second mapping while
the primary mapping's PTE stays clean. Primary-PTE tracking therefore supplies
no complete shared writer/mapping authority. Both authenticated actual6984
modules require shared Memory, and production Host creates shared memory even
in cooperative mode. This implementation deliberately cannot accelerate their
crossings. Whole-original feasibility remains NOT ESTABLISHED; private fixture
scan reduction is not a fit claim. No Classic300 or HD26000 original was admitted.

The first lifecycle assertion failure and its causal epoch repair are retained
in fresh finite scopes. An unrelated untracked scanner-READY test also fails
against canonical Git recorder source; its failure/control are retained without
editing that test. The maintained focused regressions and Node24 locked build
are the publication checks; their actual receipts live in this run.

Historical7148 native A/C/R endpoint and178 SendMessageA/vblank proofs and the
synthetic native-tier disassembly bytes were authenticated, not promoted into
new original acceptance. Old6860 identities,7184 partial capture, failed scopes,
7280 crossing counterexample and recovery bases remain unchanged. Exact original
arguments/clocks/source identities and absence of snapshot-retranslate remain
pinned. Complete shared authority/whole-window fit, original START/every MARK/
actual END, full512/all7003 every instance, FP99/raw80 every crossing, native
HOST/API/GPS/PNG/work/Worker joins, caller/fault/history/SMC/source/tier gates,
actual-game Node24 LF/hotTF and V8/SM, and quiet interleaved C/V/exact-null CPU
gates ALL remain OPEN. No gain, adoption, perf-suite promotion or deployment.
Box ID/state/expiry/stop receipt are null. Original14:13:29Z admission cap,
ALL3/floors/global+sampled3500ms remain unchanged; result.json is written LAST.

### 2026-12-17 — actual shared Host journal prototype (SPELUNKY-CPU7384)

Evidence: `scratch/runs/spelunky-shared-journal-cpu-20261217T7384/`.
This bounded prototype instruments the actual batch-clock, GPU consumer,
generated GPU consumer and ring-fixture source, bound to the real shared
WebAssembly.Memory and native view/method identities. It records 312 writes
in each C/V journal arm. Unknown callbacks, operations and retained external
aliases keep full synchronization BEFORE consumption; source hashes and
observed writes confer no closed-producer authority.

All four production-module comparisons (C/V, baseline/journal) pass strict
FULL plus additive GHASH and independent full512/all7003 raw globals across
four actual instances, FP99/raw80 and all384 observed crossings. Actual arena
reuse/overflow/retirement, rings and clock are exercised. The deliberately
unsafe pending-outside arm passes FULL/GHASH but fails the independent
384-crossing chain, preserving the old-RED/new-GREEN boundary. These are
production-module fixtures, not Classic/HD original-window qualification.
Coercion, property evaluation, exceptions and reentrancy have native versus
instrumented focused controls. Initial caller/observer/source-grammar failures
and their repairs are retained rather than promoted into candidate failures.
An optional offline independent raw-MARK negative comparison was cancelled
while still awaiting resource admission; that additional check is UNEARNED.

Every journal plan still falls back (172/172); all arms perform348 scans,
so zero scans are saved. The authenticated historical full-route census and
local shared-fixture instrumentation give only a planning estimate, not final
CPU timing or proof of fit. Whole-route fit is NOT ESTABLISHED. The useful
unsuccessful mechanism remains run-local; no maintained recorder, producer
or fold change is adopted. SAME6984 remains eligible/unapplied.

No new original, native-tier measurement, quiet benchmark or deployment was
admitted. Unchanged Classic300/HD26000 identities/args/clocks, original
START/every MARK/actual END, all-instance/raw-global/FP/every-crossing,
HOST/API/GPS/PNG/work/Worker joins, caller/fault/history/SMC/source/tier,
actual-game Node24 LF/hotTF and measured V8/SM, and quiet interleaved C/V/
exact-null CPU gates all remain OPEN. Prior7332/7352/7372 scopes remain
readonly; no retired probe or private-memory detour was used. The14:13:29Z
admission cap, ALL3 resource floors and global+sampled3500ms handoff remain
unchanged. Box ID/state/expiry/stop receipt are null.

### 2026-12-17 — birth-bound shared authority prototype (SPELUNKY-CPU7416)

Evidence: `scratch/runs/spelunky-shared-authority-cpu-20261217T7416/`.
The new run-local implementation constructs shared512 memory before producers
exist. Realm-created production clock/GPU/ring code receives CPU capabilities;
the external controller accepts and returns scalar values only. Actual writer
Workers must attest the same backing address/extent and reach an acknowledged
quiescent state. Creation, retirement, failed/unjoined Workers and changed
native memory generations force full synchronization before consumption.
Native page observations accumulate across consumers; an observation does not
revoke existing aliases. The maintained observer's SAB refusal is unchanged.

Node24 native-versus-realm evaluation controls pass, including the actual
clock/GPU/ring producer bodies. The first heavy phase failed before memory
construction because --expose-gc installed a nonconfigurable gc function;
that closed scope is retained. A fresh semantics control explicitly revokes
its writable function value before producers exist and passes with the actual
Node24 executable/version recorded. The prior7384 result's Node20 sealing
field versus its pinned Node24 job remains a recorded discrepancy.

The later actual initialization scope refused a missing beep lifecycle import.
A fresh version executes the original audio host and relative project sources
inside the realm; its small-memory lifecycle control passes without native
capabilities. The next actual run initializes all four production instances
then refuses its writer helper's two WATX implicit runtime globals before
binding. A fresh WATX runtimeBuiltins:false helper validates with zero globals,
but its ordinary ALL3 admission expires at14:37:30Z without a child.
Dependent negative/summary queues are cancelled unadmitted and drained.
The expected old-RED comparison, complete shared C/V correctness and genuine
scan savings remain UNEARNED. Scanner exit/join receipts are retained; the
failed writer's individual exit receipt was not persisted, so its lifecycle
acceptance is also UNEARNED despite the awaited close implementation.

Whole-route authority is NOT ESTABLISHED: the ordinary CLI exposes memory
through ctx._memory, host getMemory callbacks and GuestThreadHost/Worker data.
Those recipients can retain raw aliases outside this new construction domain;
their mapping creation, reuse and writer lifetime are not attested by it.
Passing them through this prototype would break the closed-authority premise.
Unknown coverage must therefore retain full synchronization. A restricted
fixture cannot establish authority for that existing host/Worker contract.

SAME6984 source/history and7148/178 SendMessage proof were authenticated before
reuse; the candidate remains eligible/unapplied. The14:13:29Z original admission
cap passed with zero new originals. All unchanged Classic300/HD26000 original
MARK/END/FULL/GHASH, HOST/API/GPS/PNG/work/raw-global/FP99/raw80, actual-game
Node24 LF/hotTF, measured V8/SM lowering, and quiet interleaved C/V/exact-byte-null
CPU/gain/HD-regression gates remain OPEN. No maintained code, tracked test or
CPU optimization is adopted; no full-build claim, old7332 probe replay,
second CPU lever, benchmark box or deployment. Box fields are null.


### 2026-12-17 — actual helper and shared fixture, ordinary authority still open (SPELUNKY-CPU7444)

Evidence: `scratch/runs/spelunky-authority-integration-cpu-20261217T7444/`.
Fresh scopes preserve the sealed7416 failures and expired queues. Worker
error/exit listeners now attach before bind/await; created/error/exit and the
separate awaited join are appended and fsynced. Fresh1's actual failed writer
exit1/join and four scanner joins survive its pre-bind error. Earlier missing
joins are not reconstructed from supervisor closure.

Node24 makes Wasm SAB wrappers non-extensible, so direct prototype replacement
fails. A privileged V8 helper now creates the realm-local JS wrapper around
the SAME BackingStore, without a new mapping, copy or memory.grow. Its small
control proves shared writes, microtask drain, stable parent buffer and actual
join. The failed grow-zero/first-getter alternatives remain retained; two
failed small wrapper probes lack awaited-join receipts and remain unqualified.
A fresh intentional post-wrapper failure persists exit1 plus awaited join.
Fresh4 hit the unchanged15000ms evaluation cap; fresh5 retains the same cap
and operations but evaluates the synchronous fixture one instance at a time.

All four production-module arms (C/V x full/selective sync) pass strict FULL,
additive GHASH, full512/all7003 raw globals across four instances, FP99/raw
images and all400 crossing observations. Each arm retains two actual writer
exits0/awaited joins and four scanner joins. Every writer uses the corrected
WATX runtimeBuiltins:false helper, parsed0globals, SHA425e06067e933cfb8c9d65490a940efa9d193a82ea3b95644247434d7b708aca.
The marks-only negative passes FULL/GHASH but fails the independent400-crossing
chain, preserving the old-RED boundary. Each selective arm avoids356 full-range
scans in364 queries; eight transitions retain full synchronization. Selected
64KiB chunks total339874 (C) and239634 (V), plus65536 fallback chunks per arm,
versus2981888 for all364 full scans.
These are actual fixture scan counts, not CPU measurements or original games.

Whole-route authority and fit remain NOT ESTABLISHED. Ordinary test/run.js
ctx._memory, h.memory/getMemory, Host and guest Worker constructors still
retain raw aliases outside this construction domain. A closed-loader probe
of the actual60 source bodies refuses an uncovered asynchronous import in
GuestThreadHost; the Host-only probe reaches an uncovered TextDecoder bridge.
These are integration probes, not evidence that Spelunky executes a Drakan
diagnostic. Actual native callback/data bridges, ordinary context creation,
Worker mapping generations/quiescence and retirement remain unimplemented.
No raw-memory broker, source-hash authority, caller opt-in or SAB-guard removal
was adopted; unknown coverage must full-sync BEFORE consumption.

SAME6984 remains authenticated/eligible/unapplied. New unchanged Classic300
and HD26000 windows, actual-game Node24/V8/SM native tiers, and quiet complete
interleaved C/V/exact-byte-null instruction, spread, gain and HD regression
gates remain OPEN. No maintained code, tracked regression-suite addition,
full-build claim, second CPU lever, benchmark box or deployment. Box
ID/state/expiry/stop receipt are null; parent stays OPEN.

The separate actual production unknown/generation/failed-Worker negative phase
expired unadmitted at15:04:47Z: disk samples were below the unchanged2100000000B
entry floor. It created no program child; those negatives remain UNEARNED.
The small actual alias and failed-Worker lifecycle controls passed separately.
All admitted fresh5 supervisor/pipe closure receipts are retained; unadmitted
queues have actual launcher exits but no separate per-pipe EOF receipt.

### 2026-12-17 — ordinary Worker birth/join integration remains WIP (SPELUNKY-CPU7492)

Evidence: `scratch/runs/spelunky-host-authority-cpu-20261217T7492/`.
This changes the ordinary production `GuestThreadHost`/`WorkerLink` path,
not the isolated7444 production-module fixture. A link caches one startup
before observer/broker callbacks can reenter. Physical Node error/exit
listeners attach before registration/init; error, exit and separately awaited
join remain distinct. Both termination paths await the physical exit. A
constructor that creates no Worker reports neither an exit nor a join.
Retiring links stay in the observation inventory and block attachment.
Memory/Module/Worker identity substitution rejects attachment and new
commands; weak-keyed birth tokens retain no extra memory/module alias. These
tokens are identity checks, not complete mapping or producer authority.

Ten new cases use actual ordinary constructors and physical Node Workers:
failed/missing birth, constructor refusal, init clone failure, repeated start,
retiring visibility, rejected attachment, changed generation before init and
before command/attachment, and failed termination retaining its pinned owner.
The original baseline has three causal failures (missing lifecycle twice and
duplicate startup); its fourth case used undersized protocol memory and is
NOT valid old-RED evidence. Both initial test processes were explicitly
closed130; corrected/new test scopes are separate. Seven focused lifecycle
files pass under physical Node24; the existing small page-observer regression
passes with shared-memory full fallback and unknown aliases still visible.
No old7444 failure, missing join or expired queue was retried or relabeled.

The production integration is INCOMPLETE and UNCOMMITTED. CLI ctx._memory,
h.memory/wh.memory/getMemory, Host raw views/native callbacks, async module
transport and closed ordinary Worker bootstrap still need construction-time
authority. No wrapper or identity token revokes an existing raw alias.
The recorder/SAB guard is unchanged; unknown coverage retains full scans.
Whole-route fit, Classic300/HD26000 exact originals, actual-game native V8/SM,
quiet complete C/V/exact-byte-null instruction/null/spread/gain/no-regression
gates remain OPEN. Disk observations are below2100000000B original entry,
above the owner floor; no original queue or benchmark allocation was made.
SAME6984 remains unapplied; no second CPU lever, adoption, deployment or box.
Box ID/state/expiry/stop receipt are null. See the run result for the physical
flock build receipt and exact remaining work; no partial integration commit.

### 2026-12-17 — native callbacks and actual async Worker transport refusal (SPELUNKY-CPU7516)

Evidence: `scratch/runs/spelunky-native-authority-cpu-20261217T7516/`.
Strict pull was already current. All six released7492 source hashes and its
sealed inventory authenticate; ten constructor cases/seven old tests are
historical passes, with initial failed scopes/missing joins preserved.

New UNCOMMITTED recording-boundary WIP loads actual CommonJS bodies through
same-context asynchronous modules, copies offset guest views before native
TextDecoder calls, and keeps native timer callback functions/arguments/views
inside the realm through delivery, cancellation (including already queued
callbacks), exceptions and retirement. Actual ordinary createHostImports and
draw_text now pass the former missing-TextDecoder boundary. A separate bounded
old-loader control retains its actual TextDecoder and async-import failures.
This is emulator recording work, not a general security sandbox.

Actual async import of GuestThreadHost succeeds and its ordinary constructor
and WorkerLink.start create a physical Node Worker. Init then REFUSES the raw
buffer/view/Memory/Module transport before postMessage. Close records physical
exit and a separate awaited join, cancels remaining native callbacks and leaves
no queued deliveries. This is a causal negative, not complete bootstrap or
writer authority. The ordinary init includes nativeHeapContext SAB and guest
Memory/Module; child realm construction, same-backing wrappers, real init and
producer registration/generation/quiescence/retirement still need integration.
The helper is not wired into test/run.js or host.js. Their existing raw aliases
remain outside it; source/module hashes and new wrappers do not revoke them.

A NEW actual fs.read retains an ordinary raw Buffer across an await and later
DataView creation. Unchanged shared-memory recorder fallback gives exact log
bytes and complete crossing equality with all-sync BEFORE a getter consumes
state. Its marks-only old-RED negative differs at the crossing despite equal
FULL/GHASH endpoints. This directly tests native alias lifetime; neither the
successful7444 fixture nor7492 births substitute for it.

All ten focused discovered-unit files pass under physical Node24, including
both new tests, seven inherited lifecycle tests and page observer. Physical
Node24 flock build passes. Initial native-v1 lacks a performance clock bridge;
v2 has an invalid test return-shape access; v3 caught a real post-close queued
exit delivery. Those failures stay retained; v4/v5 are separate corrected
scopes. Only corrected scopes retain explicit physical join receipts.

Whole Classic/HD route fit remains FALSE. SAME6984 source/history/module and
historical original proofs reauthenticate but earn no new acceptance. Original
Classic300/HD26000, actual-game V8/SM native tiers and quiet complete
C/V/exact-byte-null instruction/null/spread/gain/HD regression gates stay OPEN.
No original/benchmark run or allocation; disk remains below the unchanged
2.1GB original entry, and Sam7508's 448MiB reservation is preserved. No second
CPU lever, game-state edits, adoption, partial production commit or deployment.
Inherited and new WIP is persistent and released. Box ID/state/expiry/stop
receipt are null.

## Owner closeout, 2026-12-20

The later [CPU7992 bounded attempt](spelunky-named-gameplay-cpu-7992-20261218.md) did not establish a real-game fixed-work gain. The owner has stopped further fold qualification and custody tooling. P0 review leaves the associated source/tooling proposals uncommitted; passing component tests do not supply the missing game acceptance. These older preparation logs are historical, not authorization to reopen the attempt.

## 2026-12-22 — hardware cadence and supersound µop eviction policy

Evidence: `scratch/runs/20261222-spel-speed/`. Baseline source `0a8868ec9`,
Wasm SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Chrome 159.0.8154.113 on the M1 actually used ANGLE's Apple Metal renderer,
with the main guest and renderer Workers, muted browser audio, normal clock
and Auto slice selection. The route enters START, verifies the tutorial HUD,
then holds alternating directions, jumps and whips. Three approximately
eight-second unprofiled windows per run count completed GM steps at the
existing `0x53ea3a` marker. CDP `SystemInfo.getProcessInfo` deltas sum CPU
seconds across the owned Chrome processes, including the GPU process.

| Unchanged baseline run | Steps / seconds | Steps/s | Presents/s | Chrome CPU ms/step |
|---|---:|---:|---:|---:|
| `chrome-isolated2` | 486 / 26.485 | 18.35 | 35.42 | 81.21 |
| `chrome-profile` | 706 / 24.515 | 28.80 | 57.11 | 60.30 |

The Mac's load was unusually high (one-minute load roughly 220–222 and
117–119 in the respective windows). These are distinct observations of the
same build. In the first run the main Worker occupied 50.3 ms/step, in the
second 28.9 ms/step. Both report zero graphics drain waits, under 0.5 ms/step
of synchronous RPC wait, and bitmap transport. A separate 350-step sample
in the second run measured 29.66 steps/s with five CPU profiles. The main
guest Worker was 75.2% sampled Wasm, including 31.9% `$uop_fast`; the render
Worker was 87.6% idle. The music Worker was 16.9% Wasm, including 7.6%
`$uop_fast` and 3.1% `$th_fpu_mem_ro`. Sampled waiting and slice occupancy
are elapsed time rather than CPU consumption.

The owner moved CPU-only work to Boat. The local headless attempt timed out
before gameplay at batch 25129. Boat built the identical module and saved
`~/wt-mac/spelspeed/build/spelspeed-gameplay.wasnap` at batch 28400 on the
historical rtd route, using `--branch-clock --batch-size=100000
--d3d9-gps=null`. The 14.0 MiB snapshot SHA-256 is
`d3e7a023592b8f8c52241ee6163e2b25ae5467803c2606274b2d836b39634eb8`.
The Node 20.20.2 CPU profile from it (`boat-ab/gameplay.cpuprofile`,
`cpuprof-top --window=5000:`) shows `$uop_fast` (24.0%),
`$th_fpu_mem_ro` (9.7%) and `$uc_form_loop` (3.9%) as the leading self-time
functions. This window includes part of the cold retranslation and final
hash work. All fixed-work CPU comparisons were on Boat, one run at a time.

The existing XLDOP option (`--uop-opt=0x6e6ffdb7`) preserved guest hash and
work but increased median CPU from 8.753 to 9.298 seconds in batches
28500..28700, so it is still off. The existing eviction strike policy
(`docs/uop-tier-design.md` §50) is a better lever. The music Worker exceeds
its 116 KiB µop code arena, and the 2048-eviction default delays the point
at which repeatedly unpaid compilations are retired. Three interleaved
repetitions per policy, with 300 warmup batches and the same 300-batch
measured window 28700..29000, start from the one snapshot with
`--snapshot-retranslate`.

| Eviction strikes / minimum blocks / regime | User + system CPU median (range), seconds | Music Worker total installs at endpoint |
|---|---:|---:|
| 2 / 4096 / 2048 (control) | 12.712 (11.005–12.966) | 4521 |
| 2 / 4096 / 64 | 11.757 (10.071–12.297) | 2491 |
| 1 / 4096 / 64 | 11.707 (10.873–13.553) | 2438 |

The two-strike candidate reduces median CPU 7.5%; all three paired rounds
are faster. The one-strike candidate has a wider spread. Each window has
115180698 main guest blocks, 128 D3D9 presents, and 28460 draws, and the
full continuations agree on 6840135 API calls. The CLI `guest-hash` differs
because its existing exclusion list omits `UOP_HOT`. A complete endpoint
snapshot byte diff (`boat-strike-diff/diff.txt`) accounts for every changed
page in explicitly named translation regions, including the hotness entry
counter table. All host-part digests, including audio and GPS, agree. No
hash mask or game state was modified. The separate snapshot verifier uses
the existing translation-region inventory, which already includes `UOP_HOT`.

Spelunky Classic now supplies `uopGate.strikeRegime = 64`. Main and spawned
guest instances use the same existing `set_uop_strike_regime` setter.
The explicit CLI `--uop-evict-strikes` option takes precedence, and
`--no-app-uop-gate` / `?no-app-uop-gate` restores the module defaults.
The global default for other apps stays at 2048. No CopyRecord fold work
was reopened. The Wasm binary is unchanged by this runtime policy.

Native captures for the identical Wasm module are in `boat-strikes/`
(`OBJDUMP=/usr/bin/objdump node tools/wasm-native.js --engine=v8|sm
--func=... --limit=10000`). V8 15.7.57 TurboFan and SpiderMonkey C158.0 Ion
on x86-64 compile `$uop_fast` to 26688 and 27606 bytes, and `$uop_strike`
to 192 and 154 bytes, respectively. The policy changes the runtime gate,
not the native loop or eviction code; both arms execute the same native
function bodies. Earlier Mac ARM64 captures of that same binary are in
`uop-fast-v8-full.txt` and `uop-fast-sm-full.txt` (V8 15.4.49 and SM C155.0).

The integrated Boat validation (`boat-final`) restores the same snapshot
with the registry default and with the explicit `2:4096:2048` override.
All three instances report the requested regime in each arm. Both report
the existing snapshot verifier's guest hash `b1ea5ea4e18895f8`, identical
host-part digests and 10149 identical guest-caused import crossings. The
Node 20 locked build passes with the same shipped module hash. The
snapshot-translation-flags test passed 7/7 arms on Solitaire; its default
Boids media is absent on Boat. The other focused tests and their receipts
are retained in `boat-final/tests.txt` and the final unit-test rerun.

The real-GPU Chrome follow-up used the same browser route and module with
the final registry setting, first disabling the app gate for the control.
The harness checked `xlat_policy_get(46)` in the main guest Worker, both
spawned guest Workers and the page's instance before measuring gameplay.

| Paired Chrome run | Steps / seconds | Steps/s | Presents/s | Chrome CPU ms/step |
|---|---:|---:|---:|---:|
| `chrome-after-control` (2048) | 702 / 24.066 | 29.17 | 58.84 | 57.10 |
| `chrome-after-candidate` (64) | 696 / 24.030 | 28.96 | 58.26 | 53.71 |

The candidate uses 5.9% less measured total Chrome CPU per game step in this
pair, with 129–134 one-minute load against the control's 145–148. The CPU
observation agrees directionally with the fixed-work Boat result, but there
is no demonstrated increase in game-step cadence. Both arms complete about
96–97% of the 30-step target under these overloaded conditions. The
candidate's main guest slice occupancy is 29.57 ms/step and its inter-slice
gap is 4.62 ms/step, with zero GPU drain wait. Reaching sustained 30 steps/s
requires roughly another millisecond per step in these windows, or lower
host contention; optimizing the already nonblocking GPU transport would
not address the measured main-worker limit. The publish hold remains in
place pending sustained full-speed evidence.

## 2026-12-25 — first generated Mines, fixed work on Boat

At 762b17561, the frozen Classic route in
`scratch/runs/20261225-spel-worlds/` completed the tutorial through
ordinary movement, whip, rope and bomb controls. The journal image at
39285 reads TUTORIAL CAVE COMPLETED. The next cave at batch 47158 shows
four hearts, four bombs, four ropes and $0, a ladder, snakes, spikes and
push blocks. The earlier repeated walk under the tutorial HUD is a
different workload. The graphics journal can lose surface contents at
rebase. Its latest present was reconstructed offline only for navigation.

Use `proof/svgame.wasnap`, SHA-256
`461a9a3fc7febd9945e058bf0a87c8007daae692765a859a90bfb64a5ca269af`,
and the exact options and movement schedule in `proof/clean.sh`. The
machine used Node 24.18.1, the registered Classic files and msvcrt.dll,
null D3D9, branch clock, 100000 blocks per batch and a 1024x768 desktop.
The plain [47159,47459) interval took 15.532 seconds of process CPU in
one shared-host observation. The V8 profile and plain restore agreed on
54 presents, 10029 draws, 98051388 blocks, and at 47461 guest hash
`24abfb6ac44a8664`, 2802687 crossings, their digest and all host parts.
An earlier pair verified at the timing endpoint and included verification
overhead. Use the clean runs only.

The sampled self shares include 17.7% in nativeInputPumpIdle, 4.8% in
input_pump_idle, 20.1% in $uop_fast and 9.5% in $th_fpu_mem_ro. Test
whether the repeated empty input scan is needed before changing the
interpreter. Preserve first-window initialization and actual native
pointer arrivals, including ownership and generation checks. These are
diagnostic samples from a shared box. No speedup or browser cadence claim.

Mac arm64 replay of that Boat save (scratch/runs/20261225-spel-mac)
matched the plain and V8 runs on both hosts, including memory hash,
guest hash, crossing count and digest, host parts and all three work
counts. Mac plain CPU was 27.434 s under heavy load. Mac V8 self shares
were 16.7% nativeInputPumpIdle, 4.7% input_pump_idle, 20.0% $uop_fast
and 9.7% $th_fpu_mem_ro. Measure the actual Mines worker in Chrome
before changing polling, since lib/guest-rpc.js already coalesces polls.

### Second Mines floor and transition into Level 3

Boat run `20261225-spel-worlds` continued through the Level 1 scoreboard
and a second generated cave with the Snake Pit message. The second
paired replay used `proof/svminesB.wasnap` at batch 70580 and measured
[70581,70881). Plain CPU was 13.807 s for 112,319,422 guest blocks,
60 presents and 12,741 draws. The plain and profiled replay agreed at
70883 on guest hash de8518122050af34, 3,103,655 crossings, their digest
and host parts. Input polling contributed 21.4% of self samples and
`$uop_fast` 20.8%. Both caves use the headless null D3D9 executor.

The in-game Level 2 completion screen at 89869 showed $4200 total
and 1:05 cumulative time. To reproduce the stall below, restore
`proof/svstallB.wasnap` with `--trace-api=Sleep`. EIP 0x865df7 is
the return address. Thread 0xe1004 was waiting at 107366. After the
fix, thread 0xe1005 replaced it and movement and jump controls worked
on Level 3. Resume from `proof/svCentry.wasnap` per the run README.
Later worlds and a complete playthrough remain unverified.

### Mines input polling and the floor 2 transition (2026-12-25)

The saved svgame renderer had 22 windows, only two visible. Waiting for
every hidden window to initialize prevents an empty-poll shortcut. The
cooperative path checks visible windows and invalidates on reveal. With
the saved visibility and pump flags in a synthetic 50,000-peek test, the
queue, token and idle imports each fell to one per synchronous slice.
See scratch/runs/20261225-input-wake. Browser Worker FPS remains unmeasured.

A separate Level 2 exit stall survived without a restore. The guest slept
for 10 ms and the next cooperative turn crossed the service clock's 31-bit
wrap. The recorded deadline 2147463833 then looked far in the future.
Comparing elapsed service time from the start of Sleep restored progress.
Boat replayed svBclear with X down/up at 89870/90040 and 91642/91782.
Compare b52.png with svCentry.png at batch 93483 under
scratch/runs/20261225-spel-worlds. The latter reached floor 3 using the
isolated scheduler patch and original module. Use that module with those
savepoints, since snapshots pin their Wasm hash.

### 2026-12-25 | Worker polling on two generated Mines floors

Scratch run 20261225-worker-poll used two separate Chrome 159 Threads
sessions on the M1. Both entered START from the title after a tutorial
death. The generated Mines 1-1 layouts averaged 17.99 and 12.77 GM steps/s
on the loaded Mac. Both used the same build. Cave B retired 1.20M guest
blocks per step against 623k on A. It had 447 JS input checks over 408
steps and zero duplicate idle acknowledgements. Neither cave entered
the new repeated-poll mode during its measured windows. The shortcut
is exercised in startup and synthetic loops. The large CLI empty-pump
share does not transfer to these gameplay windows. Profile the busier
map by guest blocks per logical step before pursuing further input work.

### 2026-12-25 | Generated Mines in Playwright WebKit 26 and separate CLI replays

Scratch 20261225-mines-cpu, visible Apple GPU Threads. Four Mines 1-1
windows (idle, jump/whip twice, idle) saw 352 JS checks and 320 idle
reports over 307 GM steps. Zero consecutive duplicates in a batch and
zero quiet activations, after 534 before measurement. Safari.app remains
untested. The main guest Worker retired 987k of 1.179M blocks/step.
host.js also adds lastWorkerSliceBlocks to the HUD. The loaded Mac ran
9.52 steps/s alongside profiling, unsuitable for browser comparisons.

Separate old-module CLI snapshots svgame and svminesB matched their
respective Boat call digests, snapshot parts, draw, present and block
counts. Hashes and globals differed with histograms enabled. T0
PeekMessage returns at 0x470d89 averaged 17,130 and 17,031 per present.
Overall retired blocks per present rose only 3.1% between those layouts.
The largest positive 256-byte dispatch delta was in Delphi string
helpers at 0x405900 (+816 entries/present). System.Move and _CopyRecord
also increased (+204 and +189). Dispatch entries omit internal uop work.
These rooms did not reproduce the Chrome spread. Capture the same busy
browser room with main Worker guest counters before targeting a helper.

### 2026-12-25 | Chrome main Worker, two generated Mines 1-1 layouts

See scratch/runs/20261225-mines-main/REPORT.md. Snake Pit to second
layout, main blocks per GM step rose from 482k to 863k. Three uop
programs (0x406e16, 0x4ad973, 0x4ad7bd) rose from zero to 267k
blocks/step, about 70% of that increase. The jump/whip comparison
repeated it (2k vs 270k). CPU profiles put uop_fast plus uop_run at
45% and 53% of sampled Worker time. Blocks are not CPU percentages.

The 0x4ad6df and 0x4ad880 instance-list loops call 0x4ad780 and
0x4ad930. Both request dynamic array lengths twice per entry. Check
the requested vs existing lengths, ownership and allocator effects
in a matched busy replay before considering a guarded same-length
path. Keep the normal Delphi behavior on shared arrays. Repeated
polling appeared in pause (127 activations over 135 steps), then
disappeared on resume (zero over 78). No production edits in this run.

### 2026-12-25 | Boat floor 3 array resizing

In scratch/runs/20261225-mines-array, svCentry recorded 63020 calls
from the four hot sites (4ad7a1, 4ad7bd, 4ad954, 4ad973). All requested
944 existing elements, refcount one, unchanged pointer. The allocator
still needs its tag and capacity guards. The scratch-only WAT prototype
also needs the uop compiler to recognize the helper boundary.

Boat replayed the two x86 list loops with the recorded 342-instance
order and parent links, reconstructed memory and preallocated rows.
CPU medians were 49.318 to 28.686 ms, median paired reduction 43.07%
over 13 warm pairs, identical 3024179 charged blocks and fixture state.
This is a loop benchmark only. See REPORT.md for the patch, guard
limitations, native captures and validation still needed before enabling.

### 2026-12-25 | Whole-game validation of the array shortcut

Boat 20261225-array-game earned three new Mines checkpoints on the
isolated trial module. Each passed five pairs of 300-batch replays with
matching guest hash, parts, crossing digest, block counts and null GPU
commands. Median CPU change (on versus off) was −5.0%, +3.1%, +2.1%
on floors 1–3. Only 6/15 pairs got faster. Floor 3 handled 182846 calls
per timed window, yet paired results ranged from 21.8% faster to 15.2%
slower. Keep the shortcut disabled. The loop-only improvement has not
translated into a measurable whole-game benefit. See REPORT.md and
metrics.json in that run for the order, CPU affinity and raw pairs.

### 2026-12-26 | Mines 3 script argument traffic

Boat run 20261226-gm-next, array-game checkpoint svCentry, batches
93544..93843. The 16-record argument loops at 0x529198 and 0x529297
accounted for 260560/467617 _CopyRecord calls. Managed string pointers
were null on both sides in 8135/8142 whole saves and 6515/8143 whole
restores. Test one guarded loop at a time, starting with saves. Check
source tags separately because destination scalar fields may be stale.
The existing individual copy fold already succeeded 457990 times.
Round (9080) led named builtins, followed by abs (2567) and
collision_line (2062). These are dynamic calls, not CPU shares.

### 2026-12-26 | Mines 3 evaluator registration and list rebuilds

Boat 20261226-gm-active, svCentry. Check gml_eval_stat(1) before
interpreting mask 255. All six Delphi code groups were occupied on
restore, one fully redundant. ge_check passed but dfold_op returned
zero. Conservatively covering the evaluator with the redundant slot in
both arms gave 92,571 native evaluations in 300 batches. Five paired
CPU changes ranged from -2.20% to +8.37% with a -0.21% median. The
guest hashes differed despite matching commands. Leave it disabled.
Two raw SW differences were confined to the TOP field, with actual
TOP/tag matching. See REPORT.md for limitations.

Separate probes counted 47,302 visits per list loop in play, none
after Escape, and no inner row growth. Timer return 49a613 explained
933,324 of 954,285 visits to 4238e8 in play. A private Wasm fixture
rebuilt both lists byte-for-byte over the captured 342-instance order.
It omits guest machine state and fallback semantics. Test those before
integrating. Raw listings and profiles are in the same run ID on Boat.

### 2026-12-26 | Guarded instance-list updates

Boat 20261226-gm-lists. Scratch only at 762b17561 plus arr.patch,
set_arr_on(2). The two update calls at 4ad780 and 4ad930 cost 66
and 64 + 18 per visited ancestor respectively on the preallocated
fixture. Normal threaded and opt-in uop DFOLD paths reproduced the
fixture state and budget cuts. Default mask fixture CPU fell from
57.015 to 18.469 ms per 46 double passes. The 38-batch Mines 3
WARP window handled 13,669 updates. Seven paired CPU changes ranged
from -31.16% to +29.51%, median -1.71%. Keep disabled. Snake Pit had
zero hits in the short control. The strict comparison differed only
on the 16 UOP_HOT pages. With those translation counters explicitly
private and matching cache flushes, Node, d8 and SpiderMonkey passed
guest hashes. See REPORT.md for the experimental scope and limitations.

### 2026-12-26 | Chrome Worker and Delphi 16-slot initialization

Boat 20261226-gm-chrome, Chrome 151. The earlier list handler had
zero activations across two live generated 1-1 layouts. The busy
Mines 3 replay did hit it, but paired Worker CPU remained noisy.
In the 26-step svCentry probe all 13,223 round/abs/floor/frac calls
had numeric inputs and results. 6,238 round arguments had operator
roots and 2,842 variable roots. All 1,576 floor/frac arguments were
abs calls. The helper-body-only cost was small relative to 526fc0.

Scratch init.patch on top of arr.patch, mode 4. Validate one Delphi
type plan against all sixteen 24-byte records. Keep the sixteen
managed-string stores and final register and flag effects. Paired
full-call fixtures saved 24–29% CPU. In a live main level 251,822
hits in 331 enabled steps, 330 control steps, median paired main
Worker CPU -3.25% with range -19.25% to +25.37%. No established
gameplay improvement. Keep disabled. See REPORT.md and results on
Boat. No production runtime change.

### 20261226-gm-combined — Boat, Delphi argument and script loops

Isolated full.patch and REPORT.md in scratch/runs/20261226-gm-combined.
Both 16-record save/restore loops at 529198 and 529297 saved 86–88%
CPU in all-null fixtures. Cleanup alone was inconsistent. All 20 Chrome
Mines 3 guest hashes matched. The 38-batch replay used 7.29% more CPU
at the paired median. On one live main layout, enabling initialization,
cleanup and copying cut main Worker CPU per step by 12.93% across six
pairs (661 steps). Queue wait also fell and the dispatch count changes
with grouping. Keep disabled. Isolate copy and copy plus initialization
on multiple layouts before considering a general implementation.

### 2026-12-26 — Generic Delphi record loops and Chrome stalls

Run `scratch/runs/20261226-gm-split/REPORT.md` includes fixtures, WARP
results, live timing and the Chrome trace summary. From a fresh build
(`bash tools/build.sh`) compare `?app=spelunky_classic&threads&perf` with
the same URL plus `&gm-fold=0x37f&cache-geometry`. The default mask stays
0x7f. Bit 0x100 groups a verified 16-record copy loop with null managed
strings. Bit 0x200 batches eligible Delphi record array initialization.
The separate geometry switch revalidates published main-window coordinates
and screen dimensions. Use the ordinary paths on guard failures.

All 42 fixed-work replays matched across Mines 3 and Snake Pit. Paired
CPU changes for both folds were -0.60% and +0.53% respectively. In an
active main level on a temporary four-vCPU Boat machine, the two folds
and geometry cache reduced mean main Worker CPU from 31.84 to 30.04 ms
per step. Logical cadence went from 15.36 to 15.09 steps/s. Another
main-level trace showed 21 Chrome canvas GL waits taking 3.85 s of
10.52 s. The machine ran software graphics and experienced CPU steal.
No evidence here establishes a steady 30 FPS or supports changing defaults.

### 2026-12-26 — CPU follow-up on Mines 3 and Snake Pit

See `scratch/runs/20261226-gm-mix/REPORT.md`. At mask 895 the main
instance executed 5.27M LDX32 and 6.22M PUSH32/POP32 operations in
Mines 3. The x87 service saw 207,763 FLD m80 and 102,020 FRNDINT.
SEAMS and DFOLD did not improve both levels. A single-decode FLD m80
with the regular push reserving a stack slot saved 2.4–5.3% in a tight
loop but paired whole-window CPU changed by +2.61% and +0.84% on shared
Boat. The other version split out the exact-image writer and slowed
the fixture. Keep both patches in scratch. All 114 timed replay hashes
matched. Stock test-x87-fast-arms.js case 376 diverged in both the
original and first trial. Direct old/new comparisons agreed across 2,000
seeds per mode per trial. No new hardware graphics or display FPS result.

### 2026-12-26 — Combined Delphi, input, presentation and GameMaker trials

See `scratch/runs/20261226-gm-bundle/REPORT.md`. Two shared Boat Chrome
main layouts yielded 1,447 logical steps across five modes. Skipping
580 repaint requests for already reused pictures gave inconsistent timing.
Delphi batching plus geometry caching and quiet polling lowered synchronous
wait from 2.58 to 0.87 and 3.14 to 0.61 ms/step. No steady 30 FPS.
The 56 initial and 40 partially compacted CPU replays matched, but the
numeric evaluator never ran in the latter or either browser capture.
Merging a new invalidation range with a nearby existing one as well
activated the evaluator. Both EF and AEF then failed final guest hashes
on both floors, including differences in guest stack and virtual backing.
Keep this experiment disabled. A mask alone does not prove execution.

### 2026-12-26 — Numeric evaluation memory audit and adjacent loads

See `scratch/runs/20261226-gm-effects/REPORT.md`. On Mines 3 and Snake
Pit all 116 differing mapped words were at +12 or +28 of 40-byte
variable rows (value padding and tail). The other fields of the 68
affected rows matched at 224 main run returns. The final stack still
differed, including 17 words above the final Mines 3 ESP. Keep the
numeric evaluator disabled. The first x87 diagnostic mismatch would
produce identical FNSTSW AX under the runtime's TOP composition.

An experimental adjacent LDX32 shortcut passed 42 targeted cases and
all 28 fixed-work replays. Median paired CPU changes were -6.08% and
+9.67% respectively on shared Boat. No consistent gain. Scratch only.

### 2026-12-26 — Translator-selected adjacent loads

See `scratch/runs/20261226-ldx-translate/REPORT.md` and `translate.patch`.
The trial moves pair selection into uc_encode_write and keeps the
second load available for an ordinary window miss. All 36 timed and
four profiling replays matched on Boat. All 164 histogram bins agreed.
At most 1.18% of dispatches on Mines 3 and 1.47% in Snake Pit could
be avoided. Paired median CPU changed by +2.74% and -2.53% respectively,
within substantial variation. No consistent gain. Scratch only.

### Three dispatch changes together on Boat, 2026-12-26

See `scratch/runs/20261226-gm-wide/REPORT.md`. Adjacent POPs,
adjacent PUSHes and LDX32 followed by PUSH covered about 7% of
dispatches together. All 64 timed and audit guest hashes matched.
The combined median paired CPU change was +13.46% on Mines 3 and
-1.47% on Snake Pit. No individual pattern improved both medians.
Scratch only. Separate idle timer polls from active simulation next.

### 2026-12-26 | Boat frame-wait attribution

See `scratch/runs/20261226-gm-phase/REPORT.md`. The live return
slot for 49a64c accounts for 62.3% and 68.4% of replay uops in Mines 3
and Snake Pit. Outside that wait the timer helper is 0.37% and 1.00%.
Two variable-read programs and three binary-expression programs
together are 27.9% and 30.9% of remaining uops. Prioritize those
together. Recorded polling is fixed and may differ from live Chrome.
All 14 replay guest hashes matched. Diagnostic only.

### 2026-12-26 | Expression-path dispatch groups

See `scratch/runs/20261226-gm-frame/REPORT.md`. Three generic sequences
for cleanup and frame setup/teardown together changed paired non-wait
replay CPU by -4.15% on Mines 3 and +1.22% on Snake Pit, with wide
variation. All 32 guest hashes matched. Keep in scratch. The numeric
evaluator remains disabled and the clock park remains time bounded.

### 2026-12-26 | Coordinate getter stack effects

See `scratch/runs/20261226-gm-exact/REPORT.md`. For 3599 unqualified
x/y reads, restoring 26 guest stack words reduced differing main-stack
snapshots from 25/224 to zero. The first missing word was 0x525e0a.
With diagnostic counting outside hashed memory both variants passed
the endpoint verifier. Preserve the intermediate stack checks. The
private counter is for this experiment only. Non-wait paired CPU was
+9.15% and -14.32% respectively on Mines 3 and Snake Pit. Wider
expression and row padding effects remain unresolved. Scratch only.

### 2026-12-26 | Instance reads with constant arithmetic

See `scratch/runs/20261226-gm-rows/REPORT.md`. Version-gated scratch
trial with 9227 hits including 492 binary expressions. Both levels
matched the sampled stack, registers and previously affected records.
All 34 non-diagnostic guest hashes matched. Diagnostic runs failed the
hash with five counter words changed per level on inspected pages.
Median paired non-wait CPU changed by +10.84% on Mines 3 and -5.41%
on Snake Pit. Keep disabled. No live FPS measurement.

### 2026-12-26 | Direct stack writer for expression trials

See `scratch/runs/20261226-gm-compact/REPORT.md`. A checked mapping
for the entire frame reduced ge_run code size 6.2% on V8 and 13.0%
on Ion. All 50 hashes and 224 sampled returns matched. Paired median
active CPU vs ordinary execution rose 2.63% on Mines 3 and 10.33% on
Snake Pit. Shared Boat results were noisy. Keep the evaluator disabled.

### 2026-12-26 | Live Chrome step deadlines on shared Boat

See `scratch/runs/20261226-gm-deadlines/REPORT.md`. A generated main
level ran at 5.59 logical steps/s untraced. All 87 intervals missed
33.33 ms. In the separate trace, 11 GL completion waits occupied 6.45
of 15.28 seconds. Median step intervals were 642 ms with overlapping
waits and 110 ms without. Untraced main Worker CPU was 41.16 ms/step
plus 33.68 ms runnable wait. Same-launch CDP identified SwiftShader
despite an Intel WebGL string. No hardware FPS inference or default change.

### 2026-12-26 | Live Canvas2D and repaint trial

See `scratch/runs/20261226-gm-canvas/REPORT.md`. Chrome 151 on shared
Boat, SwiftShader, two generated main levels. Ordinary vs suppressed
repaint on verified picture reuse gave 7.97 vs 10.32 steps/s with
default Canvas2D and 11.76 vs 12.56 with software Canvas2D. The latter
removed the traced GL waits. Dropping vertices alone gave mixed results.
Bypassing all WebGL executor work gave 29.53 logical steps/s with zero
pictures and p95 39.61 ms. Isolate draw submission vs clear, copy and
present next. Layout and load varied. No shipping changes.

### 2026-12-26 | Main level draw batching and repeated stretches

See `scratch/runs/20261226-gm-submit/{trial,isolate,direct,pixels}.json`.
Shared Boat Chrome 151 SwiftShader with software Canvas2D and prior repaint
reuse. Pooled logical steps/s in a mirrored trial were 13.13 baseline,
15.80 batching adjacent compatible sprite draws, 14.67 skipping redundant
full stretches and 17.66 combined (binding check had no hits). Combined
p95 gaps were 92 and 66 ms. Replay of 4,308 draws over 12 frames and
six repeated stretches matched every byte. Later combined controls
fell to 11.06 steps/s, with 27.37 when PRESENT was suppressed. Direct
readPixels delivery gave 10.12 vs 10.05. Load varied substantially.
Separate bitmap transfer from final presentation draw in future profiles.

Only the stretch optimization moved into the executor behind the disabled
reuseFullCopies option with onReusePresent. Browser timings above used
the scratch prototype. Reuse, transport and D3D9 stretch tests passed.
