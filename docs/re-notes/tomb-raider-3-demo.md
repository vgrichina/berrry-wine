# Tomb Raider III demo (India / Jungle)

Core Design's 1998 Windows playable demo, `tr3_demo_01.exe` from
tombraiderchronicles.com. The installer archive is extracted statically
(7z for the WinZip SFX, then `unshield -O` on `data1.cab`); provenance, URLs
and hashes are in `test/binaries/candidates/tomb-raider-3-demo/provenance.json`.
Registry id `tomb_raider_3_demo` (localhost-only).

- `tomb3.exe` 920,064 bytes, sha256 `8c7b2546...7814`, image base `0x400000`.
  Nine companion files under `data\` and `pix\`; the
  game opens them relative to its own directory, so the registry entry mounts
  them at `c:\data\...` and `c:\pix\...` (a plain string entry would land at
  `c:\<name>` and the game stops at "GameMain: could not load script file").
- Imports DDRAW (DirectDraw2 + IDirect3D2 by QueryInterface), DINPUT, DSOUND,
  WINMM, MSACM32. No Glide.

## Route (headless, default 200 ms/batch clock)

```
node test/run.js --app=tomb_raider_3_demo --quiet-api --quiet-blocks \
  --max-seconds=90 --max-batches=68001 --stuck-after=0 --no-close \
  --input=8:dlg-cmd:1,40:dlg-cmd:1,18000:keydown:13,18100:keyup:13,\
19000:keydown:13,19100:keyup:13,62000:keydown:38,67000:keyup:38,68000:png:out.png
```

| batch | screen |
|---|---|
| ~5 | dialog 110, "Welcome to the playable demo" (OK = 1) |
| ~35 | dialog 115, setup: Direct3D HAL, 640x480x16, ZBuffer (OK = 1) |
| ~6000 | Title.bmp. Batches 6000-17000 are CPU-bound bitmap conversion (the loop at `0x4a3536`), not a wait. |
| ~17000-22000 | title ring, passport selected ("Game"). Enter opens it on "New Game"; Enter again starts. |
| ~23000 | left idle, the ring times out into the `jungle.DEM` attract demo. Any key there aborts back to the title. That is why a key pressed "in game" looked like it reset the run. |
| ~25000 | INDIA.BMP loading screen |
| ~45000 | Jungle start, with a Controls overlay that any key dismisses |
| 62000+ | VK_UP runs Lara forward down the path |

## Emulator gaps fixed (commit c0081348)

- `0x4808d1`: `mov eax, cr4` (`0F 20 E0`) in the CPUID probe at `0x480840`.
  It tests CR4.PCE (bit 8) and, when CPUID says TSC, CR4.TSD (bit 2). Win9x
  emulates the ring-3 read; NT faults (the known TR3 "privileged instruction"
  crash on 2000/XP). Decoded as `mov r32, imm32` with fixed Win98 values.
- `acmDriverEnum` from `0x46f930`: the callback at `0x46fb70` calls
  `acmDriverDetailsA` and compares `szShortName` with `"MS-ADPCM"`
  (`0x4b8fb4`). Without a match it returns false and the caller at
  `0x4a3b47` ignores it, so the game runs with no ADPCM decode path. Since dc7e8454d
  the ACM lists MS-ADPCM, and the game finds it and calls `acmDriverOpen` on
  it at startup. No ADPCM stream was opened through the passport route
  (26000 batches, 2026-10-11), so where TR3 decodes with it is still unknown.
- ZENABLE. TR3 never sets `D3DRENDERSTATE_ZENABLE`; it relies on the
  DirectX default (TRUE when a depth surface is attached to the render target
  at CreateDevice). With our old FALSE default every room drew without a depth
  test and most of each frame stayed at the black Z-only clear (the per-frame
  Viewport2::Clear is `D3DCLEAR_ZBUFFER` only).

Draw shape for reference: about 16 `DrawPrimitive(TRIANGLELIST, TLVERTEX)`
calls per frame, one per texture page (`SetRenderState(TEXTUREHANDLE)`), with
TL `sz` in 0.97-0.99, `rhw` 0.2-2.6 and specular 0.

## Open, not blocking gameplay

- The INDIA loading picture is cross-faded over the first seconds of the
  level, and stays visible longer when input dismisses the Controls overlay
  early. Not yet compared with real hardware.
- Passport pages have pastel lighting. The old missing-texture diagnosis was
  ruled out on current main (2026-12-11); see the producer/sampling check below.
- FPS not measured. The ordinary browser title-ring/passport route was checked
  on 2026-12-11; no new gameplay validation was performed.

Evidence: `scratch/runs/20261005T222600Z-tomb-raider-3-demo-claude202b4b39-jungle`
(dirty tree) and `...-jungle-c0081348` (committed build, byte-identical PNGs).

## Parked follow-ups (2026-10-06)

Partly investigated, not fixed:

- **Passport pages untextured (historical hypothesis, superseded below).** The open passport is a TRIANGLELIST under
  `TEXTUREHANDLE` 0x18. TR3 creates 32 video-memory textures up front
  (`GetHandle` returns handles 0x0-0x1f, DX slots 16-47) and by the passport
  has made only 14 `IDirect3DTexture2_Load` calls. Slots 16-24 (handles
  0-8) have content; slots 25-47 (handles 9-0x1f), including handle 0x18's,
  are all zero (`--dx-surfaces`, batch 18500). Open question: are those Loads
  failing or skipped in our D3DIM, or does the game fill that page some other
  way, for example by Lock/Unlock on the video surface?
- **INDIA loading picture over gameplay.** The loading BMP fades out over the
  first seconds of the level, and stays longer when input dismisses the
  Controls overlay early. Not compared with hardware.
- **Audio.** The MS-ADPCM codec is found and opened (dc7e8454d); no stream
  use seen yet on the passport route.

Repro for the passport: `--app=tomb_raider_3_demo --input=8:dlg-cmd:1,40:dlg-cmd:1,18000:keydown:13,18100:keyup:13,18500:png:out.png --dx-surfaces`.

## Passport producer and sampling check (2026-12-11)

Fresh ordinary Chromium/WebGL route: accept both startup dialogs with the
default HAL/640x480x16/ZBuffer setup, press Enter on the title ring, and wait
six seconds for the passport to open. The pages still look pastel, but the
claim that they sample an empty video-memory texture does **not** reproduce.
No emulator repair was made, and this is not a Windows-reference comparison.

- `IDirect3DTexture2::GetHandle` returns the DX surface slot itself on current
  main: `0x18` is slot **24**, not slot 40 or the 25th texture allocation.
  The old note conflated an allocation ordinal with the returned handle.
- All 14 `Texture2::Load` calls succeed. Five initial bitmap tiles and five
  replacement title tiles load into slots 16–20. The four `TITLE.TR2` atlases
  load as `21 <- 65`, `22 <- 64`, `23 <- 62`, `24 <- 63`. The remaining
  preallocated slots 25–47 have not been needed on this route.
- The game fills system-memory surfaces 62–65 through Lock/Unlock, then loads
  them into the video surfaces. Source 63 is the producer for passport handle
  `0x18`; the load occurs before its first draw. Full 131072-byte FNV-1a hashes
  of all four original 16-bit atlas pages match both their live source and
  destination surfaces. No failed load, premature release, or direct video
  surface Lock producer was observed.
- The open page faces use original atlas page 1, an approximately 8x32-pixel
  grayscale paper strip at texels x=248..255, y=128..159. Their TL vertices
  already contain pink, blue and yellow lighting. The game selects legacy
  `D3DTBLEND_MODULATE`, so that lighting colors the grayscale paper.
- A run-local check of 31 interior pixels against the original paper texels
  and the submitted vertices gives mean absolute RGB error 1.89 for texture
  modulation, versus 36.85 for diffuse color alone. The image and vertex dump
  came from separate ordinary CLI runs one batch apart; this distinguishes
  active texture sampling, rather than asserting exact rasterization.

Evidence: `scratch/runs/tr3-passport-texture-runtime-fix-20261211T3500/`,
including `passport-settled-before.png`, `paper-check.json`, producer trace,
and the actual browser-loaded module. Node 24.18.1 locked full build passed;
all three finite runtime scopes closed with exit 0 and no leaked processes.
No guest media/code patches, renderer/clock/cap overrides, deeper level play,
or new exact-capture records were used. A real Windows VM comparison would
be needed to establish a remaining visual difference before changing the
emulator merely to remove the pastel appearance.

## Page route (claude:202b4b39, 2026-10-06)

The page reaches Jungle gameplay on WebGL; an earlier "title only" result was
route timing, not input (scratch/runs/20261006T2030Z-tr3-web-title-input).
With `web-input-probe --gpu`: OK both startup dialogs, then the title ring is
up ~28 s later and, left idle, times out into the `jungle.DEM` attract demo
by ~60 s (any key there returns to the title). Press Enter (hold ~300 ms)
while the ring is up to open the passport on New Game, wait ~6 s for the
passport to finish opening (a press 3 s in is swallowed by the animation),
Enter again, and Jungle loads with its Controls overlay; one key dismisses
it and Up runs Lara forward.

## Performance (2026-11-14)

Same root cause as TR2 (see `tomb-raider-2-demo.md`, "Performance"): on the
WebGL path the per-primitive `_storeNative16` pass in `lib/d3dim-gpu.js`
costs whole-run `drawMs` 7.1 s vs 2.1 s without it (title ring, attract
demo and INDIA load, 30000 batches, `scratch/runs/20261114-tr-perf/t3-*.log`).
Jungle gameplay (batch ~45000+) was not profiled: it is past the 60 s run limit.

## Current default first controlled Jungle movement (2026-12-11, task 3588)

Fresh current-main CLI run from original registered media reaches New Game
and responds to ordinary Up. No compatibility repair was needed. This is a
bounded first-movement observation, not attract-demo acceptance, a performance
measurement, or a Windows visual/audio comparison.

All ten registered files were present; `tomb3.exe` matched SHA-256
`8c7b25460f62c180ae675c2696ac66c8f97948a16458d0598ba72794ddcc7814`.
Node 24.18.1 locked full build passed at base `745039f97`; the only dirty
runtime-source hunk was another worker's Total Annihilation CPU registration,
retained in the evidence patch. TR3 used its unchanged registered defaults:
service clock at 5000 blocks/s, cooperative threads, software GPU-stream
executor, sound enabled, and the original HAL/640x480x16/ZBuffer setup.
No media, guest code/state, clock, capacity, callback or renderer overrides.

The run was frozen between observations, with ordinary native-control clicks
and key down/up events. These batches describe this observed run, not a blind
input script:

- Welcome dialog at 10: click its actual OK; setup at 60: click OK without
  changing the displayed defaults.
- Title ring at 17060: Enter down through 17160, then release; passport
  visibly open on New Game at 18660. Enter again through 18760 selects it.
- INDIA loading picture at 26760; actual Controls overlay at 46760. Enter
  dismisses the overlay; a second held Enter through 54860 was used while
  loading/polling finished. The picture fades away without a renderer change.
- At 65860 Lara stands on the Jungle slope, with all keys released. Ordinary
  Up is dispatched to the focused game window at 65894. At 67360 Lara is in
  a running stride and displaced along the slope relative to the terrain;
  the camera follows her. This is character/world response, not merely a
  loading-picture transition. Up release is queued, then the run stops at
  this first observed response; no turn, jump, combat or deeper route follows.

The scope closes normally: quit ACK, guest exit 0, both output EOFs, completed
and fsynced gzip logs, native-supervise exit 0 with `leaked:false`. The producer
reports 537 presents, 5693 draws and zero declines. Audio was enabled but was
not assessed by listening. No new passport texture investigation was performed.

Evidence: `scratch/runs/tr3-current-first-gameplay-runtime-fix-20261211T3588/`:
`passport.png`, `jungle-observe.png` (Controls), `jungle-before.png`,
`jungle-up.png`, command/reply records, original file pins, tested module and
Git recovery identity, full build log and both terminal receipts.

## Default browser first controlled Jungle movement (2026-12-12, task 4236)

One fresh registered `tomb_raider_3_demo` Chromium run reaches the Jungle
Controls screen and responds to one balanced Up press. No current browser
loading/control blocker reproduced, so no emulator fix or new build was made.
This supplements the CLI-only 3588 result; the historical November browser
captures and the 3500 passport producer/sampling finding remain unchanged.

All ten original files match the 3588 manifest pins, including `tomb3.exe`
SHA-256 `8c7b25460f62c180ae675c2696ac66c8f97948a16458d0598ba72794ddcc7814`.
No recovery, substitute DLL/source, installer, license acceptance or candidate
directory/config/size-census write was needed. Generated state stayed in this
run's browser profile and in-memory VFS/registry.

The actual browser defaults stayed selected: guest Worker, checked Threads,
deadline clock, Auto slice, WebGL selection, app-default software quality,
sound and Skip intro. The displayed guest setup remained Direct3D HAL,
640x480x16, ZBuffer, Dither and Bilinear Filter, with sound enabled. The
requested WebGL context failed and the normal GPU-stream **software fallback**
ran; no renderer/audio/clock/thread/capacity override was applied. This is not
a WebGL or audio-quality qualification. The CLI's 5000-block service-clock
result above is separate from this browser deadline-clock observation.

Inputs followed the visible UI: click Welcome OK, click setup OK, then a
305 ms Enter pair opens the passport visibly on New Game; a separate 302 ms
pair selects it. The next retained loading observation already shows Lara
on the Jungle slope behind the Controls overlay. The intermediate INDIA
picture was not separately captured. A 109 ms Enter tap left Controls visible;
a separate 502 ms balanced Enter pair dismissed it. No Enter was held across
the whole loading sequence, and no repeated long loading attempt was made.

Two subsequent all-keys-up observations, 12.125 seconds apart, show Lara
standing beside the same moss wall, slope, left tree and right sapling.
Exactly one trusted Up down/up pair then lasts **622.975 ms**, including the
held screenshot work (250 ms requested before capture). The held image shows
a running stride and displacement along that fixed terrain. Released and
persist images retain the changed position as the automatic camera settles
behind her; physical keys are empty at both observations. No turn, jump,
fire, combat, pickup or deeper route input followed. No numeric HUD bar is
visible in these unarmed standing frames, so no HUD value is inferred. The
explicit New Game route, stationary-before views and held/released response
distinguish this from the attract sequence. Stop followed this first movement.

The unmodified shared development server passed hash/status checks for 592
pinned files, required DLL/TLB/API aliases and a 206 byte-range check. Authored
controls qualified page/display screenshots without serializing backing-layer
objects, unchanged `defaultViewport:null` attachment geometry (937x773), and
structured pageerror/CDP source-line-column/Worker/rejection capture, including
a failing String-only control. The collector flushed before browser close and
recorded no runtime exceptions. ICE servers were empty, external page requests
and name resolution were blocked, and the browser timezone was UTC.

Delivered module SHA-256:
`0e26d622c259b27e07e224a8383b46b5bd0cd17955f33dc716c7b5772c943252`.
Its 158 recorded compiler input hashes match published base
`076380666d674becfdbeb1ab2a0e2a163cafa45f`; concurrently served foreign
`lib/it-voice-effects.js` and `lib/it-voice-state.js` WIP is separately pinned
with the recovery patch, not represented as published-source equivalence.
No D3DIM/DirectDraw/input/lifecycle change or new Windows semantic inference
was made. AudioContext running/suspended observations do not assess sound.

Memory release was acknowledged; browser exit 0, both output EOFs, server and
profile cleanup, three native scopes exit 0 with `leaked:false`, and absence
of all 37 recorded native PIDs were verified. No incoming SIGTERM occurred.
No Boat box was created. This notes-only task did not run a new full build,
protected core fixtures, performance campaign or CI qualification.

Evidence: `scratch/runs/tr3-default-browser-loading-first-control-runtime-fix-20261212T4236/`:
`browser/controls-dismiss-feedback.png`,
`browser/jungle-stationary-confirmed-b.png`, `browser/movement-held.png`,
`browser/jungle-movement-released.png`, `browser/jungle-movement-persist.png`,
`route-evidence.json`, original/source/module pins, authored controls,
structured exception log, native receipts and cleanup audit.
