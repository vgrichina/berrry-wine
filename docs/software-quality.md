# Software renderer quality options

The WAT software executor (`gl-gps=software`, the D3D9/GL "Software" GPU
choice) is bit-exact by default. Recorded frame hashes, CI snapshots and every
headless run depend on that. The options here trade image quality for speed.
They are off unless the user asks for them, and each one is picked once per
draw at sampler bind time. No per-pixel branch tests them.

## How to select

| Where | Form |
|---|---|
| URL | `?sw-quality=exact` \| `fast` \| `fastest` \| a flag number `0`..`31` |
| index.html | "Software quality" select next to the GPU select (app default / exact / fast / fastest) |
| per app | `softwareQuality: 'fast'` in the app's `lib/apps.js` entry (no app sets one) |
| CLI | `node test/run.js --app=... --gl-gps=software --sw-quality=fast` |
| JS | `new Device({ softwareQuality })` in `lib/d3d9-software-backend.js` |

The order of precedence:

1. the URL / select (`WineD3D.softwareQuality`);
2. the app entry;
3. `exact`.

An unknown name or a number outside 0..31 throws. It does not fall back
quietly. The value goes through `host-imports` into every GPU-stream bridge,
then to the local software executor or the render Worker's (`open.softwareQuality`).

## Flags (WAT global `$d3d_sw_quality`, `d3d_shader_vm_set_quality`)

| Bit | Effect | Where applied |
|---|---|---|
| 1 | POINT mag/min filter instead of LINEAR | `$d3d_shader_vm_bind_texture`, `..._bind_texture_mips` |
| 2 | LINEAR mip filter becomes POINT (nearest mip level) | `..._bind_texture_mips` |
| 4 | +1 LOD bias (one mip level smaller) | `..._bind_texture_mips` |
| 8 | constant-W triangles: one 1/W for the whole triangle, and a varying with the same bits at all three vertices is that value times 1/W, skipping interpolation | 09ah `$d3d_software_step` (op-major batch path) |
| 16 | bilinear taps lerped as 0..255 and scaled by 1/255 once, instead of dividing every tap by 255 first | 09ag `$d3d_shader_vm_sample_quad` |

Bits 1, 2 and 4 rewrite sampler state, so they equal the exact rasterizer
drawing the relaxed state. Bits 8 and 16 relax arithmetic instead. Their
pixels are within one 8-bit step of exact, except where a 1-ulp texture
coordinate lands on a texel boundary under nearest sampling; see the table
below. They are **flag numbers only**. No preset includes them, because
neither one measured a gain.

The Device sets the flags at the start of every `prepareBatch`, before any
sampler bind, so an exact draw that follows a fast one is exact again. The
sampler record is the only state they change. The rasterizer and the shader VM
run unchanged, and so does every other sampler state the guest set.

Presets: `exact` = 0, `fast` = 1, `fastest` = 7.

`test/test-d3d-software-quality.js` pins the behaviour:

- exact == flags 0;
- fast == the exact rasterizer given POINT filters, and differs from bilinear;
- an exact draw after a fast one is exact;
- fastest == POINT/POINT-mip/LOD bias 1;
- flag 2 alone == POINT mip;
- bad values are refused.

## Measured (Quake II demo, box, fixed windows)

Box `bx_7bnrnv2c` (AMD EPYC, 4 vCPU). `tools/perf-quake2-active.cjs`, with
fixed windows of batches 1006-1507 at 20 ms ticks and `--no-threads`:

- **menu** (`--menu`): 751 executor presents per window;
- **gameplay** (`+map demo1` with scripted motion): 225 presents.

Each arm boots its own snapshot, because `--sw-quality` is part of the
snapshot run-config fingerprint: a guest could read pixels back. Counts are
from `perf stat` over the window only. The image metric compares the window-end
640x480 render target against the exact arm.

User CPU on this host swung +-30% between identical arms (cycles per
instruction 0.26-0.36, noisy neighbours after a resume), so the speedup
column is **retired instructions**. The noise band of repeated identical arms
is +-0.6%.

| Arm | Flags | Menu instructions vs exact | Gameplay instructions vs exact | Menu image | Gameplay image |
|---|---|---|---|---|---|
| exact | 0 | 1162.3G (2 arms) | 541.8G (3 arms) | reference | reference |
| point filter (`fast`) | 1 | -2.2% | -2.4% | PSNR 45.9 dB, max err 115, 63% px differ | PSNR 40.7 dB, max err 46, 83% px differ |
| point mip | 2 | +0.6% (noise) | -1.2% (noise: image identical) | identical | identical |
| +1 LOD bias | 4 | +0.3% (noise) | +0.1% | identical | PSNR 43.9 dB, max err 51, 15% px differ |
| `fastest` | 7 | -2.5% | -2.3% | PSNR 45.9 dB, max err 115 | PSNR 39.7 dB, max err 59, 84% px differ |

What the numbers say:

- **Point mip and LOD bias buy nothing on Quake II.** ref_gl already uses
  `GL_LINEAR_MIPMAP_NEAREST`, so a LINEAR mip filter never occurs and
  flag 2 changes no pixel. The menu pics have no mips. The LOD bias
  shrinks the texture footprint by 4x on biased draws. That moved neither
  instructions nor L1 misses (gameplay L1 misses 1.30G against 1.26-1.40G
  exact), so texture cache footprint is not what the executor waits on.
- **The point filter saves ~2.3%.** The interior bilinear fast path (same
  commit series) already made bilinear cheap. What remains per pixel is
  the shader VM dispatch, rasterizer step and blend/output, and no sampler
  option touches those.
- **Browser (laptop M1, load 22-55, single sample each):** menu presents/s
  were 7.06 for exact and 7.19 for `fast`, within noise.

### Bits 8 and 16 (measured 2026-12-10, after the op-major batch work)

Box, same module (k1), own boot per arm. Instructions are over the same
fixed windows. Image difference is the window-end render target against
the exact arm of that module. Q3 is q3dm1 (`tools/perf-quake3-active.cjs`).

| Flags | Menu instructions | Gameplay instructions | Menu image | Gameplay image | Q3 image |
|---|---|---|---|---|---|
| 0 | 781.7G | 404.2G | reference | reference | reference |
| 8 | 797.7G | 403.4G | max err 1, 38 px, PSNR 92.0 dB | max err 87, 7 px, PSNR 63.2 dB | identical |
| 16 | 799.8G | 401.0G | max err 1, 29 px, PSNR 93.2 dB | identical | max err 1, 1 px, PSNR 107.8 dB |

Separate boots of the same module differ by about 2-3% in window
instructions here, so neither bit moves the game windows. bench-raster
(`--sw-quality=N`, instructions and cycles per covering draw, median of 3,
(reps5-reps1)/4) agrees:

| Arm | flags 0 | 8 | 16 | 24 |
|---|---|---|---|---|
| q2conback instructions | 0.415G | 0.404G | 0.411G | 0.402G |
| trilinear instructions | 0.304G | 0.292G | 0.295G | 0.293G |
| q2fade instructions | 0.257G | 0.252G | 0.254G | 0.255G |

These are 1-4% fewer instructions per draw. Cycles per draw on the shared
box (0.087-0.126G) scatter by more than that, both up and down.

- **Bit 8** saves one interpolation and one divide per quad, and one
  interpolation per constant varying. That is small next to the coverage,
  batch and output work that every quad still pays for.
- **Bit 16** trades three divides per lane for one multiply. The divides
  were not on the critical path of the batch.

The 87-level gameplay outliers under bit 8 are the 1-ulp boundary case. A
constant texture coordinate that interpolates to x.0 - 1 ulp exactly snaps
to the other texel.

So the presets exist and are correct, but today they buy ~2%. They become
worth more when the rest of the per-pixel path is cheaper, for example
fixed-function kernels (`docs/shader-vm-tier.md`).
Screenshot pairs: `scratch/runs/20261210T1545Z-q2-menu/box/ab/*/end.png`.

## Candidates not built, and why

- **Render scale** (a lower internal resolution) was dropped at the owner's request.
- **Skip fog / specular.** Quake II's software path uses neither, so on the
  measured app the option would have no effect. It belongs in 09ah's
  `bind_fog`, and should be built when an app that uses fog is measured.
- **Per-span perspective** (divide per 8/16 px span instead of per pixel)
  lives in 09ah `$d3d_software_step`. The tiled raster work
  (`src/09ah2-d3d-tiles.wat`) owns that loop now. Add it as a flag there.
- **16-bit colour / dither off.** The executor renders 8:8:8:8 and has no
  dither stage, so there is nothing to turn off.
- **Relaxed math** (FMA, approximate RCP/RSQ, plain min/max) needs
  relaxed-simd ops the vendored WATX compiler does not have, and that needs
  the owner's sign-off. See `docs/shader-vm-tier.md`, "Fast mode".
