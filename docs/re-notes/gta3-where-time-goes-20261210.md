# GTA III: where the gameplay time goes (2026-12-10/11)

Owner report: gameplay on Callahan Bridge at 2–5 fps in Safari (M1 laptop, WebGL, Threads).
Evidence: `scratch/runs/20261211T0250Z-gta3-perf/` (browser before `br-thr1`, `br-thr2`, `br-base2`, `br-base-lowload`; after `br-after1`, `br-after2`; box `box/`; scripts `scripts/`).
Safari automation is not enabled on the laptop; the browser numbers are headful Chrome
(ANGLE/Metal, real M1 GPU, muted, Threads). The earlier Playwright WebKit run
(`scratch/runs/20261210T1906Z-gta3-safari/`, 3.2 presents/s vs Chromium 7.8/s, headless
software GL) shows the same shape.

## Short answer

The render worker was not drawing. It was recompiling shaders. Steady-state gameplay
thrashed every guest-side GPU-stream resource cache in `09akg-d3d9-gps.wat`:

| cache (before) | size, policy | per presented frame, gameplay |
|---|---|---|
| vertex/index buffers | 64 slots, global round robin | ~240–650 buffer uploads (≈ every buffer, every frame) |
| textures | 256 slots, 8-probe window | ~90–190 texture *levels* re-uploaded |
| fixed-function T&L programs | 16 entries | 15–84 shaders re-emitted |

Each re-emitted shader is a new SHADER record. The WebGL executor compiled and linked it
again, and asked `getShaderParameter(COMPILE_STATUS)` and `getProgramParameter(LINK_STATUS)`
synchronously. On ANGLE/Metal each of those is a round trip that waits for the compile.
The guest worker then sat in `waitDrained` for the ring to empty.

Fixed (two commits, see below): headful Chrome gameplay on the bridge went from
**1.2 to 21.3 presents/s** on the same laptop, and the guest worker is now the bottleneck
(x86, with x87 about a fifth of it).

## Split of one gameplay second, before (headful Chrome, laptop, `br-thr2`)

Load average 72–137 on the laptop during this run (other agents' builds), so the absolute
fps is lower than the owner's; the *shares* are the finding.

| thread | busy | where |
|---|---|---|
| render worker (WebGL) | 47% of wall | `getShaderParameter` **60.8%**, `getProgramParameter` **26.2%**, WebGL calls 4.4%, executor JS 4.0%, transport 1.8% |
| guest worker (x86 + D3D8/9 front end) | 64% of wall | `waitDrained` (ring full / sync) **66.1%**, wasm (x86 emulation + d9g front end) 31.2%, postMessage/Atomics 1.5% |
| page | 7% of wall | worker RPC 24%, HUD 10%, present 9%, audio 8% |

Intro, less loaded (`br-thr1`): render worker shader/program status 67.7% of its busy time,
`texImage2D` 8.3%; guest worker `waitDrained` 57.8%, wasm 39.4%.

Waits other than the GPU ring did not show: thread sync, audio, streaming I/O and critical
sections together stay under 3% of the guest worker. The other GTA threads (CdStream, audio)
are idle most of the frame.

Per frame (HUD counters, gameplay): ~280 DRAWs, ~240 buffer uploads, ~107 texture levels,
15–84 shaders. 1.0–1.3 presents/s in this window.

## The fix (generic, any D3D8/D3D9 app on the GPU stream)

1. **Resource caches sized for a real scene and keyed by hash, not position**
   (`09akg-d3d9-gps.wat`):
   * buffers: 1024 slots, Fibonacci hash of the buffer object, 8-probe window, rotating
     victim that never evicts the buffer the current draw just bound;
   * textures: 2048 slots (was 256), same 8-probe window, rotating victim that skips
     pinned (bound-this-draw) slots;
   * fixed T&L: 128 entries hashed over key + shape + blend (was 16, linear).
   * **forget on free**: `$d3d9_resource_free` drops the texture/buffer from the cache,
     so a released object's slot and executor resource go away at once and a new object
     reusing the heap address cannot hit a stale slot.
   * New exit counters `cache-misses: buffer= texture= fixed-tl= fixed-ps= guest-vs=`
     (stats 90–94) on the `[d3d9-gps]` line.
2. **Linked programs shared by source** (`lib/gpu-stream-webgl.js`): programs are keyed on
   final VS + FS + attribute layout; a SHADER record with the same IR reuses the linked
   program (refcount). Released programs are retired into a bounded LRU (256) instead of
   deleted, so an app that releases and recreates the same shader pays no relink.
3. **No compile-status round trip on success** (`lib/gpu-backend.js`): only `LINK_STATUS`
   is queried; shader info logs are read only when the link fails. Errors keep the
   compile log text.

No change to the x86 interpreter or µop tier, so no native disassembly comparison applies.

## Numbers after

### Box (headless, `--d3d9-gps=software`, 4 vCPU, perf stat)

Window: Callahan Bridge snapshot (batch 226000 on the route from `g3route.sh`), Up held,
3000 batches. Same route, two builds (base `194c2271d`, patched). Three repeats each.

| | base | patched | |
|---|---|---|---|
| instructions:u, 3000-batch window | 230.5 / 230.7 G (first run 288 G, cold) | 223.2 / 223.5 / 223.8 G | −3% |
| task-clock | 47.4 / 48.2 / 50.4 s | 38.7 / 40.2 / 41.8 s | **−17%** |
| wall (r1) | 37.0 s | 29.7 s | −20% |
| texture levels uploaded / present | 191 | **2.0** | |
| shaders emitted / present | 25 | **2.0** | |
| buffer uploads / present | 654 | **44** (cache misses 4.6/present; rest are dynamic-VB content changes) | |
| draws / present | 24 | 24 | same scene |

Snapshot-load cost alone (2-batch run) is in each number: base 43.7 G / 21.0 s,
patched 52.3 G / 19.1 s (the larger caches are restored). Net of it the window is
187 G → 171 G (−8%), 28 s → 21 s task-clock (−25%).

Captures `box/base-w3000.png` and `box/new-w3000.png` are the same frame (player running
on the bridge, HUD, radar).

The box executor is the software rasteriser, which pays per upload in memory copies, not
in shader compiles, so the box shows the guest-side and upload half of the win. The
shader-compile half only shows in a browser.

### Browser smoke (headful Chrome, laptop)

Same driver (`scripts/g3-browser.cjs`, `?app=gta3&threads&debug&perf`, Enter through to
New Game, Up held once the player has control), same laptop minutes, base = the parent of
the two fix commits built in a second worktree. Control starts at ~103 s in both.

| window after control | base `br-base2` (load ~8) | patched `br-after2` (load 13–16) |
|---|---|---|
| clean 10 s, presents/s | **1.20** | **21.3** |
| under CPU profiler | 0.39 | 19.7 |
| counts window | 0.90 | 18.1 |
| shaders emitted / present | 61 | 8.6 (clean), 3.7 (counts) |
| texture levels / present | 111 | 4.5 (clean), 1.7 (counts) |
| buffer uploads / present | 277 | 67 (2.3 cache misses; the rest dynamic content) |
| Chrome trace, 16–22 s | 0.25/s (`br-base-lowload`) | 20.0/s (`br-after1`) |

Before control, in the bridge cutscene, both builds run ~25–29 presents/s: the collapse
starts when the gameplay camera brings the bridge scene's full working set in.

After, the split of the gameplay second has moved off the GPU path:

| thread | busy | where |
|---|---|---|
| guest worker | **87.5%** | wasm 93.3% (`$uop_fast` 17.6%; x87 `$th_fpu_mem_ro`, `$fpu_exec_reg`, `$th_fpu_reg`, `$fpu_exec_mem_plain`, `$fpu_pc24` together 19.5%), worker RPC 5.4% (`waitForResponse`), `waitDrained` gone |
| render worker | 15.9% | WebGL executor JS 50%, transport 21%, WebGL calls 13.5%, `getProgramParameter` 4% |
| page | 8.8% | worker RPC, HUD |

So the game is now guest-x86 bound, at about 20 presents/s on the M1 under moderate load.

## Hot x86 and µop coverage (patched, gameplay window)

Patched build, main thread, batches 226500–228500 from the bridge snapshot, Up held
(`box/wa-new/hist.log`, `hist.json`, `hot-blocks.txt`). 18.7 M interpreted handler
dispatches, 13975 distinct blocks, flat profile (top block 1.27%).

* **x87 is 26.6% of interpreted dispatches**: `$th_fpu_mem_ro` 11.9%, `$th_fpu_reg` 11.9%,
  `$th_fpu_mem` 2.8%. RenderWare's matrix/vector code and the game's physics are x87.
* `$th_uop_enter` 4.1%: the µop tier runs the long loops (top live programs ~950 blocks per
  entry at 0x50b8c3/0x50b900/0x50b8d2) but most hot code is short calls.
* Hottest block 0x5c4f80 is the MSVC CRT `_getptd` (TlsGetValue through the IAT, init path
  only on NULL): ~25 calls per batch, one Win32 thunk round trip each.

µop census (fresh boot along the same route with `--uop-census`, `box/census-new/`;
`--uop-census` changes the snapshot fingerprint, so it cannot load the bridge snapshot):
2698 compiles over 2065 heads (23.5% repeat compiles, 11 flushes), 2147 installs, 239
retired poor. Declines: no-backedge 448 heads (their unsupported form is `ret`/`ret imm`:
call-heavy code), call-indirect 41, head-unsupported 32, loop-too-big 29.

## Next levers

1. **Fixed-function pixel shader cache** (32 entries, round robin) is now the only cache that
   still misses every frame (5 misses / 29 presents in the window; cheap, but the same
   hashing applies).
2. **Dynamic vertex buffers**: the remaining 44 buffer uploads per present are content
   changes (LOCK_DISCARD/NOOVERWRITE streams). Upload only the locked range instead of the
   whole buffer.
3. **Guest worker x86** (deusex-perf is working on x87 PC=24 in the µop tier as of 2026-12-11; `$fpu_pc24` is 2.9% here): with the render worker no longer compiling, the guest worker's
   own wasm time (≈31% of it before) is the next ceiling. x87 is a quarter of the
   interpreted dispatches; the µop tier takes x87 tier-first (the x87 folds were deleted
   2026-12-10), so x87 coverage in 07c/07d is the lever, followed by the `ret`/call-shaped
   heads the tier declines as no-backedge.
4. `_getptd` → TlsGetValue: already a WAT handler (no host crossing), so what is left is the
   generic thunk-zone dispatch per call; worth measuring how much of `$win32_dispatch`
   a trivial API costs before optimising it.
5. Sampler/vertex-layout state objects in the executor are still rebuilt per draw
   (`_setBlend` 1.4% of render worker busy); small.

## Verdict census (2026-12-12, uop-verdicts)

Evidence: `scratch/runs/20261212T1100Z-uop-verdicts/`; design notes in
[uop-tier-design.md §40](../uop-tier-design.md).

**Census setup.** A snapshot cannot carry `--uop-census`: the flag is in the
run-config fingerprint. So the census ran from boot over uop-evict's route
(`scripts/g3cen.sh`), batches 216000..218000.

**Where the blocks go.** The tier runs 55% of the blocks. Threaded entries
by verdict:

| verdict | share |
|---|---:|
| no-verdict | 71.6% |
| poor | 19.3% |
| no-backedge | 3.6% |
| call-indirect | 2.8% |

The leading call-indirect heads are exe+0x5c4f80/88.

**The fix.** It is now default-on: EXITR exits credit WORK. With it, poor
falls to 14.7%. On the drive snapshot over 215000..225000 (10 reps per arm):

| metric | change |
|---|---:|
| instructions | −0.98% |
| cycles, mean | −4.2% |
| cycles, median | −2.3% |

Instructions are bimodal between runs (48.5–49.0 G or 52 G), so read these
numbers as "not worse".
