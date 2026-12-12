# Tomb Raider II demo (Venice)

Core Design's 1998 Windows playable demo, `tr2_demo_02.exe` from
tombraiderchronicles.com, a WinZip SFX opened with 7z without running it.
Provenance and hashes: `test/binaries/candidates/tomb-raider-2-demo/provenance.json`.
Registry id `tomb_raider_2_demo` (localhost-only).

- `game/TOMB2.EXE` 909,824 bytes, sha256 `0811efa8...33aa`, entry `0x459630`.
- Data: `DATA\DEMOPC.DAT` (script) and `DATA\BOAT.TR2` (the Venice level),
  mounted at `c:\DATA\...`. `readme.txt` and `Settings.lnk` are not needed.
- Imports DDRAW (DirectDraw2 + IDirect3D2), DINPUT, DSOUND, WINMM and
  COMCTL32, which it uses for its options property sheet. The real
  comctl32.dll from `test/binaries/dlls` loads through `lib/dll-registry.js`.
  Without it (a fresh worktree is missing the gitignored DLLs) the sheet
  falls back to WAT stubs and looks like a wizard.

## Route (headless, default 200 ms/batch clock)

```
node test/run.js --app=tomb_raider_2_demo --quiet-api --quiet-blocks \
  --max-seconds=60 --max-batches=26001 --stuck-after=0 --no-close \
  --input=700:mousedown:379:398,720:mouseup:379:398,\
21000:keydown:37,22500:keyup:37,22600:keydown:38,26000:keyup:38,26000:png:out.png
```

| batch | screen |
|---|---|
| ~10 | options property sheet (Graphics tab: Hardware 3D Acceleration, 640x480 High Color, Z Buffer) |
| 700 | **mouse** click on OK at (379,398). `--input=N:dlg-cmd:1` reaches the sheet's hwnd but does not close comctl32's own property sheet. |
| ~6000 | Venice alley, Lara idle. No title menu in this demo. |
| 21000+ | Left turns her round to face the camera; Up then runs her down the other alley, where a doberman attacks and the health bar appears |

No emulator change was needed: it ran on origin/main 9c9dc59d, which already
had the TR3 fixes (MOV r32,CRn, the ACM driver enumeration, the D3D ZENABLE
default). Holding Up from the start position moves her only a step and then
she stops facing the slope ahead (not investigated); turning first and then
running is the clean movement check.

## Not evaluated

Audio, FPS, browser.

Evidence: `scratch/runs/20261005T224500Z-tomb-raider-2-demo-claude202b4b39-venice-fcf8f2f1`.

## Performance: why it is slow, and which settings help (2026-11-14)

Evidence: `scratch/runs/20261114-tr-perf/` (commit 522ab4035, canonical wasm
sha256 `e017b4a4...`, profiled with a `--names` build of the same source,
`wa.named.wasm`). Headless M1, laptop at load ~10-12, so only same-run ratios
and large effects below are trusted. Fixed work = batches 7000..10000 of the
route above with `--tick-ms-per-batch=2` (Lara idle in the alley, 91 frame
ends in every 640x480 arm). `--cpu-window` user+sys CPU; never fps.

**Settings live in `HKCU\Software\Core Design\Tomb Raider II\System`**
(written by the options sheet on OK; nothing in lib/apps.js seeds them):
`RenderMode` (2 = Hardware 3D Acceleration, 1 = Software 256 Colour),
`PerspectiveCorrect`, `Dither`, `ZBuffer`, `BilinearFiltering`,
`TripleBuffering`, `FullScreen`, `FullScreenWidth/Height/BPP`, `WindowWidth/Height`,
`DontSortPrimitives`, `TexelAdjustMode`, `Disable16BitTextures`, `FlipBroken`.
Defaults after OK: HAL, 640x480x16, Z, dither, bilinear, perspective all on.
`--reg-import` of an edited `--reg-export` applies them (generator
`reg-variant.js` in the run folder). The sheet's mode list is ours
(`$handle_IDirectDraw_EnumDisplayModes`): 320x200 8-bit and 640x480 and up,
each listed twice; there is **no 16-bit mode below 640x480**. Forcing
`FullScreenWidth/Height` to 320x240 or 512x384 in the registry still runs
640x480 and draws every texture with wrong colours (m-320.png / m-512.png):
an unlisted mode is not a usable setting.

| Arm (CLI) | CPU, 3000-batch window | per frame | Note |
|---|---|---|---|
| WAT software raster (CLI default), defaults | 2.46-3.3 s | ~29-36 ms | raster ~62% of CPU |
| same, bilinear/perspective/dither off (`lowq`) | | | raster -15% (profile ratio); single toggles within noise |
| game Software 256 Colour renderer (`RenderMode=1`) | 1.18 s for **8** frames | ~147 ms | game's own x86 rasterizer, 5x worse |
| `--d3dim-gpu --headless-gl` (browser default WebGL path) | 6.0-6.3 s | ~67 ms | `_storeNative16` dominates |
| same, native16 storage skipped (experiment patch) | 2.2-2.4 s | ~25 ms | picture identical by eye |

Where the time goes:

- **WebGL (browser default):** `lib/d3dim-gpu.js` `_submitImmediate` on a
  16-bit target (since 23e0990db, 2026-11-06) draws every primitive alone
  (blended, or a draw of <32 primitives) or in groups of 32, and after each
  runs `_storeNative16`: `copyTexSubImage2D` of the target plus a quantizing
  full-target quad, with a `gl.getError()` per submission. TR2 issues ~116
  draws / ~480 triangles per frame, so that is hundreds of copy+quad passes
  and ~116 sync `getError`s per frame. Whole-run `drawMs` 15.0 s with it, 4.1 s
  without (TR3 title/attract: 7.1 s vs 2.1 s); window CPU 2.7x. In Chrome each
  `getError` is a GPU-process round trip, so the browser cost is worse than
  this native-GL measurement. The 2026-11-07 browser run's 65 flips in 42.7 s
  (`tr2-webgl-gameplay-20261107.md`) is consistent with it. Every Flip also
  reads the frame back to the DIB and the next Clear uploads ~250 rows back.
- **Software raster** (`?d3d-renderer=software`): `$viewport_draw_textured_span`
  (src/09ab-handlers-d3dim-core.wat) is 46% of all samples / ~95% of raster time:
  a generic per-pixel loop with two `f32.div` per pixel, and calls per pixel
  for combine, depth compare, stencil/stipple and blend.
- **Guest x86** is small: th_ handlers + uop + x87 folds ~12-15% of CPU. The
  interpreter is not the bottleneck in either renderer.

Candidate fixes, by expected gain: (1) native16 only where it is observable:
quantize once before a blended draw that reads unquantized pixels, and at
fence/readback, and check `getError` once per fence (expected: the WebGL path
back to ~the no-native16 arm, ~2.7x less CPU per frame); (2) a specialised
span for TR's common state (16-bit RT, 16-bit texture, modulate, Z LE,
no stencil/stipple) with perspective divides every 8-16 pixels; (3) enumerate
512x384 and 320x240 16-bit modes so a lower render size becomes a real
option (software raster is per-pixel bound). In-game quality toggles are
worth ~15% at most on the software raster and nothing on WebGL; do not use the
game's Software 256 Colour renderer.

### Fix: full colour on the GPU (2026-11-14)

`lib/d3dim-gpu.js` now keeps RGBA8 on the GPU for 16bpp targets and reduces to
native bits only at readback; the per-primitive native store survives only for
destination-alpha blends on A1R5G5B5/A4R4G4B4 (and `exactNative16: true`, used
by the bit-exact contract tests). Same route, same 91 frames, same load:
old 5.45 s CPU / 6.36 s wall, new 2.10 s / 2.05 s; `FullScreenBPP=32`
(true colour) 2.03 s / 1.94 s. Frames look identical by eye.
Evidence `scratch/runs/20261114-tr2-full-colour/` (hw16, hw32, old16 logs+PNGs).

## Benchmark gameplay route (branch clock, 2026-11-30)

`--app=tomb_raider_2_demo` (default batch, default 200 ms tick, WAT software
D3D raster) plus `--branch-clock --quiet-api --stuck-after=0 --no-close
--max-batches=6000`, window `1000:6000`. Under the branch clock Lara is
already standing in the Venice alley by batch 300 and no options-sheet click
is needed (the app's registry seed). Input from
`scratch/runs/20261130-bench-more-apps/scripts/rta-gen-tr2.js 1000 6000 300 1000`:
Left 300 batches (turns her round), Up 1000 (runs down the second alley),
Right 300, Up 1000, Alt tap (jump), repeated, clipped at 6000. Turning is
slow per batch: 150 batches of Left barely turns her.

Frames (`verify/tomb_raider_2_demo/`): b1005 Lara in the start alley; b3500
running in the second alley, the doberman approaching; b5500 the dog biting,
health bar down; end the same fight, health ~quarter. Window 21.8 s user,
whole run ~28 s. The raster dominates (the window counts only 1000 blocks
per batch), so interpreter flags move it little. Stats `76062 API calls,
6000 batches`, end sha `f345d0b7...c41b`, equal across D, D, XCN
(`--uop-opt=0x6ffdb7 --no-fpu-direct`) and X (`--uop-opt=0xffdb7`).

## Fresh current-default first movement (2026-12-11, task 3592)

The original registered Venice demo works at current defaults without a
runtime repair. Evidence:
`scratch/runs/tr2-current-first-gameplay-runtime-fix-20261211T3592/`.
Fresh Node 24.18.1 locked full build passed; tested source HEAD
`258205f745fc90e5f4b818c4a8c0ca912953703d`, no tracked working diff, module
SHA-256 `27d502876d7cad5e0b6e20cd559df4e534a7f9f515fffe430b42f8e51bc5bbab`.
The 909,824-byte original TOMB2.EXE matches provenance SHA-256
`0811efa84bfab8c458b9e29976088152db4c14601a99ca4910c75a2d009233aa`;
both registered DATA files were present and hashed before running. No recovery
download, media modification, old module or snapshot was used.

The old Options-first description above is historical. Current `lib/apps.js`
seeds `FullScreenBPP=32`; this fresh registered launch went straight into
Venice, with no title menu and no Options sheet to click. The DLL graph loaded
the genuine COMCTL32 PE and completed DllMain, so this was not a builtin
property-sheet substitution. This run does **not** prove the historical
640x480 High Color Options/default-Z/native mouse-OK route. Current defaults
were preserved instead of removing the registry seed to manufacture that route.

Launch through maintained `tools/bounded-control-driver.cjs`, inside a finite
`tools/native-supervise.cjs` scope and one emulator lock:

```sh
node test/run.js --app=tomb_raider_2_demo --no-build --wasm=FRESH_MODULE \
  --control-stdin --frozen --quiet-api --quiet-blocks \
  --trace-input-dispatch --max-seconds=1100 --max-batches=2000000 --stuck-after=0
```

`FRESH_MODULE` is the run's retained `tested.wasm`, copied immediately after
the new build. No clock, CPU-capacity, renderer, audio, thread or settings
override: default service clock at 5000 blocks/s, cooperative scheduling,
software GPU-stream executor, ordinary audio configuration. The input trace's
legacy `clock=batch` label denotes the deterministic publish path, as documented
in `docs/cli-run.md`; it does not select the historical batch clock.

At batch 1100, Lara stood in the Venice alley. Native balanced Left down at
1100/up at 1250 changed her heading, reviewed at 1280. Native Up down at
1280/up at 1430 moved her forward; the 1460 frame shows her running farther
up the alley with corresponding wall/ground displacement. DispatchMessageA
observed the four edges at 1124, 1257, 1303 and 1437. The final snapshot
reported physical input released. Stopped at this first response, without
combat or further level progress. Three selected images retain initial alley,
turn and forward response (`options.png` is the initial alley, despite its
pre-observation filename).

Normal control quit was acknowledged; guest, controller and outer scope exited
0, both output streams reached EOF and gzip finish/fsync, native receipt reports
no leaks. The run rendered 29 D3DIM frames with zero declines; these are runtime
diagnostics, not performance results. Audio quality/browser behavior and the
Options interaction remain untested. Load-PE caller gate passed; no new tests
or artificial RED/GREEN repair claim. Existing shared-heap consumer and NE
retirement fixes were preserved.

## Default-browser first Venice movement (2026-12-12, task 4244)

One fresh registered default-browser launch reached the Venice alley directly,
and one balanced Up press moved Lara. No startup/control blocker reproduced;
no runtime fix or new build was needed. Evidence:
`scratch/runs/tr2-default-browser-venice-first-control-runtime-fix-20261212T4244/`.
The original EXE, both DATA files, genuine COMCTL32 file and provenance still
match all five 3592 pins. No recovery, download, installer, acceptance or media
write occurred. Registered `FullScreenBPP=32` remained unchanged; no Options
sheet or title route was manufactured.

Tested source HEAD `f8208930292907f586090cdc48157ea3dbe8d61b`, delivered module
SHA-256 `0e26d622c259b27e07e224a8383b46b5bd0cd17955f33dc716c7b5772c943252`.
The retained build facts' 158 compiler inputs match published source; delivered
files match the run's preflight pins. Node 24.18.1 drove the standard isolated
development server and Chrome with defaultViewport:null; attaching preserved
937x773 page geometry. Full support preflight checked 586 pins, three aliases
and a 206 range response. Authored screenshot and structured exception-collector
controls passed, including a String-only RED and actual caller/source stacks.
External page requests were blocked, ICE servers empty, timezone Etc/UTC.

Browser defaults retained Threads/guest Worker, deadline clock, enabled audio,
Skip intro and requested WebGL. Actual rendering was the D3DIM/DirectDraw
GPU-stream **software fallback**, recorded in its warning and device diagnostics.
No renderer, CPU, clock, batch, memory or audio override was applied. Audio
quality and performance were not evaluated.

Two stationary alley observations, 7850.690 ms apart, show Lara facing the slope
at the same floor joints and brick-wall corner. Exactly one trusted ArrowUp
down/up pair followed: 250 ms before held capture, **587.500 ms actual DOM hold**
including capture. Physical key 38 was down in the held observation and all
keys were up after release and 11259.625 ms later. The held frame shows her
running; released/persist frames show an idle position farther along the alley,
with corresponding floor, wall-corner, slope and far-doorway displacement.
Automatic camera following occurred without turn input. No turn, jump, fire,
combat, pickup or deeper route was attempted; no numeric HUD value is inferred.

The browser DLL graph differs from CLI3592: `lib/dll-registry.js` deliberately
has no default COMCTL32 URL, and this app has no explicit DLL mount. Thus the
browser reported builtin COMCTL32 imports, even though the unchanged genuine
file served HTTP200 during preflight. This run does **not** extend CLI3592's
genuine COMCTL32 PE/DllMain proof to the browser. No DLL substitution or registry
change was made to force that path. Optional `stdole32.tlb` returned 404 while
the existing `stdole2.tlb` served successfully; it did not prevent this response.

Stop acknowledged guest-memory release. The structured collector flushed
before browser close with zero runtime exceptions/rejections. Browser exit 0,
both output EOFs, server/profile cleanup, three native receipts exit 0 with
`leaked:false`, and absence of all 37 recorded PIDs were checked. No incoming
SIGTERM occurred. Notes-only publication: no core changes, full build, protected
suite rerun or CI qualification in this task. Existing COMCTL32/NE/shared-heap,
DirectDraw/D3DIM, input, clock and GPU-close lifecycle fixes remain untouched.
