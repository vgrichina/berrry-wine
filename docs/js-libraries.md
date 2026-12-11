## JS Libraries (`lib/`)

| File | Purpose |
|------|---------|
| `mem-utils.js` | Shared memory utilities (readStrA, readStrW, g2w) |
| `host-imports.js` | Shared WASM host imports (GDI, file I/O, registry, help system) |
| `renderer.js` | Win98 canvas renderer (windows, controls, menus, dialogs, drawing) |
| `renderer-input.js` | Renderer input handling (mouse, keyboard, menu interaction) |
| `dib.js` | DIB → RGBA decoder (1/4/8/24/32 bpp + RLE4/RLE8); used by both guest BITMAP rendering and host icon extraction |
| `resources-icon.js` | Browser-side PE walker that extracts the desktop icon from each app's exe at page load (RT_GROUP_ICON → RT_ICON → DIB → data URL) |
| `dll-loader.js` | DLL loading, relocation, import patching |
| `hlp-parser.js` | Windows HLP file parser (B+tree, Hall phrase decompression) |
| `thread-manager.js` | Multi-thread support via separate WASM instances |
| `guest-main-owner.js` | Explicit local or Worker main-guest execution, export calls and snapshots; callers await operations and never fall back to the host shadow |
| `heroes3-walk-observer.js` | Opt-in bounded main-Worker timer-handler records for Heroes III pacing diagnostics; [usage and measurement limits](heroes3-walk-observer.md) |
| `storage.js` | localStorage-backed registry and INI file persistence |
| `filesystem.js` | Virtual filesystem for file operations |
| `vfs-host-files.js` | Expands explicit CLI `--vfs-include` globs within their bounded host roots |
| `vlan-wire.js` | Virtual LAN transport: loopback segment (instances in one process) and process wire (emulators in separate OS processes over child IPC). Carries opaque frames only — all routing lives in WAT |
| `compile-wat.js` | Browser-side WAT → WASM compiler (wraps wabt.js) |
| `gpu-stream-host.js` | GPU stream v2 kick host: drains the WAT ring (Glide, D3DIM, D3D8/9) into the `gpu-stream-webgl.js` / `gpu-stream-software.js` executors, or a null executor. D3D8/9 have no other path since d3d9-retire S4 (`d3d9-host.js`, `d3d9-backend.js` and `d3d9-render-worker.js` were deleted); `ctx.d3d9GpsBackend` (`webgl`/`software`/`null`/`none`) picks the executor |
| `gpu-stream-switch.js` | Live GPU renderer switch (WebGL ↔ Software, software quality) for one ring: a `Ledger` of what records said and executors cannot be asked, and a `Switcher` that rebuilds the new executor at a PRESENT boundary. See "Switching the GPU renderer live" below |
| `d3d9-shader.js` / `d3d9-software-backend.js` | D3D9 shader-IR → GLSL compiler used by the WebGL executor; native WAT software rasterizer `Device` used by the software executor |
| `d3d-command-stream.js` | D3DIM (DX5–7) legacy `Encoder` only: RECORD_FLIP / RECORD_GL into the shared render worker; the D3D8/9 neutral command queue was removed |

### Rendering surfaces

One offscreen **back-canvas** per top-level hwnd (sized to full window), allocated lazily by `renderer.getWindowCanvas`. All guest GDI and all WAT-dispatched child WM_PAINT draws land here via `_getDrawTarget` in `host-imports.js`. `repaint()` blits each back-canvas to the screen in z-order — the screen canvas is a composite target, not a drawing target.

Child controls painted via `_drawWatChildren` use `_activeChildDraw = { canvas, ctx, ox, oy, hwnd }` to short-circuit DC resolution. `ox/oy` are **window-local** (back-canvas coords, not screen coords) so children composite coherently with the guest's own paint output.

Don't add a second drawing surface. If a GDI call needs to hit the screen, route it through the parent window's back-canvas with the right offset.

OpenGL window presentation can retain its existing GPU layer instead of reading
every frame into canonical window bits. This requires the WASM
`gl_window_readback_version` capability and a canonical top-level window surface.
The renderer marks offset28 of its shared GDI window-surface record GPU-owned.
Before a GDI source or destination descriptor exposes those bits, WAT checks the
flag and synchronously calls host opcode `0x10002` to materialize the latest
front. The Worker route uses the same synchronous broker barrier. Ordinary GDI
surfaces have a clear flag and incur no host/RPC call. After materialization,
GDI writes and later GL presents retain their temporal ordering.

Resize and GL context retirement resolve pending ownership before replacing
storage or detaching the layer. Bitmap GL drawables, child windows with shared
parent backing, and older modules keep eager publication. The compositor may
display a GPU-owned layer directly; guest screen reads still use the existing
composited-screen readback path.

OpenGL display gamma is applied by `presentation-filter.js` to the final
window composite, using the process's `SetDeviceGammaRamp` RGB lookup tables.
`renderer.js` selects the foreground OpenGL window's process; local and Worker
GL frame layers carry `api: 'opengl'`. Identity ramps retain the direct-canvas
fast path. GL attachments, bitmap drawables, canonical GDI storage and guest
screen reads stay uncorrected. DirectDraw and Direct3D presenters retain their
own gamma handling and do not opt into this pass. There is no separate pass
over the scaled output: GPU scalers apply the tables to the source texture,
and Canvas2D scalers draw through an SVG `feComponentTransfer` table filter,
falling back to one source-resolution WebGL copy where the filter cannot
reproduce the tables exactly. The filter path is checked once per ramp with
a 256-pixel readback; otherwise no CPU frame readback is made, though the
WebGL fallback copies a source-sized image from WebGL into Canvas2D each
frame (about 1 ms/frame in headless Chrome on an M1). Measurements:
`docs/re-notes/quake3-demo.md`.

### Switching the GPU renderer live

The toolbar's **GPU** select (WebGL / Software) and **Software quality** select
apply to running apps, not only to the next launch. `index.html`
`setD3DRenderer` / `setSoftwareQuality` call `host.js setGpuRenderer` on every
running app, which calls `ctx.gpsSwitchRenderer` (`lib/host-imports.js`). That
asks each open GPU-stream bridge (Glide, D3DIM = DX2-7, GL, D3D8/9) to
`switchBackend`. A non-GPU app has no bridge, and nothing happens to it. The
choice still steers each later launch (`window.WineD3D`). It is also written
into the URL (`?d3d-renderer=software`, `?sw-quality=`), so a reload keeps it.
The old URL parameters (`?d3d9-renderer=`, `?d3d9-gps=`, `?gl-gps=`,
`?glide-renderer=`) still pick the launch executor.

**The guest never learns the executor changed.** Only the consumer of the
ring is replaced, on the render Worker (message `{t:'gps-switch'}`, answered at
once, verdict later as `{t:'gps-switched'}`) or on the page for the local
route. `lib/gpu-stream-switch.js` keeps a **ledger** of every record the
executor ran. `drain()` calls its `observe` hook after each record, while the
bytes are still in the ring. At the first PRESENT allocated after the request,
it builds the new executor out of ordinary records and adopts it for the rest
of that drain. The old executor is closed. Authority is split:

- The **ledger** supplies what only the records said:
  - each live id's CREATE, and its SHADER / LAYOUT / SAMPLER record (an
    executor keeps compiled forms, not the IR);
  - the sticky state the producer never re-sends while it is unchanged:
    TARGETS, VIEWPORT, RASTER, CLIP, BIND (filtered to live ids) and CONSTS
    (merged per stage);
  - each depth target's last full-rect clear value.
- The **old executor** supplies the bytes the guest will not resend:
  - texture levels and cube faces, via `exportImage` (WebGL reads TEX2D
    levels back through a temporary FBO, and cubes from its CPU copy);
  - vertex and index buffers, via `exportBuffer`;
  - render-target pixels, via `exportTarget`.

  Each comes back as an `UPLOAD`.

**Capabilities.** At request time the ring's capability block is narrowed to
the AND of both executors. After the switch it becomes the new executor's.
The GL producer reads the block on every ask (`src/09a8gt-gl-gps.wat`
`$glg_cap`), so it follows the change. D3D9, D3DIM and Glide cached the block
when they opened. For them, a switch is **refused** when the new executor
lacks any bit the old one stated, except the two depth-readback bits only GL
asks for. A refused switch keeps the old executor, and the select's note says
**"applies on next launch"**. The programmable D3D9 profile (`d3d9Programmable`)
is always refused: what the guest was told depends on the launch executor's
shader VM.

**Software quality** is a per-batch setting of the native device. It is set
at the next PRESENT, so the next frame uses it.

**Limits.**

- Depth and stencil drawn since the last full clear are not carried over: no
  executor uploads a depth target, and WebGL cannot read one. The new target
  starts at that clear's value, or at far/0 if there was none. Such ids are
  reported as `lost`, and the guest's next depth clear (in most engines, the
  next frame) makes them exact again.
- WebGL1 cannot attach a texture level above 0 to a framebuffer, so it cannot
  read one back. The WebGL executor therefore keeps a CPU copy of levels 1 and
  up of each mipmapped 2D texture (`shadow`, written by UPLOAD and COPY) when
  it runs on WebGL1, and the export reads that copy. WebGL2 reads every
  level from the GPU.
- The software executor refuses textures above 2048 and sampler slots above 5.
  A scene that holds such a texture or shader cannot move to software.
- The switch waits for the next PRESENT that is not inside an occlusion
  query.
- Not switchable: snapshot sessions (the executor is journaled), a
  `--gpu-stream-dump` run, the CLI's node render owner, a device restored
  from a snapshot on the local route, and the `null`/`none` executors.

Tests: `test/test-gpu-stream-live-switch.js` switches A → B → A mid-stream on
a synthetic D3D9-shaped scene. A is WebGL on headless GL, otherwise
software. The test checks that every frame after each switch is byte-equal to
a fresh launch on that executor, and also covers the quality timing, a refusal
and the keyframe's constants.

### CRT presets

The debug toolbar's CRT select (`Off` / `VGA monitor` / `Arcade/TV`, plus
optional Curve and Persistence) is stored as `{ preset, curvature,
persistence }` under `wine-assembly:crt-effects`; an old `{ scanlines, mask,
glow }` value reads as `vga` if any flag was on. With a preset on,
`presentation-filter.js` **replaces the scaler**: one beam pass reads the
native frame (cropped, display-gamma corrected) and draws the output rectangle
directly — decode 2.4 to linear, two nearest beam lines x four horizontal
taps, a vertical Gaussian spot that widens with gun intensity and is
integrated over the output pixel, a quarter-resolution halation buffer, and a
phosphor mask in device pixels with brightness compensation, then encode 2.2.
The selected scaler does not run (`lastBackend` is
`webgl-beam+crt`, `lastCrt` reports lines/doublescan/mask/bloom). VGA
doublescans sources of 300 rows or fewer. The mask is dropped when a canvas
pixel is not a whole number of device pixels and faded in below ~2.25 output
pixels per source pixel; the line structure fades to a flat beam below ~2
output pixels per line; halation is skipped for the filter's lifetime on a
>2 MP output measured slower than 12 ms. Without WebGL, or when the output is
smaller than the frame, presentation falls back to the selected scaler with no
effect. `tools/crt-stills.js` renders reference frames through every preset at
chosen CSS sizes and DPRs and reports brightness against Off.
