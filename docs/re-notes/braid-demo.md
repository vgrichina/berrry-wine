# Braid demo 1.015 (Number None, 2009)

App id `braid_demo`, local candidate only. Source and hashes:
`test/binaries/SOURCES.md`. 32-bit, Direct3D 9 with runtime .fx effects in
its own d3dx9_39.dll, DirectSound and DirectInput 8.

## Status 2026-12-20: Three Easy Pieces walk, jump and rewind verified

Run evidence: `scratch/runs/20261220-volume-textures/`. Read findings.md and
result.json for the final qualification and remaining limits.

The loader's original 32x32x32 A8R8G8B8 managed volume request is implemented
end to end (4b8692c07). Volume objects, views, LockBox/pitches/sub-boxes,
mips, UpdateTexture and lifetime are tested. The software VM and WebGL2
sampler3D implement U/V/W wrap/mirror/clamp and point/linear filtering.
Volume A8L8 luminance/alpha uploads and known-answer sampled pixels pass on
both executors. D3D8 volumes remain unsupported. WebGL volume border,
mirror-once and nonzero LOD bias fail explicitly.

After volumes, D3DX effect SetTexture(non-NULL), SetTechnique, Begin and
BeginPass all returned S_OK, but no device sampler binds followed. The next
confirmed blocker was CreatePixelShader rejecting raw ps_2_0 bytecode.
d893e928d adds a bounded straight-line decoder into shared core IR for
both executors, including dcl_volume. 34/45 recovered shader variants
compile in VM and GLSL; others require MRT or more than six samplers and
remain rejected. Full PS2 capabilities are not advertised. Writable pixel
constants remain c0..c7; higher registers must be local DEFs.

The WebGL opening now shows the burning city, bridge and player silhouette.
braid-walk-53500.png and braid-walk-64000.png show camera scrolling during
Right; braid-walk-55500.png shows the player airborne after Space. The
movement prompt and later Escape/menu prompt render legibly. The inspected
five-stop door pattern enters World 2's chapter foyer (door-stop-2/3/4.png).
The actual Three Easy Pieces level appears in braid-control-loaded.png.
After that inspection, braid-three-easy-pieces.wasnap was saved at batch
194701. braid-play-walk.png shows walking/camera scroll, braid-play-jump.png
an airborne Tim, and braid-play-before-rewind.png versus rewinding/after
shows Shift moving the camera/entrance back toward earlier positions.
The older braid-level.wasnap filename is misleading: it is still the house
room. Never infer a checkpoint's scene from its filename.

Escape revealed another contained gap: game 0x00462eee calls a NULL saved
XInputSetState pointer, not a wait API. The initializer resolves that and
XInputGetState from xinput1_3.dll. Minimal zero-controller exports now return
ERROR_DEVICE_NOT_CONNECTED, preserving output and last error, as specified
by [XInputSetState](https://learn.microsoft.com/en-us/windows/win32/api/xinput/nf-xinput-xinputsetstate).
The full build and focused loader/export/stack tests pass. Escape now opens
the menu; six Down presses select Quit Braid (grey entries count as stops).
Enter opens an explicit No/Yes exit confirmation. Final quit evidence is
recorded in the run report. Yes leads to a demo exit card; its text requires
Space to exit (Up offers the full game and Down returns to play).
Space was delivered in the final bounded run and ExitProcess(0) is recorded
in braid-exit-complete.log. The process exits normally.

The titlebar-close click was correctly clamped: ClipCursor repeatedly
requests [3,23,1027,791], returns TRUE, and shared-state observations around
the click show active confinement. An aimed y=13 becomes y=23 and
WM_NCHITTEST returns HTCLIENT. No WM_CLOSE results. ClipCursor is unchanged.
The separate simulated WM_ACTIVATEAPP(0) test makes Braid call
ClipCursor(NULL) and the active flag becomes zero; WM_ACTIVATEAPP(1) makes
it clip again. Actual browser/OS focus switching was not exercised by this
headless message-level test.

Software Braid gets through the former API/shader failures, then exceeds
the native 64 MiB residency budget. A diagnostic raised-budget run reached
the sparse render arena limit with 58,721,312 persistent bytes live and an
8 MiB texture pending. The temporary budget increase was reverted; solving
this requires texture residency/memory work beyond the contained decoder.

60-second Mac smoke runs, including loading: -no_post 607 presents in
60.003s; post-processing 411 in 60.000s. These are wall-rate smoke checks,
not fixed-work performance measurements or steady-state FPS. Both initially
show a black screen with a fading movement prompt; longer input runs reveal
the scene. DirectSoundCreate8 creates and plays a looping 44100-Hz stereo
16-bit ring. Live bridge samples at batches 52360 and 58663 have thousands
of distinct values/channel and mean-removed RMS 730/631 and 1018/1118
respectively (live-audio-samples.json). The paused-menu WAV is constant DC
and explicitly invalid as audio evidence. --audio-out stays empty because
only wave_out_write writes that capture fd; DirectSound's play/refresh-ring
path does not. See audio-capture-path.md. Varying PCM during live play is
verified; physical speakers, browser AudioContext timing and audible quality
were not listened to.

## Running it

Use a D3D9 executor and give the loader thread a large slice. Plain headless
has no D3D9 device. The software executor needs no display but currently
hits the residency limit described above:

    node test/run.js --app=braid_demo --d3d9-gps=software --quiet-api --quiet-blocks --threads \
      --batch-size=4000 --thread-batch-size=20000000 --max-batches=100000000 \
      --tick-ms-per-batch=1 --present-cap=60 --max-seconds=60 \
      --args="-windowed -language english -60fps -no_post" --stuck-after=0 --no-close --png=out.png

For WebGL replace --d3d9-gps=software with --headless-gl. On this Mac the
native GL command must run outside the sandbox. If the display is asleep,
run `caffeinate -u -t 5` before `caffeinate -d node ...`; -d alone does not
wake it. No browser is required. Keep each run bounded.

After loading, click the client then hold Right, rather than injecting it
before game input initializes. The captured sequence used a click at batch
43000, Right down 45000/up 65000, Space down 55000/up 55200, and Shift down
66000/up 68000. Batch numbers are only smoke-run scheduling points.
`close-click:find` targets Find/Replace, not the game; use the actual live
window HWND (0x10001 in these runs) when testing titlebar close.

Switches from READ_ME.txt: -windowed, -NNfps (skip startup speed test),
-no_post, -no_music, -no_vsync, -language english. Key 0 shows FPS.
Initial intake evidence is in `scratch/runs/20261220-braid-intake/`.

## Worker crash names

fcbe6486d and 209600e3b preserve the process API table in workers and pass
the crashing worker's ordinal API ID through RPC. Reading the broker's
stale ID had named the volume call SetRenderState. Focused tests exercise
metadata inheritance, quiet RPC and supplied-ID precedence. Final live
unsupported-API naming was not re-demonstrated after implementing volumes.

## Merge check 2026-12-20

Cherry-picked onto 948aafeae; the module is byte-identical to the one behind
the audio, menu and quit captures. The walk/jump/rewind captures predate the
XInput exports and were not repeated on the final module. 306 non-browser
D3D/GPU-stream tests ran; the remaining three failures (d3d7-stateblocks,
d3d9-gps-caps, d3d9-state-guard) fail the same way on 948aafeae. The Curse
of Issyos draws identical frames before and after.

Every gameplay capture used `-no_post`. The registered arguments omit it, so
the default launch still runs post-processing, which is unverified.

## Tier coverage 2026-12-20

The hot guest code is d3dx9_39 effect-state code, Braid's own `rdtsc` scope
profiler at exe `0x401050`, an SSE `comiss` chain at `0x465360` and `_ftol`.
The tier refuses those heads mostly at `ret` / `ret imm`, then `rdtsc`, `lahf`
and `fcomip`. `--uop-opt2=0xd9` lowers LAHF and RDTSC exactly but gains only
about 1% coverage: the same functions then stop at `ret`. See
`scratch/runs/20261220-braid-uop-lahf-rdtsc/` and `docs/uop-tier-design.md`.

2026-12-21: RET exits now compile on the default block clock through RETX,
and RETX no longer hands every RET of Braid's worker thread to threaded code.
Boat, city checkpoint: user CPU -17.3% (18.74 -> 15.50 s median). See
`scratch/runs/20261221-braid-retx-block-clock/`.

## Launch without WebGL (2026-12-21)

`braid_demo` carries `requiresGpu: true` (lib/apps.js). In a browser with no WebGL at all (neither 2 nor 1; the D3D9 executor accepts either) the launch stops before loading anything and shows "needs WebGL" in the notice banner, instead of falling back to the software D3D9 executor and crashing on the title screen with "budget exceeded" (textures ~196 MiB as RGBA8 against 64 MiB; even with the budget raised it drew 38 frames in 160 s: scratch/runs/20261221-braid-software-d3d). A renderer chosen on purpose (`?d3d9-gps=software|null|none`, `?null-gpu`, the toolbar's Software) still launches. Test: `test/test-requires-gpu-web.js` (Chrome `--disable-3d-apis` refuses; `--disable-webgl2`, WebGL1 only, launches). Every browser Braid run so far was already WebGL1: `lib/gpu-backend.js` defaults a missing `apiVersion` to 1, and both the render Worker (`gpu-stream-render-worker.js`) and the page route (`gpu-stream-host.js`) create their backend without one; only the executor's own fallback asks for `auto`. So the GPU-stream executors run WebGL1 with its workarounds (NPOT padding, shadow mip textures, no 3D textures; multiple render targets need `WEBGL_draw_buffers`) even where WebGL2 exists. Chrome's `--disable-webgl2` does not reach OffscreenCanvas or Workers, so it cannot simulate a WebGL1-only device (scratch/runs/20261221-braid-webgl1).
## MRT and post-processing investigation, 2026-12-22

Worktree commits `e6836ef19`, `2181c9a54`, `11787b3d7` and `8507e0909`
implement four color targets and sixteen pixel samplers in the device, shared
IR, software executor and WebGL executor. Independent color write masks still
fail by name; independent bit depths and MRT post-pixel blending caps remain
unadvertised. The 45 recovered ps_2_0 shaders now pass raw decoding,
canonicalization, VM compilation and GLSL generation. Authored four-target
clear/blend/depth and sixteen-texture known-answer pixels agree on software,
native GL and real Chrome WebGL2 (including a volume texture at sampler 15).

**Default post-processing remains blocked.** A fresh launch without `-no_post`
still presents a black world with tip text. City, house and first-level
post-processing are not qualified. Capturing individual GPU targets establishes
that the scene renders correctly and the subsequent composition loses it:

| Pass / target | RGB non-black pixels | RGBA minimum | RGBA maximum | Input |
| --- | ---: | --- | --- | --- |
| Scene RT2, 1024×768 | 514,682 | 0,0,0,0 | 255,255,255,255 | World draws |
| Auxiliary RT3, 1024×768 | 0 | 0,0,0,0 | 0,0,0,0 | Cleared auxiliary |
| Horizontal blur RT33 | 0 | 0,0,0,0 | 0,0,0,0 | RT3 |
| Vertical blur RT37 | 0 | 0,0,0,0 | 0,0,0,0 | RT33 |
| Downsample RT40 | 0 | 0,0,0,0 | 0,0,0,0 | RT37 |
| Final composite RT1 | 0 | 0,0,0,255 | 0,0,0,255 | No bound samplers |
| RT1 after tip text | 2,325 | 0,0,0,255 | 128,128,142,255 | Font texture |

The downsample PNG is transparent black, not white RGB. All four post draws
have blending disabled. The final composite uses an RGB-only write mask (7),
retains alpha 255 from the backbuffer clear, and uses a fixed-function pixel
shader which returns the interpolated vertex color. The API trace shows NULL
pixel shader selections around this indexed composite draw. The captured scene
contains the lit city, Tim and the bridge; it is an offscreen diagnostic, not
proof of a corrected presented frame.

Live shader diagnostics report 138 successful publications and two refusals:
one vs_3_0 and one ps_3_0. No ps_2_0 refusal remains. Recovered SM3 bytecode
includes semantic input/output declarations, FRC, SINCOS, DP2ADD and absolute
source modifiers. These remain a larger shader-profile gap; their causal role
in the NULL composite shader selection has not been established. Next work
should trace D3DX effect/technique selection and its composite shader/texture
state, rather than changing presentation or copying the scene over the result.

Evidence: `scratch/runs/20261220-braid-mrt/`, especially
`gpu-chain-analysis.json`, `chain-current-*.png`, `post-state-trace.log`, and
`findings.md`. The captured module SHA-256 is
`ce38ba743617b95edb36c6da80f811dfb2e4d2211d592b0150c60766be4beb45`.
The full 301-test non-browser D3D/GPU unit selection ran, with affected retries;
only the same three known baseline failures remain. Fifteen focused final
regressions pass after the canonicalizer and shared-state follow-ups.
