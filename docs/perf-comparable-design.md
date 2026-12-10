# Comparable performance across builds

Status: design plus a working core (step-pinned windows), 2026-12-10.
Evidence: `scratch/runs/<id>-perf-comparable/`. Landed on main 2026-12-10
with owner approval. The story's gameplay charts now show the `_steps` rows;
the remaining owner decisions are listed in §10.

The release suite ([perf-suite.md](perf-suite.md)) counts native
instructions in a fixed **batch** window `A..B` after booting each build.
That is load-proof, but it is only a speed comparison when both builds do
the same guest work in `A..B`. Across releases they mostly do not. This
document says why, compares three ways to fix it, and recommends one,
which is now implemented for two workloads.

## 1. What goes wrong today, with numbers

Rows from the three published runs (`scratch/runs/20261210T065006Z`,
`…070322Z`, `…071015Z-perf-suite`; 2 reps each, reps agree exactly).
"blocks" is `get_blocks_now` over the window: under `--branch-clock` it
counts executed x86 branches, so it is guest work. The 10-05 and 10-23
builds do not print it.

| workload | build | API calls (whole run) | guest branches in window | native insns in window |
|---|---|---:|---:|---:|
| moorhuhn | 11-25 | 1,481,390 | 2,040,000,000 | 699.9 G |
| moorhuhn | main | 58,978 | 204,448,254 | 83.6 G |
| jazz2 | 11-25 | 4,292,216 | 419,462,779 | 396.7 G |
| jazz2 | main | 778,574 | 105,000,000 | 89.0 G |
| starcraft | 10-23 | 8,911,054 | – | 58.3 G |
| starcraft | 11-25 | 769,656 | 150,548,112 | 133.4 G |
| starcraft | main | 769,656 | 150,548,112 | 128.0 G |
| heroes2 | 10-05 | 172,058 | – | 12.9 G |
| heroes2 | 11-25 | 1,303,680 | 216,007,947 | 86.4 G |
| heroes2 | main | 1,303,680 | 216,007,947 | 81.1 G |

Two independent causes:

1. **A batch is emulator time, not guest work.** A batch is `--batch-size`
   block-budget units, but it ends early whenever the guest yields. Since the
   spin parks (`clock_spin` yield 14, `peek_spin` yield 15; reworked through
   2026-11-30) a build that recognises a busy-wait ends the batch where the
   older one burned its whole budget spinning. Moorhuhn main runs **10x fewer
   guest branches** in the same 5,100 batches; the "-88%" in the published
   table is mostly that. Apps on `--tick-ms-per-batch` are worse: their guest
   clock *is* the batch count, so parking changes guest time per batch too.
2. **Trajectories diverge before the window.** Boot fixes, behaviour fixes and
   the input schedule (keyed to batch numbers) put the older build at a
   different game state when batch `A` arrives: StarCraft on 10-23 makes 11.6x
   the API calls of 11-25 over the run, Heroes II on 10-05 is not on the
   adventure map at batch 2000, castle_gm5 exits at batch 4123 on 11-25.

The suite already voids rows whose end frame differs, which is honest, but it
leaves most game rows void before 11-25 and says nothing about the per-frame
cost a player sees.

## 2. Units of guest work

| unit | build-independent? | exists today? | verdict |
|---|---|---|---|
| batch | no: ends on yields, size is budget | yes | not a work unit (§1) |
| threaded block entry | no: cut points follow decode history (page seams, 256-insn cap, tier installs) | yes (without `--branch-clock`) | no |
| **executed x86 branch** (`--branch-clock`) | **yes**: architectural; loop folds and the µop tier charge the trips they absorb (`$bc_fold_charge`) | yes, `get_blocks_now` since 2026-09-27 | yes: exact-work check and denominator |
| retired x86 instruction | yes | **no** runtime counter. `perf-micro.js` divides by a statically known count | §5: worth adding, not needed for the core |
| **game step** (`perf.logicalFrame`) | yes: the game's own main-loop function | yes, `set_logical_frame` / `get_logical_frame_count` in every release since 2026-10-05 | yes: the window and the headline denominator |
| present / frame end | mostly; but coalescing, dirty tracking and present-skipping change across builds | host-side counters only | secondary |
| API call | no: spin parking removes PeekMessage/timeGetTime calls | yes | denominator only for API-bound synthetics (`api_storm`) |

Proof that the branch count is build-independent where the guest is: StarCraft
11-25 and main, same route, record **identical** `(run() calls, steps, guest
branches)` at every one of 2,146 step changes over 5,300 batches
(`cmp` of the two traces, §4.3).

## 3. Option A: a portable guest-state snapshot

The idea: a format with only guest-visible state that any later build can
load, so each workload starts at gameplay and both builds run the same window
from the same state.

### 3.1 What a `.wasnap` holds today

Heroes II on main, saved at batch 2000 (adventure map). Non-zero 4 KB pages
by the innermost region of the writing build
(`/private/tmp/…/wasnap-census.js`, which buckets `MEMM` with
`lib/region-map.generated.js`):

| class | regions | MB | portable as is? |
|---|---|---:|---|
| guest memory | `GUEST_BASE` (image, heaps, stacks in the direct window), `VIRTUAL_BACKING_BASE`, `GUEST_PAGE_TABLE` | 5.5 | bytes yes; **placement** no (below) |
| guest-visible pixels in emulator layout | `DIB_BACKING_BASE` | 3.4 | needs a DIB-section/surface table to mean anything |
| emulator caches | `THREAD_CACHE_BASE` 4.1, `UOP_*` 2.6, `PAGE_INDEX_ARENA` 1.3, `PE_STAGING` 1.1, op index | 9.2 | drop: rebuilt on demand |
| semantic object state | ~70 WAT tables of a page or less each: `WND_RECORDS`, `CLASS_RECORDS`, `GDI_OBJECT_TABLE`, `GDI_DC_STATE_TABLE`, `GDI_REGION_*`, `DX_SURF_*`, `DX_OBJECTS`, `COM_WRAPPERS`, `SYNC_TABLE`, `CS_TABLE`, `TIMER_SHARED`, `LOCAL_POST_QUEUES`, `VIRTUAL_MAP_TABLE`, `DLL_TABLE`, `MCIAVI_TABLE`, ... | <0.5 | **no**: struct layouts change; nine struct-layout migration gates exist because they do |
| globals | 4,052 mutable globals in `src/*.wat` (`GLOB` 24 KB), saved by index | – | no: index = declaration order |
| host parts | 19 JS parts (`renderer`, `gdi`, `vfs`, `storage`, `threads`, `audio`, `gps`, `desktop`, `com`, …) 140 KB | – | partly: codec-encoded JS objects, versioned per part |

So by bytes about half is guest memory and half is cache that would simply be
dropped. The cost is not bytes. It is the ~70 tables, ~4,000 globals and 19
host parts that hold the **meaning** of guest handles: what HWND 0x10012 is,
which DC is selected into which surface, which COM wrapper fronts which DDraw
object.

### 3.2 What "portable" would require

1. A versioned, API-level schema for every object kind: windows, classes,
   menus, DCs, GDI objects, regions, fonts, DIB sections, DDraw
   surfaces/palettes/clippers, D3D devices/textures/buffers (plus the GPU
   journal), DSound buffers and notifications, COM objects, heaps,
   `VirtualAlloc` records, file and mapping handles, registry, threads, sync
   objects, timers, message queues, loaded modules with their thunk bindings.
2. A writer per kind (from the WAT tables) and a **reader per kind in every
   later build**, which re-creates the object in that build's structures
   without running the guest code that made it. That is a second loader for
   each subsystem, and it has to keep working as the subsystem changes.
3. **Emulator-chosen values inside guest memory must come out identical.**
   Guest memory holds heap pointers, handles, thunk addresses and DLL bases
   that the emulator chose. A loading build that allocates the next object
   elsewhere diverges at once. Measured: StarCraft 11-25 vs main, with
   identical execution (same steps, same branch count), still differs in 5
   dwords of its writable sections at both window edges, all pointers
   (`0x909d0c` vs `0x901d0c`, `0x69bde5` vs `0x69b025`). So every allocator
   (heap, VirtualAlloc, handle tables, DLL placement, thunk ids) would need a
   frozen, versioned placement policy.
4. CPU state (x86 regs, x87 phys80 and MMX aliasing, SSE) and threads are the
   easy part, about a day.

**Effort.** Synthetic PE with no windows (`api_storm`: CPU, memory, one heap,
threads, events): 1-2 weeks. notepad (windows, GDI, edit control, menus):
+3-4 weeks. A DirectDraw game (surfaces, palettes, DSound, COM wrappers,
timers): +4-6 weeks. All ten suite workloads: 3-6 engineer-months. After
that, a permanent tax: every new table or field needs a schema entry and a
migration. History cannot start before the format lands, so it buys nothing
for the 10-05 to 11-25 points.

**Prototype: not built.** The evidence above (§3.1 census, §3.2 point 3) was
enough to rank it last. The pinned windows in §4 solve both problems in §1
for the workloads that matter, today, on every release since 2026-10-05.

The same-build `.wasnap` stays the right tool for what it does now: same-build
A/Bs, replays and fast reproduction.

## 4. Option B (recommended): step-pinned windows

### 4.1 Mechanism

The window is the game's own steps `F0 .. F0+K`, not batches `A .. B`:

- `lib/apps.js` `perf.logicalFrame.address` names the game step (RE-proven,
  e.g. StarCraft `0x4b29f0`, Moorhuhn `0x408780`).
- `tools/perf-window-preload.cjs` with `PERF_PIN=addr=0x..,start=F0,frames=K`
  wraps `WebAssembly.instantiate`, arms the decoder's step marker
  (`set_logical_frame(addr, 0)`, counter only, no pacing) on the main
  instance and on every guest-thread instance (`WebAssembly.Instance`), and
  wraps the main instance's `run` export, the shape `lib/batch-clock.js`
  already gives run.js. After each outermost `run()` it sums
  `get_logical_frame_count` over instances: the perf counters go on at the
  first exit with `steps >= F0` and off at the first exit with
  `steps >= F0+K`.
- Each edge records `run()` count, steps, guest branches and a hash of the
  EXE's writable sections, read through the pinned direct window
  (`guest - image_base + GUEST_BASE`).
- **No line of run.js changes.** Every release since 2026-10-05 has the
  exports, and the suite copies today's preload to the box, so a 10-05 build
  is measured with the same pinned window as main.

Cost of arming: one marker op per step, the step's block start pinned (no
fold may swallow it, the µop tier declines a head *at* the address). Both
builds pay it equally.

Edges are `run()`-granular: a `run()` can execute several steps, so the
counted steps can exceed `K` by a few (Moorhuhn on 11-25: 1,002). The metric
divides by the steps actually counted.

### 4.2 Metric and validity

- **Primary: native instructions per game step** (`instructionsPerStep`):
  what it costs to deliver one frame of the game at the game's own pacing.
  Secondary: CPU ms per step, guest branches per step, native instructions
  per guest branch.
- **Exact work**: equal steps counted and **equal guest branches** over the
  window. That is the same x86 execution; compare like the batch rows.
- **Equivalent work**: equal steps, guest branches within 5%. The same game
  steps from a slightly different guest path (typically a spin one build
  parks). Compared per step and marked; the chart draws it hollow.
- **Void**: steps differ, branches differ by more than 5%, reps disagree, or
  the build never reaches `F0` (the route does not run there).
- **Evidence only**: per-page hashes of the writable sections at both edges.
  They cannot be a gate, because identical execution still differs in a few
  emulator-chosen pointers (§3.2 point 3).

`tools/perf-release-report.js` implements this (`work: exact|equivalent|different`,
`dataPages`), with `test/test-perf-release-report.js` case 8.

### 4.3 Proof

**Same execution, two builds.** StarCraft on 11-25 and main, same route.
The preload's trace (`runs steps guest-branches` at every step change) is
byte-identical over all 2,146 steps up to batch 5,300. Laptop, 2026-12-10,
`scratch/runs/20261210T105521Z-perf-comparable/laptop/`.

**Box, 11-25 vs main** (AMD EPYC 4 vCPU, Node v24.22.1, 2 reps, reps agree
exactly on steps and branches; `pair-1125-main/`):

| row | 11-25 | main | delta | band | work | verdict |
|---|---:|---:|---:|---:|---|---|
| starcraft (batch 4800..5300) | 133.30 G | 126.19 G | -5.33% | 0.02% | – | improved |
| **starcraft_steps** (steps 500..2000) | 71.32 M/step | 67.60 M/step | **-5.21%** | 0.04% | exact: 130,483,011 branches both | improved |
| moorhuhn (batch 800..5900) | 699.90 G | 83.42 G | -88.08% | 0.00% | – | void (end frame) |
| **moorhuhn_steps** (steps 200..1200) | 13.90 M/step | 16.72 M/step | **+20.32%** | 0.01% | equivalent: 39.5k vs 40.7k branches/step (+3.0%) | regressed |

What it shows:

- **Where the batch window was right, the pinned window agrees.** StarCraft
  -5.33% batch vs -5.21% per step, on exactly the same guest execution.
- **Where it was void, the pinned window gives an answer, and the answer is
  the opposite sign.** The published table showed Moorhuhn "-88%", but almost
  all of that is the 11-25 build spinning through ten times the guest
  branches per batch. Per game step, with the per-step guest work within 3%,
  main costs **20% more** native instructions. Per guest branch:
  351.6 (11-25) vs 410.6 (main), +16.8%. Main ends a batch after every step,
  where 11-25 ran ~2.5 steps per batch, so the per-batch host-loop work is
  amortised over fewer steps. That is a lead to investigate, not a verdict on
  its cause. It is the first regression the batch suite could not see.

**The release chain, pinned (box, 2 reps each, adjacent pairs).** Native
instructions per game step. Every build ran today's harness. Each release
appears in two pairs, and its value agreed between them to within 0.2%.
`pair-*-steps/`.

| row | 10-05 | 10-23 | 11-25 | main | work across the chain |
|---|---:|---:|---:|---:|---|
| starcraft_steps | 36.52 M | 39.66 M (+8.6%) | 71.32 M (**+79.6%**) | 67.60 M (-5.2%) | equivalent, then exact (11-25 = main: 130,483,011 branches) |
| moorhuhn_steps | 13.76 M | 13.18 M (-4.3%) | 13.90 M (+5.1%) | 16.72 M (**+20.3%**) | equivalent (±3%) |
| jazz2_steps | 189.38 M (void) | 265.61 M | 217.06 M (-18.3%) | 218.53 M (+0.7%) | 10-05 void: 41% more guest branches per step on 10-23, so the game did different work; the others are equivalent (±2%) |

Today's published chart cannot show any of these:
- StarCraft **got 80% more expensive per game tick from 10-23 to 11-25**.
  The guest work is within 3.6% and the reps agree to 0.2%. The batch
  window hid it, because 10-23 spent its batches in a different state
  (8.9 M API calls vs 770 k).
- Moorhuhn regressed 20% on main.
- Jazz2 improved 18% on 11-25.

These are leads for the owners of those releases. This design does not
explain them. The suite now has a number for each, and a validity tier that
says whether the number means anything. The one void (Jazz2 10-05) is
voided by the per-step branch check, as designed: same step count,
different game.

API calls per step is recorded from this commit on (`pin.apiCalls`) as a
diagnostic, not a gate. It was not in the runs above.

### 4.4 Remaining limit: input keyed to batches

The route's `--input` events are batch numbers. When two builds map batches
to steps differently (Moorhuhn: 1 step per batch on main, about 2.5 on 11-25),
the shots land on different steps, and the window can only be *equivalent*,
not exact. The fix is a run.js flag keying input to the step counter
(`--input-clock=step`: `STEP:ACTION:ARGS`, read through the same
`get_logical_frame_count`). Small change, future builds only. Routes would be
re-recorded once in step numbers. An old build without it still runs its
batch-keyed route and can still be *equivalent*.

### 4.5 Which workloads can be pinned

Pinned in the suite today: **StarCraft** and **Moorhuhn** (proven step
addresses in `lib/apps.js`), and **Jazz2**, pinned on the return address of
its one Blt per frame, `0x496a75` (from the re-notes). Each is a `_steps` twin:
`starcraft_steps`, `moorhuhn_steps`, `jazz2_steps`. Pinning on a return
address works because a return address is a block entry, so the decoder
places the marker there.

The rest need one RE pass each to find the step function, typically 1-2 h
with `--trace-api` on the present call (Flip/Blt/BitBlt return address) and
`--count` on the candidate entry: Heroes II, Heroes III (re-notes:
"no distinct logical-game-frame counter", so a present callsite instead),
Quake II (`Host_Frame` / `SCR_UpdateScreen` in `quake2.exe`), castle_gm5
(GameMaker runner step), mcm. See §8 for the gameplay inventory.

## 5. Option C: normalised metrics

| metric | honest when | not when |
|---|---|---|
| native insns / game step | always, under the §4.2 rules | the steps do different work (void by branches) |
| native insns / guest branch | exact-work rows; as a diagnostic on equivalent rows | spin elision: a parked spin removes cheap branches, so per-branch cost *rises* while the player-visible cost falls |
| native insns / retired x86 insn | micro loops (count known statically) | needs a runtime counter that does not exist. Adding one = `insns += n` per block entry, or deriving it from the branch count and the decoded blocks' sizes. Same spin-elision caveat as per branch. Optional (§9) |
| native insns / present | GDI and DDraw apps whose present path is unchanged | coalescing or present-skipping changes (they did, 2026-11) |
| native insns / API call | `api_storm` (API-bound by construction) | games: spin parking removes the calls |

Normalisation alone cannot rescue a row whose trajectory diverged: per-step
cost on a menu is not per-step cost in play. It is the denominator of the
pinned window, not a replacement for it.

## 6. Validity rules for every row (suite and charts)

1. Within a build: reps agree on every identity field (unchanged).
2. Batch rows (legacy): unchanged (end frame, API calls).
3. Pinned rows: §4.2. `work` is recorded per series and per history point.
4. A row whose build never reaches the window is void, with the reason
   ("never reached step F0 by batch N").
5. Charts plot only `exact` and `equivalent` points. Equivalent points are
   hollow, with a tooltip giving the branch delta. A step that is neither is a
   gap, not a line.

## 7. Workload classes

Every workload carries `class` in `tools/perf-release-workloads.json`, done.
Classes are charted separately and never averaged together:

| class | what | window | today |
|---|---|---|---|
| **gameplay** (headline) | in-game state reached by a scripted route or launch argument | step-pinned `F0..F0+K` | heroes2, moorhuhn, castle_gm5, jazz2, quake2_soft, starcraft, heroes3, mcm; pinned: starcraft_steps, moorhuhn_steps, jazz2_steps |
| **intro / cutscene** | guest-decoded video (Smacker, Bink, Indeo, MPEG) and in-engine attract or flyby scenes | pinned to decoded frames: the codec's per-frame entry (`SmackDoFrame` / `BinkDoFrame` in the DLL) or the engine's flyby tick | ut2003 (flyby) |
| **startup** | process start to first interactive frame | whole process to a pinned event (first step, or the first idle `GetMessage`) | startup_notepad, startup_calc |
| **micro** | synthetic loops and primitives | per-tool | micro, api_storm, thread_pingpong, raster, gdi_blit |

Intro pinning needs one extension: the codec lives in a DLL, so the address
is `module!export` or `module+RVA`, resolved after load from the guest
module list (the preload can walk the PE headers the same way it reads the
EXE's sections). A **video-decode micro** is cheap once a decoder entry is
known: replay `SmackDoFrame` over the first N frames of a shipped `.smk`
from a same-build snapshot (snapshot plus WARP replay: build-bound, fine for
a micro).

The deus-unreal-profile agent is measuring intro vs gameplay cost on Deus Ex
and Unreal and posting intro skips on the board. Their gameplay entry points
feed §8.

## 8. Gameplay inventory

Compiled 2026-12-10 from `tools/perf-release-workloads.json`, `docs/re-notes/`,
`docs/perf/*-service-gameplay-*` and `lib/apps.js`. "Step" is a pin address:
a `perf.logicalFrame` entry, or a per-frame return address from the re-notes.
A return address is a block entry, so the decoder marker works on it too.
Routes are `test/run.js --input` unless noted. One correction to the brief:
`mcm` is Motocross Madness; Crusaders is `crusaders_mm_demo`.

| game (app id) | real play headless today? | route | step to pin | how to reach play / next action |
|---|---|---|---|---|
| **StarCraft** (`starcraft_shareware`) | yes: mission 1, Tips modal over the map | suite route, window 4800-5300 | `0x4b29f0` (apps.js) | **pinned** (`starcraft_steps`). Re-notes: a click at batch 670 skips the Smacker intro, reaching play at ~1690 instead of ~4550. Re-record with it to cut the job 2.5x |
| **Heroes III** (`heroes3_demo`) | yes: adventure-map minimap drag | suite route (1945-2445) | none: no logical counter per re-notes; use the present callsite | find a present-return step; then pin |
| **Diablo** (`diablo_demo`) | yes: Tristram ~3100 | re-notes route: New Game, Warrior, type name, Enter; bs 200000, tick 25 | Lock return `0x40cd84` (20 Hz) | add the route to the suite as `diablo_steps` |
| **Quake II** (`quake2_demo`) | yes: `+map demo1`, software | suite route | none recorded | RE `Host_Frame`; `+map` already skips the attract demo |
| **Quake III** (`quake3_demo`) | yes: `+spmap q3dm1` | `tools/perf-quake3-active.cjs` | none recorded | direct-map arg plus step pin makes a short window (the 84-112 s active window was why it was dropped) |
| **Deus Ex** (`deus_ex_demo`) | yes: Training hall (service-clock route ~2200) | browser Escape ~250 presents, Down x3, Enter; the CLI route is not recorded | none | record the Escape/Down/Enter route (map arg is ignored); deus-unreal-profile is finding entry points |
| **Unreal** (`unreal_special_demo`) | yes, ~1500 | `--args='Nyleve.unr?game=UnrealI.SinglePlayer -window'`, click 1490 | none | direct-map arg. The default boot is the Nyleve flyby, which is an **intro-class** workload of its own |
| **GTA III** (`--exe`, not registered) | yes: ~225k (street) / 237k (alley) | re-notes Enter route plus `ctl.js` | game-frame fn `0x582a50` | 225k batches of boot: the case for a snapshot. Same-build `.wasnap` (`scratch/gta3-snapshots/`) works for A/Bs only. Cross-build: pin on `0x582a50` and pay the boot per rep (~minutes), or register the app and find a faster route |
| Heroes II (`heroes2_demo`) | yes | suite route | none | RE a step |
| Jazz2 (`jazz2_demo`) | yes: Darn Ratz level | suite route (Escapes skip J2V movies) | Blt return `0x496a75` (one per frame) | **pinned** (`jazz2_steps`, steps 3000..4500) |
| Moorhuhn | yes | suite route | `0x408780` | **pinned** (`moorhuhn_steps`) |
| Battlezone (`battlezone_demo`) | yes, ~1700 | re-notes clicks (not in the suite) | none | add route; RE a step |
| Spelunky Classic | yes: tutorial ~29000 | `route/gen-input.js`; 70-135 s boot | none | boot is the cost. Pinning needs no snapshot, but each rep pays the boot; keep out of the per-release set |
| Diablo II (`diablo2_demo`) | yes: Rogue Encampment | keyboard intro skip, ~1600 at 1M-block batches | none | RE a step |
| Caesar III (`caesar3_demo`) | yes: first city ~2060 | five clicks | none | RE a step |
| Crusaders (`crusaders_mm_demo`) | menus only headless; level load ~240k batches, ctl-driven | none recorded | none | record a route; the long load makes it a poor per-release row |
| Half-Life (`halflife_uplink`) | yes, ~70k | `-D3D`/`-soft`, clicks | none | try `+map` to cut boot |
| Baldur's Gate, Captain Claw, Cave Story, Disciples II, Elasto Mania, LF2, AoE1, SimCity 2000, GTA2, Motocross Madness, castle_gm5, UT 3.48 | yes | per `docs/perf/*-service-*` / re-notes | Claw `0x4ac8e7`, Disciples II `0x647da0`, Elasto Flip return `0x437e38`, LF2 Blt return `0x4394bd`, AoE1 Blt return `0x43bccc` | candidates for the second wave |
| UT2003 (`ut2003_demo`) | no: CLI software D3D9 crashes at 298-319 | intro only (suite `ut2003`, class intro) | none | fix the "missing vertex input v3" regression first |
| MDK2, Arcanum | no | – | – | blocked: video-card modal / incomplete media |

**Video in guest x86 (intro class):** Smacker (StarCraft, Heroes II/III,
Diablo, Diablo II), Bink (Heroes III, Diablo II, Disciples II briefings,
Arcanum, Crusaders), Indeo 5 (Battlezone), AVI via msvfw32/MCI (AoE1/2,
Motocross Madness, Half-Life), Jazz2's own `.j2v`. In-engine attract or flyby:
Unreal Nyleve, Deus Ex `DX.dx` logo, UT2003 intro, Quake II attract demo,
Jazz2 DEMO, GTA III's 3D intro. No `SmackDoFrame`/`BinkDoFrame` address is
recorded yet; with module-relative pins (§9 step 5), the StarCraft intro (the
route without the click) is the cheapest first intro row.

**Getting the missing games to play, in order of preference:**
1. A direct-map or launch argument: Quake, Unreal, Half-Life `+map`.
2. An intro-skip input recorded as a route: Deus Ex, Diablo, StarCraft click.
3. A long boot paid per rep. Acceptable for a pinned row up to a few minutes
   (box jobs run in parallel; instructions are load-proof): GTA III, Spelunky.
4. A portable snapshot only if (3) becomes too slow for a release run. §3
   prices that.

The prototype re-pins the two games with a proven step today (StarCraft,
Moorhuhn, Jazz2). The next four by interest, each needing only a step address plus
the existing route: Diablo (`0x40cd84`),
Heroes III, Quake II, GTA III (`0x582a50`).

## 9. Migration plan and effort

| step | what | effort |
|---|---|---|
| 1 (done) | preload pinned mode, runner `pinnedJob`, report tiers, `class` on every workload, pinned twins for StarCraft, Moorhuhn, Jazz2 | landed with this doc |
| 2 | find step addresses for heroes2, heroes3, quake2_soft, castle_gm5; add `_steps` twins | ~1-2 h each |
| 3 | `--input-clock=step` in run.js; re-record routes in steps (makes pinned rows exact going forward) | 1 day |
| 4 | edges exact to the step: a `stop_at_step` export that parks like the pacer does (09a8 `$th_logical_frame` already parks at the step entry) | ½ day, future builds |
| 5 | module-relative pins for intros (`module+RVA`); intro class rows (Smacker/Bink games, UT2003 flyby) | 1-2 days |
| 6 | report/charts: chart by class; gameplay class as the story headline; hollow points for equivalent | 1 day |
| 7 (done for 3 games) | back-fill history: pinned twins run for 10-05, 10-23, 11-25, main and published to `perf-history` | box time only (~10 min per pair) |
| 8 (optional) | retired-x86-instruction counter | 1-2 days plus perf A/B |
| – (not recommended) | portable snapshot | 3-6 months plus ongoing tax |

**Story charts** (done, 2026-12-10): a game with a `_steps` twin is charted
by the twin only, as native instructions per game step, and pinned charts
come first (`storyGames` in `perf-release-report.js`). A point whose guest
work differs from the release before it (outside the 5% band) is hollow on
a dashed segment. The StarCraft, Moorhuhn and Jazz2 batch rows stay on the
`perf-history` page and in the per-run tables, but are off the story. Games
with no twin yet (Heroes II/III, Quake II, castle_gm5) keep their batch
charts, with the old "different end frame" marker, until step 2 pins them.

## 10. Open decisions for the owner

1. Is "equivalent" (same steps, guest branches within 5%) good enough to
   chart, or exact only?
2. Drop the remaining batch-window game rows (Heroes II/III, Quake II,
   castle_gm5) from the story now, or keep them, marked, until they are
   pinned (current behaviour)?
3. Approve the run.js `--input-clock=step` change (§4.4).
