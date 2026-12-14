# Need for Speed Windows demos

The [2026-12-12 default-browser SE attempt](nfs2se-default-browser-first-driving-20261212.md) reached the player race with software Glide fallback; its sole balanced Up pulse left HUD speed 0, so increased-MPH acceptance and root cause remain unproven.

The [2026-12-12 ordered-consumer investigation](nfs2se-browser-ordered-throttle-consumer-20261212.md) passed authored internal x86 controls, but original window-owner admission failed before any Up input or observer arm; throttle root cause remains unknown.

The [2026-12-12 public-window-owner diagnostic](nfs2se-browser-window-owner-throttle-20261212.md) fixes the run-only primary-window assumption with genuine multiWorker controls. One 1506 ms Up reached the public creator and both callbacks returned, but speed stayed 0 MPH and no reader/update event was observed on that owner; throttle root cause remains unknown.

The [2026-12-12 cross-Worker consumer investigation](nfs2se-cross-worker-consumer-cause-20261212.md) qualifies collision-safe per-instance execution records and creator/consumer separation. Natural cross-Worker callback/reader/update ordering remains unavailable, so no new original run or production fix was admitted; throttle root cause remains unknown.

The [2026-12-12 shared-observation diagnostic](nfs2se-cross-worker-observation-order-20261212.md) qualifies host atomic ordering and identifies the actual scan-72 reader on TID 8. Observation limits stopped the sole original diagnostic with zero Up; throttle root cause remains unknown.

The [2026-12-13 bounded transition diagnostic](nfs2se-bounded-throttle-transition-20261213.md) directly samples the neutral command byte after its store. Its sole trusted Up pulse lacked a complete held chain because the callback-entry predicate was misconfigured; corrected six-argument authored controls pass, but original held input and throttle root cause remain unknown.

The [2026-12-13 stack-qualified chain](nfs2se-stack-qualified-throttle-chain-20261213.md) proves original DOWN/UP RET24, held-table 1 → reader/direct-store 255 → released 0 on separate actual creator/consumer threads. Its single 1120.635 ms Up still leaves gear 1 at 0 MPH; the command consumer works under diagnostic timing, while downstream throttle/physics remains unknown. No emulator fix was made.

The [2026-12-13 downstream vehicle-consumer audit](nfs2se-vehicle-throttle-consumer-cause-20261213.md) statically follows the proven command byte through queue/selection, FF→248 car control, filtering, force and velocity stores. The qualified observer found no car-control entry during its sole original passive window, so it issued zero Up pulses; the downstream runtime cause remains unknown. No emulator code changed.

The [2026-12-13 anchored execution discovery](nfs2se-anchored-vehicle-discovery-20261213.md) observes actual TID 1 car control, alternate force, velocity stores and physics RET, alongside TID 8 command/queue activity. Original scalar-read coverage was unqualified because its address is inside a block; independent warmed-code controls reproduce that observer limitation. The guard issued zero Up pulses. Acceleration and the earlier zero-entry cause remain unknown; no core change or retry was made.

The [2026-12-13 block-safe force observer](nfs2se-block-safe-force-chain-20261213.md) preserves the original interior layout and qualifies actual postmultiply results through 43 authored browser cases. Its sole fresh default original received actual SIGTERM before neutral race qualification or observer arm, with zero Up pulses. The original held producer/selected-car/force/velocity chain and Stop memory acknowledgment remain unknown; no emulator fix or retry was made.

### II SE message pump and keyboard path (2026-12-13, Berrry Mac)

Who reads keys in a race: only **T1**, the thread that created the window
(hwnd `0x18001`, `GetMessageA` loop returning at `0x4798b1`). The main
thread renders (Glide draws, critical sections) and makes no message call;
T2..T7 wait in `WaitForMultipleObjectsEx`. WndProc `0x479d00` bsearches an
8-byte message table at `0x554e70` (count `[0x4d492c]`): WM_KEYDOWN/SYSKEYDOWN
go to `0x47a020`, which sets byte `0x4d5110 + scancode` (Up = scan 0x48, so
`0x4d5158`); KEYUP/SYSKEYUP to `0x479fd0`. The `SetWindowsHookExA(WH_KEYBOARD,
0x479c00, 0, 0)` hook installed by main only blocks task switching (Alt+Tab,
Win keys, PrintScreen) and chains on; it is not the input reader. DirectInput
is SysMouse only.

Headless route: `--batch-size=200000` reaches the race near batch 1000;
`--input=1100:keydown:38` drives the car (gear 3, 81-83 mph by batch 1299, on
origin/main and with the fixes below). The Berrry Mac host's "Up does nothing"
was its thread runner: `engine/wine/wine_threads.c` woke a parked GetMessage
on host input only for guest thread 0, so T1 never saw a key (fixed on the
minimal-phone branch `wine-nfs2-input-20261213`). The web wakes every worker
(`thread-manager.js _hasPendingMessage`).

Two emulator fixes came out of it: `SetWindowsHookExA(..., dwThreadId 0)` is
now process-wide (`$USER_GLOBAL_HOOKS`, `src/09a-handlers4-late.wat`), so the
hook also runs on T1, as on Windows. That exposed a host bug: after
`resume_message_wait` every host set EIP to the parked call's return address
even when the resumed GetMessage had entered the hook, dropping the hook frame
(T1 then ran 36 bytes below its own frame and dispatched a garbage MSG). Hosts
now set EIP only when the export left it unchanged.
Evidence: `scratch/runs/20261213-nfs2-input/`.

## Fixtures and launch

`nfs2_demo` and `nfs3_demo` are local candidate apps. Fetch with:

```sh
node tools/fetch-candidate-corpus.js --id=need-for-speed-2-demo,need-for-speed-3-demo
```

Sources and archive SHA-1 values are recorded in `test/binaries/SOURCES.md`
and the candidate manifest. Both entries mount the complete extracted tree
through `.wine-assembly-browser.json`. No guest executable patches.

NFS II is the 1997 original software/DirectDraw demo (`nfsw.exe`), not the
Glide-only Special Edition. CLI and cooperative browser runs render its
640x480 main menu. A browser probe also entered a race and applied Up-arrow
input: subsequent frames show the race clock advancing, cockpit view, and
changed car position. This verifies race entry and input, not a full race.

The separately acquired public NFS II SE 3Dfx demo contains `NFS2SEA.EXE`
(SHA-256 `7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`).
Use `tools/nfs2-renderer-bench.js --help` for its source/preparation command.
It includes TR04 assets rather than the original demo's TR03/Pacific Spirit,
so these demos do not provide an isolated software-versus-Glide comparison.

Set the supported guest environment variable `THRASH_DRIVER=1` to select
Glide. The selector at `0x4b5b50` parses the value as a decimal driver index;
1 is Glide, 2 is PowerVR. Automatic probing currently picks PowerVR because
the missing `sgl.dll` receives the loader's synthetic success handle; its
subsequent missing exports cause startup to exit. Explicit selection avoids
that unrelated route without modifying the executable.

### Fresh public II SE 3Dfx first response (2026-12-11)

The registered `nfs2se_glide_demo` already reaches a controllable first race
on current main. Its original public `NFS2SEA.EXE` matches the SHA-256 above;
all 73 files in `build/nfs2se-demo/` are covered by
`build/nfs2se-browser.json`. The fixture planner reports local-complete, with
presence/size verification only. This run additionally hashes every local
payload and the inventory; it does not revalidate the absent source archive,
establish native installer acceptance, or substitute the software II demo,
retail SE recovery, or NFS III.

Fresh CLI startup uses the registered THRASH_DRIVER=1, default cooperative
threads, service clock at 5000 blocks/s, shipped assets/settings and audio.
Glide uses the normal software executor fallback on this GPU-less CLI. The
demo goes directly through loading, its opening camera movement and red,
amber and green lights; there is no menu walk in this edition. Wait for the
opening sequence to finish rather than treating its moving camera as driving.

At batch 130000, the player remains stationary at HUD speed 0 and race clock
1.50. One Up-arrow down, 10000 ordinary batches, Up-arrow up, then 2000 release
batches produces HUD speed 3 at race clock 2.37 and visible forward movement
of the player's road view. Both physical key edges are consumed in the input
trace. This 0.87-second **displayed race-clock** observation interval is not
the CPU-service clock interval; the latter advances much farther at the
unchanged low registered capacity. No clock override or capacity correction
was used. Execution stops at that first response, without steering or further
race progression. This is player input after an earned stationary start, not
an attract-demo observation.

Earlier presses during the opening camera and immediately after green lights
left speed zero; those observations are retained as unsuccessful attempts,
not an emulator RED/GREEN regression. A separately fresh ordinary run gives
the response above. No generic emulator blocker was established, so this task
changes documentation only and adds no artificial repair or test.

Evidence: `scratch/runs/nfs2se-current-first-driving-runtime-fix-20261211T3692/`.
The tested Node 24 module is SHA-256
`080a9482eade4953e08277d88cb5ae1a2cbb82bfbaeb2a09d80358bc341e755b`, built from
`ef40094f9` plus the recorded, then-uncommitted SetWindowPos patch subsequently
published as `1781d38b7`. The locked full build and seven focused Glide,
input, clock and host-lifetime controls pass. Both game/controller/native
supervisor scopes finish with status 0, both output EOFs and no tracked leak.
The successful run's outer tool execution reports 143 and its launcher-close
receipt is missing; that outer wrapper remains UNKNOWN rather than being
reported as clean. Its actual game and supervisor receipts remain distinct.
No closed endpoint was contacted again. Selected before/after screenshots,
original file hashes, commands and closure limitations are retained in the run.

All 50 decorated Glide exports resolve after adding `grTexCombineFunction`
and `guFogGenerateExp`. Driver index `0x4d4fc8` is 1, init pointer `0x5553f8`
is `0x48dd34`, and `0x4d4978` marks completed video initialization. The public
demo reaches the tropical coastal race directly, without the original demo's
menu walk. Benchmark screenshots and timings are in
[the renderer benchmark report](../nfs-renderer-benchmark.md).

### SE W-buffer geometry corruption (2026-09-29)

Driving the Glide demo exposed blue holes through road/beach geometry and
missing pieces of cars. NFS II SE uses W buffering and table fog (`state[11]
= 2`, `state[22] = 2`); `GrVertex.oow` is valid, while unused `ooz` contains
arbitrary bytes, including NaNs. Our WebGL vertex conversion incorrectly fed
`ooz` into clip-space Z before the fragment shader calculated W depth.

A captured bad frame has 9,708 vertices, 4,765 non-finite `ooz` values and
zero non-finite `oow` values. The frame begins with a full color/depth clear.
Replaying identical resources and 1,427 commands with the old and corrected
backends changes 118,588 pixels and restores road, terrain and car geometry.
The first captured frame happened to look normal and replayed identically
despite some invalid unused Z values; it was not sufficient evidence alone.

W-buffer clip coordinates now use neutral finite Z. Explicit Z fog/combiner
inputs retain their separate varying; the software adapter also avoids
consuming unused Z. Regression tests cover finite, NaN, infinite and huge
unused Z values on WebGL1/2, plus preservation of explicit Z fog. WebGL,
native backend and WAT software tests pass. A further acceleration run
reaches about 90 on the HUD and the previously affected beach section without
the holes. Artifacts: `build/nfs2-glide-driving{,-fixed}/`,
`build/nfs2-badframe/`, `build/nfs2-bad-replay-{before,after}/`.

The SE harness supports `--capture-frame`, bounded `--capture-min-blue=N`
selection for this symptom, and `--glide-source=PATH` for diagnostic replay
of an older backend without replacing production files. Captures include
texture RAM, palettes, fog table, frame commands and vertex ranges. The
existing NFS II performance measurements predate this correctness fix and
must not be treated as timings of fully rendered geometry.

```sh
node tools/profile-web-frames.js --app=nfs2_demo --warmup=2 --seconds=25 '--guest-script=click:130:310@35:0.3,key:13@5:0.3,key:38@15:3' --film=nfs2-race:10
```

The click targets the main menu's RACE option. If startup is slower, wait for
that menu before clicking; input during the opening title screen is too early.

```sh
node test/run.js --app=nfs2_demo --no-build --quiet-api --quiet-blocks --max-batches=10000 --batch-size=100000 --max-seconds=40 --png=nfs2.png
```

NFS III is the September 1998 final demo (`nfs3demo.exe`), with Corvette,
Rocky Pass, and random race/hot-pursuit/weather selection. It needs
`install.win`; just extracting the archive gives a misleading corrupted-files
error. The recipe reproduces the 578-byte file from the original installer:
English/local mode, relative asset paths, CRLF, final Ctrl-Z. Re-run
`--prepare --id=need-for-speed-3-demo` to update an existing fixture.

The original installer sequence is root `setup.exe` (PE bootstrap),
`Setup/English/Setup.exe` (NE InstallShield), then captured
`C:\windows\temp\_ins0432._mp` with `_wutl95.dll` seeded and arguments
`-fC:\setup\english\SETUP.INS -z1 -cx -xC:\WINDOWS\TEMP\`.
Welcome, destination, program folder, and shortcut dialogs lead to the
installed tree under `C:\Program Files\Electronic Arts\Need for Speed III Demo`.

NFS III loads its original software renderer `softtria.dll` at `0x00b30000`.
With worker threads and real-time clocks, the CLI renders the car and track.
The browser also reaches race startup: the Corvette loading screen at 10s,
the starting-grid camera at 21s, and cockpit/race HUD at 31s after launch.
These are sampled observations, not minimum loading times. Safari itself has
not been verified. The earlier 100-second CLI loading stall used the default
batch-driven clock and was not a reliable browser reproduction.
Raise the CLI stuck threshold: a startup polling loop at `0x004e5ad0`
otherwise triggers the default same-EIP detector after only 11 batches.

```sh
node test/run.js --app=nfs3_demo --threads --real-ticks --no-build --quiet-api --quiet-blocks --stuck-after=100000 --max-batches=100000 --max-seconds=40 --batch-size=10000 --png=nfs3.png
```

## Texture cache page tracking

The WebGL cache now watches only texture/palette/render-target backing pages.
Guest aliases and Worker instances share atomic generations; CPU, bulk,
native drawing and host writes notify them. An unchanged texture checks page
versions instead of scanning pixel bytes. `test-page-watch.js` covers missed
notifications, independent consumers, native rendering, buffer swaps and
fallback behavior. Real NFS III gameplay passed a pixel-shadow audit with
zero misses through 554k triangles; normal mode made zero texture byte
comparisons over 357 measured flips. See
[dirty-tracking measurements](../d3dim-dirty-tracking-perf.md) for artifacts
and the machine-load limits on the observed FPS.

## Compatibility fixes

The browser worker loop must finish pending thread instantiation before
starting its next main-thread slice and publishing that slice's clock.
Previously main resumed concurrently with asynchronous worker initialization.
NFS II could start its timer-readiness deadline before the timer worker existed,
then abort with `getcpuspeed - INITTIMER REQUIRED TO DETERMINE CLOCK RATE`.
The check at `0x00483232` waits for the counter at `0x0051e11c` to advance,
then tears the timer down at `0x0048325b` if the deadline expires.
The startup barrier keeps actual execution concurrent once workers exist;
neither demo disables threads. A deferred-start regression in
`test-host-raf-present.js` fails without the barrier and passes with it.
Browser worker runs then reach NFS II's main menu (first sampled at 10s in
one run). `test-worker-thread-scheduler.js` passes all 50 checks, and the
browser DirectDraw presentation/vblank tests pass.

Use `--real-ticks` for these timing investigations: the CLI's default 200ms
per batch can expire the timer initialization check before a worker runs.

NFS II needs `WaitForMultipleObjectsEx`. It now delegates the non-alertable
wait to the existing multiple-object handler while preserving its 24-byte
stdcall cleanup and APC/wait-resume behavior. Covered in `test-read-file-ex.js`.
Its worker wrapper at `0x004856e0` calls the thread function then returns
through the thread sentinel; EIP-zero termination there is not a main-thread
crash.

NFS III queries actual VERSION string data. `VerQueryValueA/W` now traverses
the resource tree instead of returning the old fixed product-name string
for every key. Tests cover language tables, translations, root pointers,
missing keys, malformed children, case-insensitive keys, wide strings, and
unchanged input bytes. The Win16 synthesized GDI version translation trailer
is handled in its wrapper, preserving `test-win16-version.js` behavior.

Validation: full build, `test-file-version-info.js`, `test-read-file-ex.js`,
`test-static-dx-version.js`, and `test-win16-version.js` pass. The broad app
registry check has unrelated missing Baldur's Gate/Snood fixtures in this
shared checkout.

### NFS III D3D versus Glide profiling (2026-09-29)

The isolated Glide branch benchmark predates main's `ff6dc0f4` texture
generation tracking. Its D3DIM `_texture` checks unchanged bytes on every
textured draw; a worker CPU profile confirms `bytesEqual` is hot. Main already
eliminates those scans, so the old 18.45 versus 7.53 FPS comparison must not
be presented as a comparison against current main D3D.

Updated-base rerun: merge `ed50bc08` includes main `3344817a` and the texture
tracking fix. Two 30-second headful samples per route measured Glide 13.98,
D3D 10.53, original software 3.18 FPS at 640×480 (high load 22–35, provisional).
D3D textureByteChecks=0 over 633 frames; syncs=2/frame, syncMs=7.91/frame,
fallbacks=24.55/frame. Artifacts: `build/nfs3-benchmark-updated/`. The earlier
2.45× ratio is superseded by the updated-base observed 1.33× comparison.
Fences supply current GPU pixels to CPU primitive fallbacks, DirectDraw pixel
access and DIB-based Flip presentation; pending/dirty flags coalesce repeated
CPU operations until another GPU draw. Aggregate counters do not identify the
specific two triggering calls per frame. See the benchmark report for details.

Follow-up caller census identifies both triggers in all 334 measured frames:
`d3da.dll` RVA `0x4ce9` invokes Device2 DrawPrimitive with LINESTRIP=3,
TLVERTEX=3, count=2, flags=12; first fallback fences pending GPU work. RVA
`0x4fd4` invokes Surface Flip(NULL, DDFLIP_WAIT=1), causing the second fence.
No Lock-triggered readbacks occur during these samples. Guest stack arguments
and captured WASM call stacks independently confirm both. Artifacts:
`build/nfs3-readback-callers/`; reproduce with `--readback-census` in the NFS III
harness. Prior uninstrumented synchronization time accounts for about one
third of the measured wall-time gap, not all of it.

GPU LINESTRIP support added afterward: adjacent segments now use the existing
GPU line-list path, with each segment's first-vertex flat color. The NFS III
validation run (`build/nfs3-linestrip-gpu/`) measured 433 frames with zero
fallbacks, about 24 GPU lines/frame, one readback/frame exclusively from Flip,
and zero framebuffer re-uploads. The line fallback's readback is eliminated.
Rain remains visible and renderer error counts remain zero. This leaves the
DIB-based presentation readback as the remaining transfer in this workload.

Post-fix CPU profiles (`build/nfs3-post-lines-profile/`, `4f5e6330`) show the
D3D guest-main worker spends about 68% of sampled elapsed time in WASM
(mostly x86/x87 execution), 20% in draw processing and 6% synchronizing.
D3D still submits about 346 GPU draws/frame versus Glide's 221; its draw
timer is 21.45 ms/frame, Flip sync 4.66 ms/frame. Fixed-function shader source
generation/metadata lowering repeats before the GPU program cache lookup
and accounts for roughly 3.5 ms per measured frame. Static-plan caching and
ordered draw coalescing were the next candidates (implemented in the follow-up below).
Machine load 45–67 and profiling overhead preclude stable FPS claims.

The follow-up caches at most 64 validated fixed-function TL shader plans per
D3D9 device, refreshing viewport/depth/fog/alpha uniforms per submission.
Other fixed or mixed shader pipelines retain the full compiler. D3DIM also
coalesces adjacent draws with identical complete lowered state and immutable
texture generation, preserving primitive order and owning the vertex bytes.
Batches are bounded to 64 KiB and flush before texture changes, clears,
target/backing changes, CPU uploads, fallback and fences. New textures and
unvalidated states submit immediately; deferred failures are surfaced rather
than falling back only the last accepted draw. `drawCalls` counts guest draws,
`draws` counts actual GPU submissions, `mergedDraws` counts eliminated
submissions, and `submitMs` isolates backend submission time. `drawMs` now
includes descriptor validation and deferred flush work as well.

For CPU emulation, the same profiles suggest measuring guest-PC hot regions
and micro-op decline reasons before extending the tier across short leaf calls
or mixed integer/x87 loops. The Glide worker's x87 island fast path is 9.49%
of sampled elapsed time; halving that alone saves only about 4.7% of worker
time. Load/store dispatch and block transitions are additional candidates.
Do not equate broker/Atomics waits with x86 compute or assume that moving all
x87 stack slots into locals wins: `docs/x87-realistic-region-bench.md` already
records the difference between per-op dispatch and profitable longer regions.

Follow-up guest-PC/census profiling is complete in
[nfs3-emulation-profile.md](../nfs3-emulation-profile.md): three windows each
on Glide/D3D consistently identify the integer loop at `0x4c5f28..0x4c5f41`
(11–14% of residual block entries), interrupted by unsupported MOVSD pairs.
General MOVSD micro-op lowering was subsequently implemented and measured
on box3: the isolated record loop uses 47–56% less CPU, and the targeted
residual block entries fall by over 99.97%. Whole-game FPS is unchanged
within noise on the four-vCPU SwiftShader box; this is not a demonstrated
hardware-GPU gameplay speedup. The full compiler regression suite passes,
including direction, overlap, sparse-page seams and code invalidation.
See the linked report for the remote A/B and profile limitations.
The repeated four-FST
store loop at `0x4dec44` contributes another 2.5–2.9%; memory guard failures
were zero. These are entry shares, not predicted time savings.

The optional `tools/nfs-renderer-bench.js --profile` census identified every
sampled software fallback as primitive 3 (line strip), vertex type 3 (TL),
count 2: 2,496 calls over 104 frames. Rain is the likely source. Two full-DIB
readbacks per frame remain, not one per line. Earlier counters show virtually
identical triangle totals for D3D/Glide but 386 versus 229 GPU draws/frame and
40% more guest blocks for D3D. See `docs/nfs-renderer-benchmark.md` for evidence,
profiling limitations, artifacts and reproduction.

## NFS II game step (GAME/s)

`nfsw.exe` has no frame pointers, so `--trace-stack` EBP walks are garbage; the
chain below came from `--trace-stack=IDirectDrawSurface_Lock:12
--trace-stack-scan` during a race, confirmed with `--count`.

The race runs on worker thread T2. `0x4311f9` calls `0x443bb1` in a loop;
`0x443bb1` runs one race session (1 hit per race) and calls the per-frame
render step `0x43f116` from its loop at `0x444052` (the only call site).
`0x43f116` calls `0x43efab` with EAX=1,2,3 and presents once through `0x43f0af`
(474 steps vs 473 presents in one counted race). The 237K-Lock stack through
`0x4825fa`/`0x48eb14` is the multimedia-timer thread, not frames.

`perf.logicalFrame` is `{ address: 0x43f116, verifier: 0x444057 }`. Because the
step runs on T2, the HUD sums `get_logical_frame_count` across thread
instances (`ThreadManager.readWasmExportAll`); before that it read 0. Browser
race, Worker threads: GAME 10.7/s with the verifier agreeing.

CLI route to the race: `--threads --real-ticks`, then mousedown/mouseup on
RACE (130,310) a few times (batch rate varies 50-155/s, and an early click
opens Game Setup instead). Cooperative mode runs NFS II at ~1 batch/s.

## NFS III D3D horizon line (2026-10-06)

On the Direct3D driver (`nfs3_demo`, registry `Thrash Driver=d3d`) a black
1-px line crossed the race view at y=256; Glide was clean. The cockpit/HUD
overlay is drawn as 256x256 pretransformed (TL) tiles meeting at y=256 with
`TEXTUREADDRESS=WRAP` and tv running 0.002..1.002. Both rasterizers gave row
256 to the upper tile as well, whose extra row sampled tv=1.001, wrapped to its
texture's opaque first row, and painted black. Found with a per-pixel writer
trace at (600,256). Fixed for the software rasterizer in ce4256db (the scanline
walker stops before `y2`) and for WebGL in e273d87c (a -1/16 px bias on both
vertex mappings, so an integer edge owns a GL pixel centre only as a top/left
edge; 1/128 px was snapped away on SwiftShader). Evidence:
`scratch/runs/20261006-nfs3-d3d-horizon-line`. Right/left-edge (x) spans
in the software rasterizer are being audited separately.

## Additional dated branch findings

These historical observations supplement the current facts above; they do not establish a new current-main runtime result.

## Direct3D selection and cockpit edge history (2026-10-11)

The verified NFS III demo selection is registry
`HKLM\Software\Electronic Arts\Need For Speed III Demo`,
`Thrash Driver` REG_SZ `d3d` and `D3D Device` DWORD0, loading original
`d3da.dll`; `-d3d0` and `-D3D` did not select it in the launch probes.
Its Watcom `.bss` has VirtualSize0, RawSize32256 and PointerToRawData0;
copying file headers there produced a false "DLL already in use" message
through nonzero attach counter at preferred VA `0x60019148`. The corrected
loader zeroes unbacked sections.

An observed cockpit seam at y256 survived switching from software to GPU.
Adjacent256-pixel tiles use V from0.5/256 to1+0.5/256 with wrapping, making
the exact bottom edge sample the opaque roof row. Software excluded the
triangle's bottom row; the GPU correction used a1/256-pixel upward vertex
bias to choose screen-top ownership after Y flip, leaving line vertices
unchanged. Chromium captures showed the seam gone; that particular edge
correction had not yet been rechecked in Safari. The earlier Safari26.4
default-WebGL race run recorded234,894 triangles and zero executor errors;
it is separate from the edge-correction validation.

### Published Glide path on M1 Chrome, 2026-12-06

The desktop shortcut uses the original `voodooa.dll`. A 20-second profiled
window on Rocky Pass used seed 12345 and hardware ANGLE/Metal. The race ran
with the throttle released after a ten-second warmup. The original Glide
counter recorded 430 swaps at **21.49/s** and **97.95 browser-process CPU
ms/swap**. The machine was contended (one-minute load 27.7–33.6), so this is
an attribution run. Each swap submitted about 199 draw packets and six
upload packets. The active renderer recorded zero readbacks.

The render worker's top sampled self-time entry was `_linearSample`
(23.6%), followed by `bufferData` (13.5%). `uniform4fv` and
`setUniform` together took 15.1%. The first small test is to cache the
layout's attribute offsets and reuse scratch storage for the existing
per-triangle coverage correction. A larger experiment would carry its
correction values with the vertices and combine draws while retaining
triangle order and pixel parity. The guest-main worker also spent 23.8%
of its sampled self time in `$uop_fast` and 4.5% in the `math_pow2`
import, with several x87 handlers in its top entries.

The Direct3D arm loaded its original DLL and produced frames. The harness
failed to capture the active context's renderer string, so no hardware
Direct3D FPS comparison is available. The standalone harness adapted the
worker instantiation hook, launch option, DLL mapping log and frame
readiness check. It served the current Wasm build from `bd68b7059`, with
the palette experiment disabled by the default optimizer mask. Evidence is
in `/private/tmp/nfs3-fps-20261206/verified/`.

### Shared WebGL draw-state experiment, 2026-12-06

The isolated candidate uploaded one index buffer per screen-linear draw
packet without a destination snapshot or occlusion query. It still submitted
one GL draw per triangle, in order. Other draw routes shared the second
change, a per-program revision check for pixel-shader constants.

On M1 Chrome with hardware ANGLE/Metal and identical Wasm, four profiled
20-second windows in control/candidate/candidate/control order produced
32.19, 29.39, 22.98, and 31.54 Glide swaps/s. At about 1,420 triangles per
swap, sampled render-worker time fell from 14.73 to 13.20 ms/swap and
`bufferData` from 2.18 to 0.59 ms/swap. Total browser-process CPU rose from
76.88 to 81.25 ms/swap. Host load varied across the four windows. The
combined patch stays isolated pending a gameplay throughput win.

The Chrome scenario passed 128/128 checks on each of WebGL 1 and 2. The
Chrome Direct3D palette oracle, native OpenGL mip-chain test, subpixel
coverage, and Glide chroma pixel tests also passed. The patch, trial
summaries, raw profiles, and test logs are in
`/private/tmp/nfs3-fps-20261206/shared-webgl/`.

### Coverage-only follow-up, 2026-12-06

The separate candidate caches attribute locations and shift uniform names
per layout and pixel shader. It opens one vertex DataView per packet and
reuses the four-lane uniform scratch array. Index uploads, draw order and
triangle coverage math follow the existing path.

A bounded capture from the original NFS III Glide renderer replayed the
same race. All 72 measured frame images matched byte for byte in Chrome
on the Apple M1 Metal backend. The window replayed 22,402 records, 10,626
draw packets and 90,886 triangles. Across four fixed-work trials per arm,
median Chrome renderer-process CPU fell from 692 to 485 ms. Median wall
time through GL completion fell from 578 to 372 ms. Frame hashing ran in
a separate pass.

Four unprofiled 20-second live windows in control/candidate/candidate/control
order recorded 45.24, 46.64, 37.99 and 39.04 Glide swaps/s. The averages
were 42.14 and 42.32 swaps/s, while total browser-process CPU averaged
55.59 and 51.63 ms/swap. Host load varied. The replay establishes renderer
savings, and the live comparison leaves overall FPS unresolved.

Six regression suites passed, including the 25,441-check native WebGL
suite, browser WebGL 1 and 2, Direct3D palettes, OpenGL mipmaps and Glide
chroma/pixel coverage. Replay, live measurements and test outputs are
under `/private/tmp/nfs3-coverage-20261206/`.

### Longer live Glide and legacy Direct3D, 2026-12-07

The same coverage-only candidate ran on M1 Chrome with the original DLLs
and hardware ANGLE/Metal identity confirmed from the active renderer
Worker and CDP. Seed 12345 and the original coast-in-race route were
held constant. Four 60-second Glide windows in control, candidate,
candidate, control order averaged 31.17 and 29.80 swaps/s. Total browser
CPU was 70.21 and 70.11 ms/swap. Renderer frame interval p95 averaged
60.45 and 57.93 ms.

One 45-second legacy Direct3D hardware pair recorded 34.53 and 43.93
guest flips/s, 53.17 and 42.59 browser CPU ms/flip, and renderer interval
p95 of 43.40 and 31.70 ms. The first control timed out during page
navigation. The successful retry waited for the launcher to be ready,
and measured the same game path. Host load varied in both comparisons,
so the Direct3D pair is directional evidence, with no broad live FPS
claim. The summary of all attempts was
`/private/tmp/wa-perf-followup-20261206/nfs/summary.json`.

**Status (2026-12-10):** the coverage-only change is on main as
`2b15dd21e` ("Reuse WebGL triangle coverage inputs and scratch storage",
`lib/gpu-stream-webgl.js`); the shared draw-state experiment (per-packet
index buffer, per-program constant revision) is not. Every
`/private/tmp/nfs3-*` and `/private/tmp/wa-perf-followup-20261206` path
cited in the three sections above was lost when tmp was cleared.
