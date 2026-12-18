# UT99 (ut348_demo) where time goes (2026-12-14, ut99-perf)

The 2026-12-14 fps sweep (`scratch/runs/20261214T2040Z-fps-sweep`) measured
`ut348_demo` on OpenGlDrv in headful Chrome with Threads: median 30.0 fps,
p10 19.1. The guest main worker was busy 974 ms of every second, so the game
is bound by x86 emulation. Rendering is not the limit.

Evidence: `scratch/runs/20261214T2300Z-ut99-perf/` (`result.json`).

## Fixed-work route (box)

The route is `DM-MorpheusDEMO -window` with `--gl-gps=null --branch-clock
--cpu-blocks-per-second=15000000 --batch-size=200000`:

1. A click at batch 450 starts a five-player deathmatch. The bots are Archon,
   Alarik, Dessloch and Ares.
2. After that the player turns in place (`relmousemove`) and fires every
   150 batches. Walking forward from the spawn falls off the roof.

The snapshot is saved at batch 540. The measured window is batches 600..1200:
476,036,296 blocks, 13,713,346 API calls and the same GL stream hash in every
arm. Use `instructions:u` from `perf stat` with the
`tools/perf-window-preload.cjs` fifo. Reps agree within about 0.1% (control
341.77–341.96 G).

The scripts are in the run's `scripts/`: `wargs.js` (workload `u9`), `ab.sh`
and `frametime-preload.cjs`.

## Time split (perf record, window 600..1200)

| Bucket | Share |
|---|---:|
| µop tier (`$uop_fast` alone 28.5%) | 40.0% |
| Threaded handlers | 26.5% |
| x87 outside the tier | 5.7% |
| GL front end (WAT) | 5.2% |
| Hot gate (`$bx_hot_bump`) | 3.8% |
| g2w | 3.4% |
| JS host (`gpu-stream.js` execute 2.1%) | 2.1% |

The top named functions after `$uop_fast` are `$th_fpu_mem_ro` 4.6%,
`$th_load32_rop` 3.4%, `$th_store32_rop` 2.4%, `$bx_hot_bump` 2.4% and
`$th_uop_enter_opt` 1.8%.

### µop census (window 600..700, before the gate)

- **Coverage:** 71% of window blocks ran in the tier, at 106 ops per enter,
  with 191 live programs.
- **Hottest ops:** LDX32 19.7%, STX32 9.3%, MOV 8.2%, ADDI 5.2%,
  XARM32 4.5%. The x87 ops together are about 13%. There are no SSE sites.
- **Retry ladder:** 195 retried.
- **Calls:** 17.8 M call-exits, of which 15.8 M are PIC misses.
- **TLB:** 53.7 M hits, 1.56 M fills, 4.15 M re-guards.

### Threaded remainder

26.75 M entries in the window, split by verdict:

| Verdict | Share of entries | Share of instructions |
|---|---:|---:|
| no-verdict | 27% | 56% |
| poor | 10.5% | 30% |
| no-backedge | 13% | 9% |

This code is Core.dll / Engine.dll small math and UnrealScript natives:
call-heavy, one block per entry. It is the generic CALL/RET lever's ground,
not a per-game fold.

### x87

x87 is 12.8% of threaded instructions. 92% of it is in Core.dll, nearly all on
the 06 fast path. The common forms are fmul m32, fld m32, faddp and fxch, in
the dot product and the 4x4 transform. No hot service loop stands out for a
Heroes III-style fold.

## What sets the p10

The frame-time log (`frames-u9.tsv`, box, before the gate) shows frames at
p50 25.9 ms and p90 35.5 ms.

The slowest 10% of frames compared with the rest:

| Per frame | Slowest 10% | Rest |
|---|---:|---:|
| CPU time | 42.5 ms | 18.8 ms |
| Blocks | 621k | 542k |
| API calls | 9.1k | 8.1k |
| Draws | 107 | 94 |
| GC | 0 | 0 |
| Evictions | 0 | 0 |
| Installs | about 1 | about 1 |

So the slow frames are simply heavier scenes, with more x86 work per frame,
on a guest that is already saturated. There is no stall, GC or recompile
spike to remove. Any per-frame cut in x86 cost lifts the p10.

The browser sweep shows the same thing: fps per 2 s interval ranges from 18
to 62 and tracks the scene. The other threads' "2000 ms/s" is time spent
waiting, not CPU.

## Lever landed: per-app µop gate

`uopGate: { age: 524288, arenaMb: 12 }` uses the §51 knob, as on
`deus_ex_demo`. All results have identical blocks, API calls and GL hash.

| Arm | instructions:u | vs control |
|---|---|---:|
| Snapshot, control | 341.77–341.96 G | — |
| Snapshot, arena 12 MB alone | 341.89–342.74 G | null |
| **Snapshot, gate 524288 + arena 12** | 316.96–317.59 G | **−7.3%** |
| Snapshot, gate 32768 K=64 + arena | 319.74–319.99 G | −6.4% |
| From boot, `--no-app-uop-gate` | 309.94 / 309.94 G | — |
| **From boot, gate** | 298.45 / 295.83 G | **−4.1%** |

The from-boot run is the check that matters: Unreal SE lost from boot in
§51. The gate wins there too.

Other apps are untouched by construction, because the change is per-app data
in `lib/apps.js`. Deus Ex and UT2003 keep their own gates.

### Gate variants on the snapshot

These are 3 interleaved reps. The G arm is repeated as Z, the null arm.

| Arm | instructions:u | vs G |
|---|---|---:|
| G = age 524288 + arena 12 | 317.13–317.76 G | — |
| Z = G again | 317.39–317.68 G | null band ±0.1% |
| G2 = age 262144 | 318.31–319.61 G | +0.4% |
| G4 = age 1048576 | 315.89–316.73 G | −0.37% |
| GP = G + `--uop-poor-work=8` | 312.99–313.29 G | **−1.4%** |

Two variants are not landed:

- **G4.** It is barely outside the null band, and it has no from-boot check.
- **GP.** It is the next candidate. The poor-trace floor is not part of
  `uopGate` today: it would need plumbing in `test/run.js` and in the
  browser's `wine.uopGate` path, plus a from-boot A/B. In §40.5 it was
  neutral for UT2003 and Deus Ex.

### µop census with the gate (window 600..700)

- **Coverage:** 67.3 M of the window's blocks ran in the tier, against 55.7 M
  before the gate. There were 5.8 M enters at 106.6 ops each, and 926 live
  programs instead of 191.
- **Op mix:** unchanged. LDX32 19.2%, STX32 9.2%, MOV 8.1%, XARM32 4.8%.

The gate wins by tiering more of Core.dll's medium-hot code. Each op is no
cheaper.

## Renderer

These were measured from boot, ungated, over the same window.

| Driver | Instructions per present | API calls per present |
|---|---:|---:|
| OpenGlDrv | 472.6 M | 7444 |
| D3DDrv (DirectX 6 immediate mode) | 447.0 M | 2867 |

D3DDrv costs 5.4% less per frame. Its software render is correct (`d3d-sw-*.png`).

On the GPU path, the D3D executor (`[d3dim-gps]`) now reads nothing back:
1603 flips with 0 readbacks. So the 2026-11-14 "D3DDrv 13 fps (Flip readback)"
figure in `lib/apps.js` is stale.

Switching the default driver is a visual and controls decision, and it needs
its own browser A/B. It is not landed here.

## Browser re-measure (headful Chrome, Threads, load 4–8)

Setup:

- Same shell and arguments as the sweep: `DM-MorpheusDEMO -window` set by
  eval, launch, 75 s, fire click.
- Then 50 s of WASD play, because UT99 now ships modern controls (d964db023).
- The control arm sets `wineApps.APPS.ut348_demo.uopGate = null` before
  launch.
- Driver: `scripts/brab.sh`.

Holds, in run order:

| Hold | Median fps | p10 fps | Guest ms per present |
|---|---:|---:|---:|
| gate 1 | 34.3 | 24.5 | 28.1 |
| control 1 | 33.8 | 26.7 | 28.8 |
| gate 2 | 38.6 | 29.5 | 24.9 |
| control 2 | 40.5 | 30.0 | 23.8 |

Every hold beats the sweep's 30.0 / 19.1. The gate-vs-control difference is
inside the spread between holds of the same arm. Each hold walks into
different scenes, so the free-play route moves the median by ±3 fps. That
hides the box's −4.1%, which is about 1.3 fps.

The guest worker stayed saturated in every hold, at 961–964 ms/s. The box's
fixed-work number is the evidence for the gate. The browser run only shows
that it does no harm.

## D3DDrv vs OpenGlDrv in the browser (2026-12-14, run 20261215-browser-pass)

Same route as above (`scripts/ut.sh`). The D3D arm sets the three
`Engine.Engine` render devices in the iniSet to `D3DDrv.D3DRenderDevice` by
eval before launch. Three holds per arm, alternated, load 4-9.

| Driver | fps median (3 holds) | p10 | guest ms/present |
|---|---|---|---|
| D3DDrv (`getD3dimBridge`) | 33.8, 38.0, 34.3 | 17.7, 25.7, 27.0 | 27.6, 23.0, 27.6 |
| OpenGlDrv (`getGlGpsBridge`) | 35.0, 29.5, 30.5 | 27.6, 19.5, 19.5 | 27.7, 32.4, 31.6 |

- D3DDrv renders correctly: world, lightmaps, bots, muzzle flash, HUD and
  the damage flash all draw.
- It is brighter than OpenGlDrv. Compare `ut-d3d-r3/k0.png` with
  `ut-gl-r3/k0.png`, which happen to be almost the same viewpoint. This
  looks like the drivers' different gamma or brightness defaults, not a
  missing pass.
- Its mean median fps is about 11% higher and its guest ms per present about
  15% lower. That is the same direction as the box's −5.4% instructions,
  but it is inside the ±3 fps spread of this free-play route.
- WASD and mouse look work with both drivers.
- The "D3DDrv ~13" note in `lib/apps.js` is stale.
- Recommendation: D3DDrv is a reasonable default. Before switching, check
  the brightness against a real-hardware UT99 screenshot, or set
  `[D3DDrv.D3DRenderDevice]` gamma to match.

## Next levers

- **`--uop-poor-work=8` for this app:** −1.4% on the snapshot. It needs a
  `uopGate.poorWork` field and a from-boot A/B.
- **D3DDrv as the default driver:** −5.4% instructions per frame. Its GPU
  path no longer reads back. It needs a browser visual check.
- **The generic CALL/RET and indirect-call levers** for the 56% of threaded
  instructions on the no-verdict path. That work belongs to spel-generic.

2026-12-15 D3D vs GL: D3DDrv's extra brightness is authentic. D3DDrv sets a `pow(x, 0.8)` gamma ramp for Brightness 0.5, and 348 OpenGlDrv has no gamma code. From boot over 600..1200, D3D costs +2.9% instructions per frame (the snapshot window above gave −5.4%), so the two drivers cost about the same. Per-call and per-draw overheads that are ours, with proposals: [d3d-gl-discrepancy-20261215.md](d3d-gl-discrepancy-20261215.md).
