# Deus Ex demo and Unreal SE: where the time goes (2026-12-10)

**Question.** Even with MMX in the µop tier, the owner sees Deus Ex (demo) and Unreal Special Edition run at about 5–10 game fps in the browser on the M1. Why, and what should be fixed first? The intros (the Deus Ex logo, the Unreal castle flyby) are measured separately from **gameplay**: Deus Ex Training and Unreal Nyleve, both walking with scripted input.

**Short answer.**

- **Both games render in software.** The game's own x86 rasterizer (`SoftDrv.dll`, MMX spans) is the frame.
  - `lib/apps.js` forces Deus Ex onto `SoftDrv` through the `deusExRenderer` iniSet. That is a choice we made, not one the game made.
  - Unreal SE ships only `SoftDrv`, `GlideDrv` and `SglDrv`, with no D3D or OpenGL, and its INI picks `SoftDrv` in a 512×384 window presented through GDI `BitBlt`.
- **Gameplay is no faster than the intros.**

  | | Deus Ex (Training) | Unreal SE (Nyleve) |
  |---|---|---|
  | Browser, M1 | 7.0–7.2 frames/s | 9.5–10 frames/s |
  | Box, CPU per frame | ~130 ms | ~63 ms |

- **Emulator overhead outside x86 is small.**
  - Present/blit, palette and canvas cost 1.9–2.8% of CPU, and GC/JS 1.5–3.7%.
  - Win32 API handlers cost 0.2%. Audio is negligible.
  - The page's main thread is 92% idle, and page fps is 60.
- **Guest x86 is 94–96% of the guest worker's CPU.**
  - By block share, the software rasterizer's own code (`softdrv.dll`) is **62% (Deus Ex) / 50% (Unreal)**.
  - The rest is engine work that a hardware renderer would also run: Unreal also spends 22% in `render.dll`, 14% in `engine.dll` and 7% in `fire.dll`'s procedural textures.
- **The cheapest large lever is the renderer, and it was measured.**
  - **Deus Ex on `GlideDrv` (our WebGL Glide backend) runs Training at 19.5–20.8 frames/s, against 7.0–7.2 on SoftDrv: 2.8×.**
  - The intro goes from 4.4 to 20.9 frames/s (4.7×). It ran in the same browser on the same scene.
  - **Unreal SE's `GlideDrv` currently dies at init** with `Assertion failed: CacheItems!=NULL [UnCache.cpp:414]`, from `FMemCache::Flush <- FGlideTMU::Flush <- UGlideRenderDevice::Init`. Our Glide reports something (probably TMU memory) that leaves the texture cache empty. That is a bug to fix, not a dead end.
- **Neither intro is a video codec.**
  - No `.bik`, `.smk`, `.mpg` or `.avi` files, and no `binkw32` or `smackw32` DLL, exist in either install.
  - Both intros are in-engine maps rendered by the same SoftDrv path: Deus Ex `Maps/DX.dx`, Unreal `Maps/Unreal.unr`.

Evidence: `scratch/runs/20261210T1015Z-deus-unreal-profile/` (`result.json`).

- **Source:** origin/main ab11a562a, module `16944aa6…`, the same bytes on the laptop and the box.
- **Box:** bx_65zfka6v, 4 vCPU x86-64, Node 24, load 1–3.
- **Laptop:** M1 headful Chrome, muted, Threads, WebGL.
- **Laptop load average was 20–47**, so laptop frames/s are smoke level. Ratios between arms run back-to-back are the result.
- The renderer arms used a **profile-only** `lib/apps.js` knob (`?dxr=`, `?uer=`, `?uefs=`, `?dxmap=`). It is kept as `profile-only-apps.diff` in the run and never landed.

## Path A: browser (M1, headful, Threads, WebGL)

**Routes.**

- **Deus Ex:**
  - Esc out of the logo, then Down ×3 and Enter to load Training.
  - After 200 frames: walk 4–15 s, turn, walk.
  - 150 s warmup, 30 s sample.
- **Unreal:** `Nyleve.unr?game=UnrealI.SinglePlayer -window`, then click, walk, turn and walk.

| Run | Renderer | presents/s (HUD) | guest worker busy | Note |
|---|---|---|---|---|
| Deus Ex intro | SoftDrv, DirectDraw fullscreen | 4.4 (HUD 4.0) | ~100% | load 36–47 |
| Deus Ex intro | **GlideDrv → WebGL** | **20.9** (HUD 15.7) | 99% | the intro plays correctly |
| Deus Ex Training | SoftDrv | **7.2** (HUD 7.0) | 97% | |
| Deus Ex Training | **GlideDrv → WebGL** | **19.5** (HUD 20.8) | 96% | render worker 96% idle |
| Unreal Nyleve | SoftDrv, 512×384 window, GDI | **9.96** (HUD 9.6) | 97% | |
| Unreal Nyleve | SoftDrv, fullscreen 640×480 DDraw | 9.07 (HUD 7.1) | 98% | 56% more pixels at about the same rate; **no gain** |
| Unreal Nyleve | GlideDrv fullscreen | — | — | **assert at init** (above) |

**Counting pitfall.** In SoftDrv DirectDraw runs, `profile-web-frames` lists both `directdraw` and `directdraw:N`, and the first is exactly 2× the second. The real flip rate is the `:N` row, which matches the HUD. Earlier "7.3–10.5/s" Deus Ex numbers read the doubled row.

### Ranked CPU share: guest worker, gameplay, SoftDrv (Chrome CPU profile, 30 s)

| Bucket | Deus Ex Training | Unreal Nyleve |
|---|---|---|
| µop tier: compiled guest loops (`$uop_fast`, `$uop_run`, enter) | **66.9%** | **54.8%** |
| Threaded x86 handlers, non-FPU | 15.0% | 18.1% |
| x87 outside the tier (`fpu_exec_mem_plain`, `th_fpu_mem_ro`, `phys80_*`, PC24) | 7.9% | 17.3% |
| Decode, code cache, page translation, `branch_end_at` | 4.6% | 3.7% |
| GDI/DDraw present, palette, canvas | <1% (on page) | 1.2% (`gdi_raster_bitblt_fast32`) |
| GC, JS, idle | 5.1% (3.4% idle) | 4.5% (2.8% idle) |

The other guest workers show as 93–100% "other". They are parked in `Atomics.wait`, so they are blocked, not busy.

**With Glide (Deus Ex Training)** the guest worker is still 96% busy, and the work has moved:

- The µop tier drops to 23.1%.
- Threaded handlers take 33.3%, x87 outside the tier 21.8%, and decode/cache 12.7%.

The frame is now engine, game and UnrealScript code, and the tier covers it poorly. That is the next wall after the renderer switch (lever 4).

## Path B: box, fixed work (snapshot + replay, `--branch-clock`, 25 ms/batch)

**Snapshots.** Gameplay snapshots: `gp-deus.wasnap` at batch 1590 in Training, and `gp-unreal.wasnap` at batch 1540 in Nyleve.

**Replays.** Each replay re-plays the same walk input:

- Deus Ex: 1600..1990.
- Unreal: 1550..2290.

**Other runs.** Intro windows were replayed from the earlier snapshots: Deus Ex 450→800, the Unreal flyby 900→1800. The uop census is a separate full boot, because `--uop-census` changes the snapshot fingerprint.

### Per frame

| | Deus Ex intro | Deus Ex Training | Unreal flyby | Unreal Nyleve |
|---|---|---|---|---|
| Frames (Flip / BitBlt) | 351 | 207 | 1016 | 1539 |
| User CPU per frame | 89–94 ms | **~130 ms** | 82–99 ms | **~63 ms** |
| x86-64 instructions per frame | 1.5 G | 1.75 G | 1.1 G | 0.86 G |
| `_ftol` API calls per frame | 45 | **1925** | 550 | 330 |
| TlsGetValue + Get/SetLastError per frame | 3×224 | 3×258 | 3×256 | 3×256 |
| µop share of executed blocks | 85% | 83% | 79% | **64%** |
| µop service calls (x87 `$svc`, …) in window | 238 M | 487 M | — | 361 M |

**`_ftol` and the TLS calls.**

- `_ftol` goes through the MSVCRT thunk, about 400K calls in the Deus Ex window. It is only 0.2% of CPU (API handlers), but it is a dispatch exit from compiled code every time.
- The TLS triple is MSVCRT's per-call error bookkeeping. It is cheap.

### Ranked CPU share: box, gameplay

| Bucket | Deus Ex Training | Unreal Nyleve |
|---|---|---|
| µop tier | 68.6% | 63.5% |
| Threaded x86, non-FPU | 11.6% | 15.2% |
| x87 outside the tier | 6.9% | 12.9% |
| Decode, cache, translation | 6.3% | 4.4% |
| Present, blit, canvas | 2.4% | 1.9% |
| GC, JS, other | 3.7% | 1.5% |
| Win32 handlers | 0.2% | 0.2% |

### Which guest code: share of executed blocks by module (threaded entries + µop blocks)

**Deus Ex Training** (82.7% of blocks in the tier):

- softdrv 61.7%, core 15.7%, render 9.9%, engine 5.2%, extension 2.7%.
- Hottest µop programs:
  - `softdrv+0x10d42db0`, 135 M blocks. A 16-bit 565 saturating additive or translucent blend span. It uses `esp` as a data register and the masks `0xef7df` and `0x10820`.
  - `softdrv+0x10d364e6` and `+0x10d36403`, 72 M and 70 M. The MMX textured+lit RGB565 span loop, about 24 insns/pixel.
  - `softdrv+0x10d3eec0`, 27 M. The frame-clear `movq` fill.
- Threaded hot spots:
  - The `core.dll` UnrealScript VM and FVector operators at `+0x1012f0a5`, `+0x1013fa47` and so on.
  - `engine+0x1039a85c`.
  - The softdrv x87 span setup at `+0x10d272cb…`.

**Unreal Nyleve** (64.2% in the tier):

- softdrv 49.7%, render 22.0%, engine 13.8%, fire 6.8%, core 3.8%, galaxy 1.9%.
- Hottest µop programs: the softdrv palette-texel span at `+0x10922f70`, the 8→32-bit palette expand of the windowed DIB, and render span/lighting loops at `render+0x1081934a…`.
- **The top threaded blocks are all declined loop heads:**
  - `fire.dll+0x10412e00/2e/50`, 6.0–6.2 M entries each. The procedural fire/water texture loop, declined for `mov r8,r/m8`.
  - The softdrv perspective span setup at `+0x1091f32e/495/4b2/6e6/8ba/8d7`, 2.7–3.1 M entries each. Declined `head-unsupported` for `rol r32,cl`.

**Declines by form.**

- Unreal: `mov r8,r/m8` (12 heads), `rol cl` (4), `repne scasb`, `stosd o16`, `div`, `rdtsc`, `shld cl`.
- Deus Ex: `rdtsc` (12), `idiv` (7), `rol cl` (5), `div`, `imul`.
- Both also show 244–260 `no-backedge` heads, which are call-heavy engine code.

## Renderer choice: what is selectable

| | Deus Ex demo | Unreal SE |
|---|---|---|
| Drivers on disk | SoftDrv, D3DDrv, GlideDrv, OpenGlDrv, MeTaLDrv, SGLDrv | SoftDrv, GlideDrv, SglDrv |
| Current default | **Browser GlideDrv, CLI SoftDrv** (`browserIniSet`, since the renderers outcome below) | **Browser GlideDrv + StartupFullscreen, CLI SoftDrv** |
| Faster option | **GlideDrv: 2.8× in gameplay, measured** | GlideDrv, which needs a fix to `CacheItems!=NULL` at init |
| Other | OpenGlDrv plays the intro but crashes on Esc (open, see `unreal-family-demos.md`). D3DDrv reads back every Flip (earlier 11.2/s menu, 5.8/s Training). | Fullscreen SoftDrv gives no gain |

The CLI has no WebGL, so CLI Glide, OpenGL and D3D runs use the software GPU executor. In that executor `$d3d_shader_vm_*` takes 88% of the CPU and the CLI runs 2–7× *slower* than SoftDrv. Judge renderer choice in the browser only.

## Intros: cost and how to skip them

**Intro cost.**

- Both intros are in-engine maps, not video. They cost the same per frame as gameplay: a Deus Ex intro frame costs about 70% of a Training frame, and an Unreal flyby frame costs about 1.3–1.5× a Nyleve frame.
- **Deus Ex:** boot shows black until about batch 400, Eidos/Ion logos run to about 800, then the 3D logo plays. Esc goes straight to the main menu. After New Game → Training, "Loading" runs about 1030→1400 and gameplay starts about 1500.
- **Unreal** with a map argument: the log window shows until about batch 1300, and gameplay is reached by 1489. The flyby is skipped entirely.

**How to skip, per game.**

- **Unreal SE:**
  - The command-line map works. `Nyleve.unr?game=UnrealI.SinglePlayer -window` starts in the first level, skipping both the flyby and the menu.
  - Alternatively, set `[URL] LocalMap=` in `Unreal.ini`. That is untested; the stock value is `Unreal.unr`.
- **Deus Ex demo:**
  - A command-line map (`00_Training.dx`) and `[URL] LocalMap=00_Training.dx` were both tested, and **both are ignored**: the intro frames are hash-identical.
  - The skip is **Esc** during the logo, which is instant, followed by menu navigation.
  - For benchmarks, use the Training snapshot.

**Proposed, not applied.** Add a per-app launch setting in `lib/apps.js`, for example `skipIntro`:

- Unreal SE: append the first-level map URL.
- Deus Ex: a scripted Esc after the first DirectDraw flip.
- Benchmarks and `perf-*` windows should use gameplay snapshots, not intro batches.

### Outcome: renderer defaults (2026-12-10, scratch/runs/20261210T1500Z-unreal-renderers/)

Headful Chromium on the M1, Threads, muted, laptop load 20–80 (numbers are
floors). Game frames/s over a 20 s sample, median of 3 alternating reps. A Glide
arm counts `grBufferSwap`; other arms use the page guestFps (a D3DDrv flip is
two DirectDraw presents).

| Deus Ex demo, Training walk | frames/s | Correct? |
|---|---|---|
| GlideDrv (WebGL) | **11.5** (9.7, 11.6, 11.5) | yes: textures, HUD, Esc menu |
| D3DDrv (WebGL) | 14.2 (12.8, 14.2, 16.6) | **no**: world green and posterized, HUD fine (fixed later the same day, see below) |
| SoftDrv | 3.9 (4.2, 3.7, 3.9) | yes |
| GlideDrv on our software executor (`?d3d-renderer=software`) | 2.4 (1 rep) | yes |
| OpenGlDrv | — | **fails**: MessageBox "Critical Error: Ran out of virtual memory" (fixed later the same day, see below) |
| MeTaLDrv, SGLDrv | — | no backend |

| Unreal SE, Nyleve | frames/s | Correct? |
|---|---|---|
| GlideDrv (WebGL), fullscreen | **19.4** (23.7, 18.2, 19.4) | yes after the fixes below (HUD visible) |
| SoftDrv, `-window` | 9.6 (12.6, 8.2, 9.6) | yes |
| GlideDrv on our software executor | 2.5 (1 rep) | yes |
| SglDrv | — | no backend |

**Superseded for Deus Ex (2026-12-10, `scratch/runs/20261210T1740Z-deusex-d3d/`).**
The green world was a dropped stage-1 lightmap, and the OpenGlDrv OOM was
heap churn in the GL upload path; both are fixed (details in `deus-ex-demo.md`).
Re-measured: D3DDrv 32-bit 30.3 vs GlideDrv 22.8 frames/s, so the Deus Ex
page default is now D3DDrv at 32-bit colour. Unreal SE stays on GlideDrv.

Defaults: `lib/apps.js` `browserIniSet` (page only, `lib/app-files.js`
`iniSetForHost`) selects GlideDrv for both games; the CLI keeps SoftDrv
because it has no WebGL and would run Glide on the software executor at ~2.5
frames/s. `test/test-app-files-ini-set.js` pins the split.

The Unreal SE Glide startup assert had two causes, neither of them the TMU
memory report (that was already Type=0 fbRam=4 nTexelfx=1 tmuRam=4
Space=4194296, as on a Voodoo Graphics):

- `grSstWinOpen` refused three colour buffers (Unreal asks for
  `nColBuffers=3`). The 1998 GlideDrv retries only other refresh rates, and its
  failure path flushes the never-built texture cache: `CacheItems!=NULL`.
  Glide now triple-buffers (`src/09a8h-glide.wat`, `test/test-glide-abi.js`).
- WinDrv's WM_SIZE handler builds the viewport's frame buffer only while it is
  not fullscreen. Our first ShowWindow *posted* WM_SIZE to an overlapped window,
  so it arrived after GlideDrv had marked the viewport fullscreen, and Lock
  asserted `ScreenPointer`. Like Wine, the first show of an overlapped window
  now *sends* WM_SIZE then WM_MOVE (`$show_window_core`,
  `test/test-showwindow-secondary-top-size.js`).
- In the page the Glide frame was drawn at the window's client origin and lost
  its bottom rows (the HUD). A Glide layer on the window that holds the display
  now starts at the window origin (`lib/renderer.js` `_frameLayerOffset`,
  `test/test-gpu-layer-client-origin.js`).

## Top levers (ranked by expected gain)

1. **Deus Ex: make GlideDrv the default.** This is an `apps.js` iniSet change. **Done 2026-12-10 for the browser (outcome above).**
   - Measured **2.8× in Training** (7.1 → 20 frames/s) and 4.7× in the intro, on M1 under load.
   - Before switching, check Esc, menus and a Training walk-through on Glide, and check phone WebGL.
   - Headless tests of the app become slow, because the CLI has a software executor only. Keep a SoftDrv CLI arm for regression tests.
2. **Unreal SE: fix the GlideDrv init assert, then default to Glide fullscreen.** **Done 2026-12-10 (outcome above): 2.0× in the browser.**
   - The assert path is `FGlideTMU::Flush`, called from `UGlideRenderDevice::Init`, on an empty `FMemCache`. Check our `grSstQueryHardware`/`grGet` TMU RAM and `grTexMinAddress`/`grTexMaxAddress` answers to this 1998 Glide2 driver.
   - Expected about 2–3×, like Deus Ex. `fire.dll` and engine work remain.
3. **µop tier: accept `rol/ror r32,cl` and `mov r8,r/m8` heads.**
   - In Unreal these are 36% of all executed blocks, still threaded: the fire.dll texture loops and the softdrv span setup.
   - Threaded handlers, decode and translation are about 20% of Unreal CPU. Expect **~10–15% on Unreal SoftDrv** and ~3–5% on Deus Ex.
   - **Outcome (2026-12-10, uop-tier-design.md §36.4):** `rol/ror r32,cl` is lowered (kind 38, exact rotate flags). Measured −0.44% instructions on Unreal Nyleve, +0.02% on Deus Training (3 reps, same frames). The 36% was the whole threaded share, not these heads (~15% of threaded entries). The softdrv span heads now decline loop-too-big (132–160 insns); retry-ladder bit 8 compiles them but does not pay (+0.2%). `fire.dll`'s `mov r8,r/m8` is not a missing form: the texture code patches its own disp32 operands, so the volatile-code table refuses them; it needs a run-time-displacement operand (follow-up). Evidence `scratch/runs/20261210T1240Z-uop-int-forms/`.
4. **The engine and UnrealScript path: call-heavy and poorly covered.**
   - This path is threaded (Deus Ex `core.dll` is 44% of threaded entries) and full of x87 outside the tier.
   - Under Glide it becomes the frame: 55% threaded + x87, plus 13% decode.
   - Levers:
     - Trace through the FVector and `_ftol` thunk calls.
     - Move the remaining x87 forms (`fpu_exec_mem_plain`, `phys80_exchange`, PC24 FMUL) into the tier instead of `$svc`.
     - Inline `_ftol`, which runs 400K calls per Deus Ex window.
   - Expect 10–25% after lever 1.
   - **2026-12-11: PC24 arithmetic now stays in the tier.** Under D3DDrv the control word is `0x003F`, and every native x87 arithmetic arm used to exit to `$uop_x87`. `ux-pc24-bad` in 07d rounds natively when the f32 round trip is exact.
     - Measured on the Deus Ex Training walk on the box: −2.23% instructions and a median −2.5% cycles.
     - The threaded x87 in `core.dll` is still outside any program. That is the remaining part of this lever.
     - See deus-ex-demo.md, 2026-12-11.
5. **x87 service exits in SoftDrv itself.** These are 238–487 M `$svc` calls per window, and the x87 bucket is 7–13% of CPU. Expect ~5%.
6. **Small items.**
   - The frame-clear fill. The MMX fill fold was deleted by dcfefe9a1, and the fill is 10% of intro µop blocks.
   - Galaxy mixer code churn: 388K re-decodes and evictions on T3 in the intro.
   - Present, palette and GDI cost under 3% each.
   - Windowed vs fullscreen made no difference.

## Why

UE1 games picked their renderer per machine. Users with a 3dfx card got Glide at 30+ fps. A Pentium II without one fell back to SoftDrv, which on that machine was a hand-tuned MMX rasterizer drawing 512×384–640×480 at 15–25 fps.

We have been running both games on that fallback. Every pixel is drawn by guest x86 code: about 24 instructions per pixel for the lit span, plus additive blends, palette expansion and the frame clear. It all runs through an interpreter whose best case, the compiled µop tier, already covers 64–85% of the blocks. That leaves about 63–130 ms of CPU per frame even though presentation costs almost nothing.

The browser can already do what the 3dfx card did: Deus Ex on GlideDrv runs at about 20 fps on the same laptop. After that switch, the frame is the engine and UnrealScript code. That code is call-heavy x87 work that the tier compiles poorly, and it is the next thing to fix.

## Verdict census (2026-12-12, uop-verdicts)

Evidence: `scratch/runs/20261212T1100Z-uop-verdicts/`; design notes in
[uop-tier-design.md §40](../uop-tier-design.md). The histogram no longer
counts µop enters as threaded entries.

**Deus Ex Training walk, batches 1700..1800.** The tier runs 87% of the
blocks. Threaded instructions (81.5 M) by the block's verdict:

| verdict | share |
|---|---:|
| no-verdict | 51.8% |
| poor | 36.0% |
| loop-too-big | 7.8% |
| no-backedge | 3.2% |

- Much of **poor** was a scoring bug, now fixed (default-on): a trace
  leaving through a RET it cannot name credited no work. core.dll+0x1011a100
  (61 instructions) alone was 8% of the threaded instructions. After the
  fix, poor is 20.3% and threaded instructions are 65.5 M. On the box over
  1600..1990: −0.71% instructions, cycles neutral (8 reps).
- **loop-too-big** is softdrv.dll span loops (0x10d272cb, 0x10d27656). It
  clears with `--uop-retry-ladder=15`: −0.81% instructions, opt-in.

**Unreal SE Nyleve, batches 1800..1900.** This route needs an Enter at
batch 1492: the click at 1490 did not dismiss the first-run MessageBox on
the box. The tier runs 85% of the blocks. Threaded instructions (12.4 M)
by verdict:

| verdict | share |
|---|---:|
| poor | 59.2% |
| no-verdict | 24.2% |
| no-backedge | 10.0% |

The poor traces are 7–13 instructions long and exit into a shared `ret 0xc`
(core.dll+0x101011b0, 26% of threaded entries). The fix does not touch them.

## Why the no-verdict code is not compiled (2026-12-13)

From the gate-path census
([uop-tier-design.md §42](../uop-tier-design.md)):

**Deus Ex.**
- 63% of threaded work is `no-verdict`, and 97% of it arrives through a
  bump.
- The bulk sits at 8–32 bumps per epoch against a bar of 128. The
  leading would-be heads are core.dll 0x1011abd0 and 0x1011bxxx
  (UnrealScript natives).
- `--uop-hot-age=524288` takes no-verdict from 63% to 19%. Compiles
  triple, 44% of them recompiles after eviction, and the net is −0.9%
  instructions.

**Unreal SE.** Half of its no-verdict work (24% of threaded) is
desk-starved:
- core.dll 0x10105730, 0x10104ef0 and 0x10105bb0 are entered 170–260
  times per epoch and bumped about once;
- msvcrt 0x78009cb0 and 0x78009d1e are entered 520 times per epoch and
  never bumped.
They are reached through `call [mem]` and API returns, which return to
the `$run` desk (§37.8).
