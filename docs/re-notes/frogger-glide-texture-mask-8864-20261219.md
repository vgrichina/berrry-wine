# Frogger: complete EVEN texture sampling, bounded8864 — 2026-12-19

Evidence: `scratch/runs/frogger-glide-texture-mask-8864-20261219/`.
The real failure is a valid **EVEN=1, single 256×256 ARGB1555 image** being
rejected during drawing. The renderer now samples complete single-level
EVEN/ODD images, preserves their mask in cache identity, and downloads parity
chains with the documented host-to-TMU packing. The repaired original reaches
genuine default-demo gameplay, owned hops, scoring and water/respawn behavior.

This is Windows 98/Glide emulator compatibility work. Guest tracing, memory
observation and keyboard input implement the guest APIs faithfully; they do not
capture real user input or target systems. No CPU change, guest patch, INI seed,
DLL replacement, forced API return, hardware advertisement change, renderer
switch, Wine reference run or deployment is involved. Foreign Spel/FPU/uop/
Delphi work and all frozen media, maps, patches and RAW donors are preserved.

## Observed cause

Read the [8832 stale-EIP diagnosis](frogger-x87-store-8832-20261219.md),
[8784 logo](frogger-glide-logo-8784-20261219.md),
[8752 loader](frogger-render-dll-8752-20261219.md),
[8728 profile](frogger-profile-struct-8728-20261219.md) and
[8696 original media](frogger-original-demo-8696-20261218.md).
The first fresh original repeats the default six-member WinZip extraction,
normal installer close, post-exit Shell launch, original MRGLD16R DLL and 47
nonzero Glide lookups. The bounded read-only owning-Worker observer records:

| Item | Actual value |
|---|---|
| Owner | endpoint 3, slot 0, owning TID 1 |
| Public call 46 | `_grTexSource@16(0,1048576,1,7491544)` |
| Literal GrTexInfo | small=0, large=0, aspect=3, format=11, data=7360472 |
| Meaning | EVEN, one 256×256 square ARGB1555 level |
| Mipmap mode | disabled, `grTexMipMapMode(0,0,0)` |
| TMU0 combine | local RGB/alpha; RGB factor ONE |
| FBI color combine | `(3,1,1,1,0)` |
| Failure | first triangle, call 50; `$glide_fail` 8658 ← `$glide_texture` 8697 at `0x15a905` |
| Actual guest caller | CALL `005f808d`, stack return `005f8093` |

TexSource returned successfully. The selected descriptor and stored mask at the
trap match the entry. This is neither an unused/default TMU nor a genuinely
split mipmap chain. The reported `005f8006` FSTP remains a stale EIP; no CPU
repair is warranted. `baseline-glide.json`, `observer-controls.json`,
`observer.patch` and `runtime-audit.json` retain the actual evidence.

## Primary contracts and implementation

The [3Dfx Glide 2.4 Reference Manual, July 1997](https://www.bitsavers.org/components/3dfx/Glide_Reference_Manual_2.4_199707.pdf)
accepts EVEN, ODD and BOTH for texture source/memory/download calls (pp. 91,
104–105), and documents texture combiners (pp. 86–88). The
[3Dfx SST1 texture implementation](https://sources.debian.org/data/main/g/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/gtex.c)
validates those masks. Its
[platform-independent upload implementation](https://sources.debian.org/data/main/g/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/ditex.c)
advances the host pointer through every level, while each level download selects
its parity. Source URLs, retained bytes and SHA-256 are in `primary-contract.json`.
The existing 8784 PDF is referenced in place, not copied.

`src/09a8h-glide.wat` validates the descriptor first, then accepts a non-BOTH
image only when small=large and the mask selects that LOD's parity. The existing
complete-image decoder, sampler, palette, FBI and TMU combiners then receive its
real image. A selected single level has no missing mip to invent. Invalid masks,
ranges, wrong parity and unsupported multi-level split sampling still fail
explicitly. General split-chain/trilinear sampling is not implemented or claimed.
No mask is forced to BOTH, no extra mip is copied, and no LOD or TMU is disabled.

The full-chain upload previously copied the first `selected byte count` bytes
from the host. Distinct literal level colors proved that incorrect for a parity
chain. It now walks all host levels and copies only selected levels contiguously
to TMU RAM, using the existing overlap/cache invalidation. The already stored
mask now participates in cache equality. No additional feature family is added.

## Regression and build evidence

`test/test-glide-texture-mask.js` imports public Glide calls into an authored PE
and executes actual x86 CALLs, checking stdcall, nonvolatile registers, whole
code and stack guards. Independent literal RAM and pixel oracles cover:

- the exact failing EVEN/256/ARGB1555 descriptor;
- BOTH and correct EVEN/ODD at every LOD 0–8, with different adjacent-LOD colors;
- a spatially distinct ODD 2×2 image;
- a three-level BOTH chain, real LOD selection with known derivatives/bias,
  and independent literal level offsets;
- EVEN/ODD host-chain packing and neighboring RAM guards;
- same-address rewrite, cache reuse, palette replacement, unused descriptor,
  caller state restoration, actual Frogger modulation, close/reopen lifetime;
- zero/unknown masks, invalid range, wrong parity, unsupported split sampling
  and TMU bounds, each trap in a fresh process.

The exact baseline fails at `8697:0x15a905` in both direct software and the actual
production render endpoint's software mode. The fixed module passes both:
218 valid public calls per backend plus six isolated invalid controls each.
The test is discovered in the normal unit tier. These are software results,
not physical WebGL or 1997 hardware pixel-parity claims.

Full `flock /tmp/wine-build.lock bash tools/build.sh` passes through the run's
Node 24.22.1 wrapper. It reads pinned Git
`121f9bc86bdd788df7ed4e932ec8996dadee8a0d` plus the explicit owned Glide file,
excluding foreign WIP. All 163 compiler-input hashes, module, map and facts were
captured and verified **inside the lock**. Final module SHA-256:
`b59372cbd7f7279131713bb20012b28349b3f7ca6f7d151f144d40cff833a693`;
map SHA-256 `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
The baseline is byte-identical to the retained parent module. A final locked
build also uses the latest published main (including the Dink review-anchor
repair); published-build-coherence.json records that base and the module/map
identity comparison against the actual gameplay build. Concurrent host changes
only opt the optional performance verifier out by default; this run has no perf
HUD/verifier configured. Registry additions do not alter its explicit original
media route.

Glide 2/3 ABI/shared state, Glide host, software renderer (including independent
2-TMU combiners), logo and close-retirement neighbors pass. Two unrelated
JavaScript tests fail identically on baseline and candidate:
`test-glide-render-worker.js` expects an options object without the existing
`reusePresentation` field; `test-gpu-stream-context-retirement.js` expects a
closed-context error but gets an existing `vbuf` TypeError. Their byte-identical
failure logs are retained; they are not reported as passing or modified here.
The parent's one-of-400 MMX/FPU baseline mismatch is unchanged and unrelated.

## Original route, bounds and limits

Exactly two fresh originals are used. The failed diagnostic closes normally at
the host level, with native exit 1, Chrome exit 0 and no leaks. The reserved
repaired run has its own finite 600-second admission per the coordinator's
02:04:51 clarification; the old diagnostic scope/deadline stays closed. It is
admitted at 02:13:28 with 2,172,514,304 free disk bytes, 5,058,092 KiB available
RAM and all three existing emulator locks. Startup floors, 1.75 GB runtime guard
and 1.5 GB owner floor remain enforced. No third original or peer interruption.

The same original six files, normal WinZip install/post-exit Shell launch,
default Glide 640×480, settings, clocks and audio remain in use. The original
launcher starts `frogger.dat`; no replacement media or preset state is supplied.
The repaired draw returns and the real game renders an animated level.
Enter begins play; balanced trusted 100 ms Up, Right, Up presses show:

| Selected capture | Observation |
|---|---|
| `09-ordinary-title-enter.png` | frog on starting bank, score 0 |
| `10-owned-hop-up.png` | frog on moving log, score 5 |
| `11-hop-release-persists.png` | same log ride after key release; score 5 |
| `12-owned-hop-right-consequence.png` | second owned hop, score 10 |
| `13-owned-hop-up-water.png` | water/submersion consequence, score 15 |
| `14-water-respawn-persist.png` | respawn on starting bank, score 15 |

These captures were personally viewed alongside the trusted keydown/keyup and
runtime logs. No exact life-counter decrement is claimed. Early transition/menu
frames contain malformed overlaid geometry; the stable level is recognizable
and playable, so this is not a claim of complete visual compatibility.

Escape/Down/Enter opens the in-game Quit confirmation; declining resumes and
confirming ends the current game at Game Over. Enter there starts another game,
so that menu route is not claimed to exit Windows. At 02:19:43 the existing
renderer titlebar-close handler was invoked for the live Frogger window. It
queued WM_SYSCOMMAND/SC_CLOSE to the owning guest pump (no synchronous shadow
instance entry). The original guest then called ExitProcess(0), endpoint 3 /
TID 1. The 02:19:55 receipt shows all three hosts stopped, guest Workers retired,
game render Worker retired, memory released, no windows and shell Ready.
Only then was the browser controller stopped.
No host Stop precedes guest exit, and no forced-retirement warning is logged.
The receipt's UI stop-request flag is not a direct observation of the internal
forced-retirement field; that field was not separately sampled. Native exit 0,
Chrome exit 0/normal close, no leaks, all tracked PIDs absent and profile
removed are verified offline. The failed diagnostic remains closed with its
original honest failure status.

Chrome's ordinary WebGL creation fails and the production shared render Worker
uses its normal software fallback (`glRenderer=null`). Physical WebGL is not
available/validated here; no renderer switch is made. No CPU/FPS or speedup
number is claimed. The perf-suite entry remains **UNREADY for measurement**:
no eligible fixed-work window, restored snapshot, WARP replay or quiet-box CPU
measurement was earned. No benchmark box is created (ID/state/expiry/stop
receipt all null). Modules/maps/facts, explicit owned patch, selected captures
and original hashes are retained; Git is the source archive.
