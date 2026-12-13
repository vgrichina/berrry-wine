# Sid Meier's SimGolf Demo

## Source and preparation

The local fixture comes from `https://archive.org/details/Simgolfdemo`.
Archive.org's `simgolfdemo.exe` is 41,170,929 bytes with SHA-1
`81b72aea22cb147979cb3068588cab8b024f8cea`. It is an InstallShield
self-extracting cabinet containing `Disk1/data1.cab` and `Disk1/data2.cab`.

`test/candidate-corpus/manifest.json` extracts the `Program Executable` and
`Program Files` groups with `unshield`, then merges them into
`test/binaries/candidates/simgolf-demo-installer/installed/`. The complete
installed view has 1,763 files totaling 65,166,518 bytes (62.1 MiB). Its six
EXE/DLL binaries total 4,722,342 bytes; the remaining 1,757 data files total
60,444,176 bytes. Keep it local: the bundled
EULA says no part of the software may be copied without Electronic Arts'
prior written consent, so this fixture must not be committed or deployed.

Recreate it with:

```bash
node tools/fetch-candidate-corpus.js --id=simgolf-demo-installer --force
```

## Runtime

`golf.exe` imports game code from `Terrain.dll` and Bink video support from
`binkw32.dll`; the remaining local runtime graph uses `jgl.dll`, `sound.dll`,
and `Mss32.dll`. All five must be explicit DLL seeds. The game opens its PCX,
FLC, WAV, and configuration assets relative to the executable, so the launcher
mounts the complete prepared tree at `C:\` through the generated local browser
manifest.

The tested CLI form is:

```bash
node test/run.js --app=simgolf_demo --quiet-api --quiet-blocks \
  --max-batches=1000000 --batch-size=50000 --max-seconds=30 \
  --png=/tmp/simgolf.png
```

On the committed `fbccf19d` baseline this loads all five DLLs, creates a
640x480 window titled `Sid Meier's Next Game`, starts the Miles sound thread,
and renders the SimGolf demo loading screen without a crash. The first load is
CPU-heavy because the game preloads a large part of its 1,762-file asset tree;
a 30-second headless run reached the loading screen but not the main menu.

`Terrain.dll` imports OpenGL 1.1 client arrays. The compatibility frontend
supports its measured `glEnableClientState`/pointer/`glArrayElement` path plus
the remaining imported scalar and vector aliases. A threaded WebGL browser run
against the local server remained running for 45 seconds with no runtime crash;
the earlier `glEnableClientState` and `glTexParameteri` traps no longer occur.

The initial gameplay view was black for two independent presentation reasons.
SimGolf creates its OpenGL context before its ordinary GDI interface surface;
the later GDI attachment used to discard the live GPU layer. It also uses a
single-buffered context and ends frames with `glFlush`, never `SwapBuffers`.
The renderer now retains a `kind: 'gpu'` layer across that GDI attachment, and
`glFlush` publishes the WebGL front buffer. A browser capture after 60 seconds
showed the textured course and water, with the GPU layer at presentation
sequence 20 and WebGL error 0 instead of an unchanged black sequence-0 canvas.
Terrain.dll calls `glFlush` up to three times while assembling one visible
update. Copying and repainting on every call exposed intermediate course passes
during scrolling and repeatedly stalled the page. Browser publication is now
coalesced to one animation-frame callback; all GL commands still flush
immediately, while the compositor snapshots the latest completed front buffer.
A controlled browser edge-hover produced clean before/after course captures,
and a comparable run reduced compositor publications from 23 to 13.

Miles Sound System keeps two DirectSound ring voices looping during gameplay.
Those voices were audible initially, then the browser idle watcher suspended
the AudioContext because only waveOut and CD activity counted as active audio.
Looping DirectSound voice IDs now keep the audio session hot until `Stop`.
Unlock refreshes also replace the acquired Web Audio source at its current
wrapped loop offset instead of mutating an already-started `AudioBuffer`, which
browsers do not provide as a streaming contract. The old and new sources meet
at one scheduled audio-clock boundary, keeping the DirectSound cursor stable
without replaying stale mixer data. A final browser run retained
`AudioContext.state === "running"` at 87.7 seconds with two looping voices and
two live sources.

The glitch that remained after all of that was not a streaming problem at all.
Miles does not service this ring through `Unlock`: a headless run reaches the
loading screen having issued exactly **one** `Lock`/`Unlock` pair, and the
browser voice counters show the refresh path firing a handful of times against
20-30 plays. What Miles actually does, two or three times a second, is
`Stop` / `SetCurrentPosition` / `Play(DSBPLAY_LOOPING)`. The host built the
looping `AudioBuffer` out of `len - startOff` bytes — the tail after the
cursor — and `GetCurrentPosition` then reported a cursor modulo that tail.
Miles set its next position from that reading, so the tail collapsed on
itself: a captured op timeline showed `startOff` going 65511, 65524, 65535,
65535 … on a 65536-byte ring, i.e. a 25-byte, then 12-byte, then **1-byte**
buffer of 22 kHz PCM looped at full volume. That single sample is the reported
glitch.

A looping DirectSound buffer is a ring: the cursor starts at `startOff` and
wraps through the whole buffer. `playRing` now decodes the entire ring for a
looping play and starts the source at `startOff` seconds in (`playStart` stays
the instant byte 0 would have sounded, so the tap and the cursor keep one
origin), and `getPos` wraps `(startByte + played) % ringBytes`. A one-shot
still plays only `startOff..end`. After the fix the same probe shows the voice
playing all 65536 bytes (0.743 s at 22050/2/16) with live content in the ring,
and the guest's own `startOff` values spread across the whole buffer (12701,
60817, 4371, 34553) instead of pinned at the last byte — the feedback loop is
gone. `test/test-directsound-ring-wrap.js` pins both halves.

Rendering remains CPU-bound. A clean five-second page sample during gameplay
observed 130 animation callbacks (about 26 fps), with a 38.6 ms mean interval,
166.7 ms maximum, and 35 intervals over 33 ms. An API trace explains the main
cost: one sample contained 15,312 `glArrayElement` and `glTexCoord2fv` calls and
5,245 separate `glBegin`/`glEnd` triangle spans. The command stream keeps those
calls off the browser thread, but Terrain.dll still emits thousands of tiny
independent primitives. Improving this needs measured cross-span batching; it
is not an asset-loading or audio throttle problem.

## The interface was buried under the OpenGL layer

SimGolf draws its terrain through OpenGL and its whole interface — club
header, money/mood/score strip, the control pod, the intro dialog, tutorial
text — with GDI into the *same* window. There is only one window: a browser
probe over `sharedRenderer.windows` returns a single hwnd (0x10001) whose
`_gpuFrameLayer` is the GL context's presentation canvas.

The renderer published that canvas as a layer the compositor painted *after*
the window's GDI back canvas, unconditionally, at every draw site. That order
is correct for DirectDraw and Direct3D — a present there is a whole-surface
flip, and the exclusive-fullscreen path keys off `_dxFrameLayer` — but it is
wrong for a single-buffered GL context, which shares the window's device
context: the app's GL output and the GDI it draws next compose in **time**
order. Everything the app drew after `glFlush` was painted over.

The measurement that names it: with the merge disabled in-page
(`sharedRenderer.mergeGpuLayerIntoBackCanvas = () => false`) an 85-second run
shows terrain and *no* interface at all; with it enabled the same run shows
the club header, the strip, the pod and the intro dialog composited over the
GL frame, with no hand keying.

`renderer.mergeGpuLayerIntoBackCanvas(hwnd)` now stamps the flushed front
buffer into the window's own back canvas, `_overlayFrameLayer(win)` withholds
a merged GL layer from every composite site, and `gl-compat`'s
`flushFrontBuffer` does the publish synchronously with the guest's flush while
still coalescing the *screen repaint* to one animation frame (the codex
flicker fix). Pinned by `test/test-opengl-gdi-composite-order.js`.

Still open, and separate from the ordering: GL presents stall. A 250 ms
sampler over one run has the context appear at 51 s, climb from writeSeq 1 to
41 between 58 s and 69 s (about 3.6 presents/second) and then stop entirely,
leaving whatever partial pass the buffer held — which is why the terrain area
is largely black in a late screenshot while the interface is correct. The
control run with the merge disabled is partial in the same way, so this is not
the compositing change.

## The black L-shape and the misplaced interface: the display mode was discarded

The screenshot that looked "mostly black with the UI floating on it" was two
symptoms of one cause. The window was 940x734 while the guest had called
`glViewport(0, 0, 800, 600)`, so GL rendered into the bottom-left 800x600 of a
larger drawable and the remainder stayed cleared — a black L along the right
edge and across the top. The row census matched exactly: 80 of 94 sampled
columns carried content (800/940) and 13 of 74 sampled rows were empty
(134/734). The interface was not misplaced at all; it was laid out for 800x600
inside a 940x734 window.

`$change_display_settings_core` in `src/09a3-handlers-audio.wat` answered
DISP_CHANGE_SUCCESSFUL and threw the resolution away — its own comment said
"The mode itself is not honoured". It now requires
`dmFields & (DM_PELSWIDTH|DM_PELSHEIGHT)`, reads width/height at +108/+112 and
bpp at +104, rejects anything outside 64..8192 with DISP_CHANGE_BADMODE,
publishes the mode through the DirectDraw-shared
`$dx_display_{w,h,bpp,mode}_set` state, then resizes `$main_hwnd` with
`$host_move_window`, recomputes the client rect and posts WM_DISPLAYCHANGE /
WM_MOVE / WM_SIZE. After that the window, the client rect, the GL canvas and
the viewport all read 800x600 and the interface lands where it was designed
to: club sign top-left, title centred, gauges top-right, control pod in the
bottom-left corner.

Resizing the drawable reallocates and clears the framebuffer, and SimGolf
redraws on demand, so the switch also calls `$invalidate_hwnd` on the target —
without it the course stayed black because nothing asked for a repaint.

`test-caesar3-fullscreen-metrics` and `test-pinball-fullscreen-menu` fail
around this code, but they fail with the dmFields mask set to an impossible
value too, so they are not this change.

## Why the course was black on screen while the GL buffer was 55% non-black

Both numbers were true at the same instant: `_gpuFrameLayer.canvas` measured
2716 non-black cells of 4800 while the window's back canvas measured 512 — the
interface and nothing else.

A top-level window's back canvas is not a surface. It is a *derived cache* of
WAT-owned canonical DIB bits (`canvas._waCanonicalPresentation`), and every
`_waFlushCanonicalSurface` re-uploads the guest's pixels over whatever the
canvas holds. The first version of the merge drew the GL front buffer onto the
canvas with `drawImage`, so it survived exactly until SimGolf's next GDI paint
dirtied that region — which, with an on-demand redraw of the interface, is
constantly.

The merge now writes through `GdiSurface.writeRgbaRect` into the canonical
storage itself. A flush then reproduces the GL frame rather than erasing it,
and guest GDI issued afterwards overwrites the same bytes — which is precisely
the single-buffered GL/GDI time ordering we wanted, expressed in the surface
that actually owns the pixels. The canvas-drawing path stays as a fallback for
windows with no canonical presentation. Pinned by the second half of
`test/test-opengl-gdi-composite-order.js`.

### …but the canonical write was not the whole answer

With the merge writing canonical bits, the course is *still* black on screen at
87 s and 107 s. A 51-second in-page timeline (probe `evalfile:` step hooking
both `mergeGpuLayerIntoBackCanvas` and the window surface's `markDirty`) says
why, and it is not a compositing question at all:

- **zero merge calls in 51 seconds** — the GL side never publishes again;
- the layer canvas holds a constant 2410 non-black cells of 4800, i.e. one
  stale frame that never changes;
- the guest marks the **whole** `0,0,800,600` client dirty about 3.3 times a
  second, forever.

So SimGolf is repainting its entire client with GDI several times a second and
contributing no GL frames at all. Nothing could have kept a GL frame on screen
under that: a full-client canonical upload every 300 ms overwrites whatever the
last merge wrote, and correctly so — that is what the guest asked for. The
remaining bug is that the GL stream stops, which is the "GL presents stall"
observation from the previous section, now measured from the other end.

### What SimGolf's OpenGL usage actually is

An in-page census of every opcode reaching `lib/gl-compat.js`'s bridge (hooking
`OpenGLHostBridge.prototype.call`; `--trace-api` cannot see this, because the
guest main thread runs in a Worker and brokers GL to the page) over 90 seconds:

```
   4440  packed draw (GLCommandStream.PACKED_DRAW_OPCODE)
   3013  glBindTexture      482  glTexImage2D      482  glGenTextures
   1896  glTexParameteri    474  glTexEnvi          34  glLoadIdentity
     32  glFlush             32  glPushMatrix/glPopMatrix/glRotatef/glTranslatef
      1  wglCreateContext     1  wglMakeCurrent      1  glViewport   1  glOrtho
  11056  TOTAL
```

Every one of them lands in seconds 31–36 of the run. The totals are identical
when read at 60 s and again at 90 s: **after second 36 the guest issues no GL
call of any kind**. There is no `glClear` in the census at all, and only 32
frames were ever flushed.

That is a normal single-buffered OpenGL app: upload the course textures, draw
the course once, and then leave it there — the front buffer *is* the window, so
the pixels persist and only the interface needs redrawing. Which makes the
3.3 Hz full-client `markDirty(0,0,800,600)` on our side the anomaly, not the
missing GL frames. `tools/gl-opcode-names.js` names these opcodes from the same
`CALLS` table the bridge dispatches on.

### Ruling out the background erase

`$host_erase_background` fills the *whole* client with the class brush and
`$dc_apply_client_erase_clip` clips to the whole client rather than to the
update region, which looked like an exact match for a 3.3 Hz full-client black
write. It is not: `--trace=erase` over a 70-second browser run records **one**
erase in total (`hwnd=0x10001 brush=0x30014`). Whatever repaints the course
area, it is the application's own drawing, not USER's background fill.

(The whole-client erase clip is still wrong against Win32 — the WM_ERASEBKGND
DC is clipped to the update region there, so a small invalidation should erase
a small rectangle. It is simply not this bug.)

A marker test pins how aggressive that drawing is: stamping a 200x150 magenta
block into the canonical bits where the course belongs and sampling the same
8x8 patch every 200 ms gives magenta at t=1 ms and **solid black at t=201 ms**,
every time. The guest actively writes black over the course area several times
a second.

### The course is rendered into a DIB, not into the window

`--trace-api=BitBlt,StretchBlt` over a 90-second browser run (without
`--threads`, so the guest main thread stays on the page where API tracing can
see it) shows one steady pipeline, every surface 800x600:

```
 149  StretchBlt(0x0031000a <- 0x0031000b)     ;; base layer up
 161  StretchBlt(0x00310007 <- 0x0031000a)     ;; composed
 161  BitBlt    (0x00310001 <- 0x00310007)     ;; onto the window DC
```

SimGolf composes its whole frame through two intermediate memory DCs and blits
the result over the entire client. `0x0031000b` is the deepest source in the
chain — the layer everything else is built on, and the natural home for the
course.

That is the Win98 `PFD_DRAW_TO_BITMAP` pattern: create the GL context on a
memory DC holding a DIB section, let GL render the course into those bits, then
blit the DIB around with ordinary GDI. It explains every measurement at once —
why GL renders 32 frames and stops (the course only needs redrawing when the
view changes; the DIB is blitted from thereafter), why the app rewrites the
full client 3.3 times a second, and why the course is black (we never wrote the
DIB).

`src/09a8b-handlers-opengl.wat` is where it goes wrong. For `wglCreateContext`
and `wglMakeCurrent` it reads the owning HWND out of the DC and, when there
isn't one — precisely the memory-DC case — substitutes `$main_hwnd`:

```wat
(local.set $aux (i32.and
  (call $gdi_dc_get_field (local.get $arg0) (i32.const 92) (i32.const 0))
  (i32.const 0x7FFFFFFF)))
(if (i32.eqz (local.get $aux))
  (then (local.set $aux (global.get $main_hwnd))))
```

So a bitmap-target context is treated as a window-target one: its output is
published as a window layer, and the DIB the application actually blits from is
never written.

### A bitmap has no host presentation until somebody asks for one

The first attempt at the fix tagged the bitmap's *surface id* (`+40` in the
48-byte `GdiBitmap` record) and had `lib/gl-compat.js` look it up in the host's
`_gdiSurfacePresentations` map. That map came back empty every time, so
`createBitmapContext` returned 0, `wglCreateContext` failed, and SimGolf quit
during startup — a strictly worse outcome than the black course.

The reason is structural rather than accidental. `host_gdi_surface_create` — the
only thing that puts an entry in that map — has exactly four call sites in the
whole tree:

```
src/10e-gdi-metafile.wat:315     an EMF playback target
src/10f-gdi-dc.wat:1441          a top-level window's canonical surface
src/10f-gdi-dc.wat:1540          $gdi_dx_dc_bind, a DirectDraw surface DC
```

An ordinary `CreateDIBSection` bitmap is not among them. The WAT rasterizer
draws into the record's own bits and never needs a host-side twin, so a memory
DC's DIB is invisible to JavaScript by design; `+40` stays 0 for its whole life
and `host_gdi_surface_upload` calls naming that bitmap are no-ops.

So the WGL handler has to *create* the presentation before it can name the
bitmap as a drawable — 12 fields straight out of the record, with the bitmap
handle as the id (the convention `gdi_surface_upload` already uses for bitmaps
at 10a:764), then `+40` written back so `DeleteObject` retires the host surface
with the bitmap. Only then does `aux` get the `0x80000000` tag. A record that
fails `$gdi_bitmap_record_valid`, or a create the host refuses, still falls back
to `$main_hwnd`: a wrong drawable draws in the wrong place, but a refused
context makes the game exit.

### The remaining black wedge is geometry the guest never submits

With the bitmap target wired up the course renders, but a straight-edged black
triangle stays in the upper right. Three measurements, all in the browser under
`--threads --gpu`:

1. **A magenta pre-clear of the drawable.** A temporary `?glclear` hook painted
   the WebGL drawable magenta at `wglCreateContext`, before the guest ever drew.
   The wedge came back *magenta*, not black — so nothing rasterizes there. It
   also showed the same magenta between individual terrain tiles wherever the
   burst had not finished, which is what the "triangular notches beside each
   pond" were.
2. **A screen-space census of every batch the frontend rasterizes.** A `?glprobe`
   hook transformed each `_drawGeometry` batch by the live modelview×projection
   and accumulated a 40×30 occupancy grid of the 800×600 client. Every cell is
   covered except a triangle in the upper right whose edge has slope 0.5 — the
   isometric axis. Nothing we drop: `_drawGeometry` is never called for it.
3. **A 180-second draw-count series.** `draws` goes 8231 → 8677 between t=5s and
   t=180s, i.e. about one batch per `glFlush` — the steady-state interface draw.
   The terrain burst is over and the wedge is not being filled in later.

So this is not a lost batch, a dropped primitive or a publish that erases the
guest's own pixels. **The guest culls it.** The wedge is the part of the client
outside the map-space rectangle SimGolf decided was visible, and its image on
screen is a diamond whose edge crosses our 800×600 client.

Two hypotheses tried and rejected:

- *We overwrite guest GDI content there.* True in general and **the cause of a
  separate, larger bug** — see the next section — but not the cause of the
  wedge: publishing only the pixels GL rasterized leaves the wedge black, so
  there is no guest content underneath *it*. The measurement that first said
  "we erase 12–196 pixels a frame, never the ~43600 the wedge covers" was
  survivor bias: the *first* publish had already destroyed the GDI content, and
  SimGolf redraws on demand, so from then on the before/after sampler compared
  two black rectangles and reported `bothBlack` 43632 for the whole window.
- *The terrain burst is cut off.* The burst is genuinely slow — at 60s one run
  had covered half the client and another all of it but the wedge — but it does
  finish, and the wedge survives it.

The remaining question was a guest-side one — what does SimGolf compute its
visible map rectangle from — and the answer is: from a hard-coded table, and we
feed it the right row.

## The world rectangle is a per-resolution constant, and 800x600 is in the table

`Terrain.dll+0x8cf7` sets the projection for the 3D pass, and before it does it
picks the size of the world it will show from three literal pairs keyed on the
client size it was given:

| client | world extent |
|---|---|
| 800x600 (`0x320 x 0x258`) | 1767.8 x 1325.7 |
| 1024x768 | 1809.5 x 1357.6 |
| 1280x1024 | 1740.6 x 1392.5 |

then applies the zoom step (`x4`, `x2` or `x1` for zoom modes 1, 2 and 4) and
calls `glOrtho(-w/2, w/2, h/2, -h/2, 5000, -5000)`. A live trace of the guest's
matrix calls from page load reads

```
glViewport 0 0 800 600      (canvas 800x600)
glMatrixMode GL_PROJECTION; glLoadIdentity
glOrtho -883.9 883.9 -662.8 662.8 5000 -5000
```

which is the 800x600 row at zoom 1, against a drawable we sized 800x600. So the
guest is looking at exactly the world rectangle it was designed to, we hand it
the client size it expects, and it simply submits no tiles past the edge of its
map — the wedge is off-map, and its boundary moves across the client as the
demo's camera scrolls. It is not a value of ours.

## What the wedge investigation did find: we were erasing the game's own GDI

SimGolf's picture is **two renderers sharing one bitmap**. `Terrain.dll` imports
45 GL entry points and `glClear` is not among them — it never clears, because
with `PFD_DRAW_TO_BITMAP` the DIB it renders into already holds a picture.
`jgl.dll` is the other half: `CreateDIBSection`, `CreateCompatibleDC`, `BitBlt`,
`StretchBlt`, `TextOutA`, and it draws the trees, the golfers, their name plates
and the 2D layer straight onto that same bitmap.

Our WebGL drawable is a surface of our own, so `_publishToBitmap` wrote the
*whole* canvas into the DIB and everything jgl had put there went with it. The
proof is a one-line change to the publish — keep the DIB's pixel wherever GL
rasterized nothing — photographed at the same 60 s mark:

- before: bare terrain, no trees, no golfers, no labels
- after: a full course, ponds, tree lines, a golfer and a "Gary Golf" name plate

The fix in the tree is not that heuristic. `WebGLBackend.seedColorBuffer` paints
the DIB into the colour buffer as a full-screen textured quad (saving and
restoring every capability, `depthMask` and viewport it touches), and
`_seedFromBitmap` runs it on the first primitive after each present, so the
emulated drawable starts each frame holding what the bitmap holds — which is
what a driver rendering directly into that bitmap would find.

### What the seed/publish census measured

A temporary in-page counter (since removed) sampled every 16th pixel of the
800x600 drawable — 30000 samples — at each seed and each publish, and recorded
how many primitives had been drawn since the previous present. Two regimes:

| phase | seed non-black | publish non-black | draws |
|---|---|---|---|
| active render, ~58-64 s | 0, then N | N (peak 23484 = 78%) | 1455, 529, 464, 395 … |
| steady state, 98 s on | 11357 | 11357 | 1 |

Read it as a pair of frames per guest frame: the guest wipes the DIB, we seed
from the wiped bitmap, GL draws the course and publishes 78% coverage; the
immediately following batch seeds from *that* (`seed 8047` after
`publish 8047`) and publishes a touched-up frame. So the read-back round trip
is lossless — the bitmap keeps our frame — and the guest's own wipe at the top
of each frame is its business, not ours. In steady state one draw per frame
recycles the same 11357 samples indefinitely, which is the round trip proving
itself over hundreds of frames.

The other half of the fix is in `_publishContext`: when `needsSeed` is still
set nothing has rasterized since the last present, so our copy of the drawable
is older than the bitmap the application has been drawing on with GDI in the
meantime. Publishing it would undo that GDI and there is nothing new in it to
write, so the publish is skipped.

## Resolution

At 70 s the demo renders its attract-mode course in full: the isometric
terrain with fairways, bunkers and ponds, tree lines, the "Gary Golf" golfer
and his name plate, the "Click on the big Build Course button" prompt, the
money / mood / par readouts and the interface pod. The black area outside the
course diamond is the off-map region documented above — the guest submits no
geometry there.

### Driving the interface pod headlessly

```sh
node tools/web-input-probe.js --app=simgolf_demo --threads --gpu \
  --ready=180000 --query='?debug' \
  --steps="wait:75000;shot:/tmp/ui-0.png;click:42,475;wait:4000;shot:/tmp/ui-1.png;\
click:116,500;wait:4000;shot:/tmp/ui-2.png;click:175,538;wait:4000;shot:/tmp/ui-3.png"
```

Mouse coordinates are guest coordinates. `42,475` is the big **Build Course**
button at the top of the pod: it lights yellow, the demo switches to build mode
with "First we need to build a tee.", and the terrain palette unrolls along the
bottom of the client with all sixteen tiles drawn and labelled — Tees, Fairway,
Green, Firm fairway, Sand trap, Deep rough, Rough, Waste bunker, Pot bunker,
Brush, Stream, Rocks, Water, Pine tree, Tree, Palm tree. `175,538` opens the
**People** pod: its icon cluster expands and a scrollable roster panel with live
scroll arrows appears (empty, because the new course has no golfers yet). The
menu layer is jgl's GDI on the shared DIB, so this is also the end-to-end check
that the seeding round trip does not eat the interface.

## What is actually slow: jgl's per-pixel blitter, not Terrain's GL

The earlier section blamed the GL command volume ("15,312 `glArrayElement`
… thousands of tiny independent primitives"). A handler/hot-block histogram
taken *in the browser* says otherwise, and it is the first profile of this app
that measures where guest instructions go rather than what reaches the bridge.

`--handler-hist` only exists in `test/run.js`, and SimGolf cannot run there at
all: `lib/gl-compat.js` needs a `document`, so `wglCreateContext` returns 0
headless and the game exits during startup. The counters are plain wasm
exports, though, so the page can read them:

```sh
node tools/profile-web-frames.js --app=simgolf_demo --headful --warmup=240 \
  --seconds=20 --query='?debug&perf' \
  --after-launch="$(cat tools/page-probes/arm-handler-hist.js)" \
  --report-eval="$(cat tools/page-probes/read-handler-hist.js)"
# then paste the report-eval line into hist.json
node tools/browser-handler-hist.js hist.json --top=18 --blocks=20
```

`arm-handler-hist.js` is a `setTimeout` that calls `reset_handler_hist()` +
`set_handler_hist_enabled(1)` on `runningApps[0].wine.instance.exports`;
`read-handler-hist.js` walks `get_handler_hist_base/_slots` and
`get_hot_block_hist_base/_count` and ships the pairs plus `wine.moduleBases` out
as JSON. `tools/browser-handler-hist.js` names the handlers from
`src/02-thread-table.wat` and attributes each block to `module+0xVA`. Counts
are load-immune, which matters here: this box was at load average 200.

A 30-second gameplay window:

```
ops 141,509,825   block entries 36,518,090   3.88 ops/block   distinct blocks 1612

jgl.dll          26,756,290  (73.3% of all block entries)
golf.exe          7,708,705  (21.1%)
```

**3.88 ops per block** is the headline. Diablo's menu runs 282. Nearly all of
the interpreter's time here is block transfer and dispatch, not the ops
themselves — and the reason is visible in the top blocks, five of which are one
loop:

| block | hits | what it is |
|---|---|---|
| `jgl+0x100153a5` | 5,987,331 | `cmp byte [esi],0xff` / `jnb` — source colour-key test |
| `jgl+0x1001546b` | 5,987,331 | `inc esi` / `inc ebx` / `add edi,2` / `dec edx` / `jnz` — the advance |
| `jgl+0x100153ae` | 3,483,668 | `cmp byte [ebx],0xff` / `jnb` — alpha-map key test |
| `jgl+0x100153b7` | 3,282,372 | `mov al,[ebx]` / `cmp al,0` / `jz` — opaque shortcut |
| `jgl+0x10015462` | 3,097,620 | `mov ax,[ecx+eax*2]` / `mov [edi],ax` — palette copy |
| `jgl+0x100153c5` | 184,752 | the actual RGB555 blend |

That is one function — `jgl+0x10015361`, an 8bpp-indexed → RGB555 sprite blit
with a separate per-pixel alpha map. Per pixel it costs **five block entries and
~12 threaded ops**, and the blend arithmetic those blocks exist to guard runs on
**3% of pixels** (184,752 of 5,987,331): 2.5M pixels are transparent, 3.1M are
opaque palette copies. The second blitter, `jgl+0x10016ea8` (colour-key plus a
`0xf8` shadow-table case), adds another 13% of block entries with the same
shape. `golf.exe+0x42c2d0` — a 50x50 tile-grid accessor that bounds-checks both
coordinates before a word load — is third at ~505k calls.

So the profile is a software sprite engine executed one pixel at a time, and
the GL side is not in the top 40 blocks at all. `tools/match-loops.js` declines
both loops as **`multi-branch`** (151 of jgl.dll's 844 self-loops decline that
way), which is precisely the class Design A cannot lower: the two sentinel
tests split each pixel into four or five basic blocks. A fold that recognised
"load byte, test against one or two sentinels, LUT to a word, store, advance
two streams" — a colour-keyed `LUT_RUN` with an early-out — is the one change
this app's profile actually asks for.

## Threads vs cooperative

Both arms headful, 240s warmup, 20s sample, same build. The box was busy and
its load moved between arms (15-19 vs 44), so **the guest-side numbers below
are not a clean ratio**; the structural difference is what holds.

| | `--threads` (guest in a Worker) | cooperative (guest on the main thread) |
|---|---|---|
| page rAF | 60.0 fps, p99 18.5ms, 0 frames over 33ms | 14.7 fps, p99 300ms, 88 frames over 100ms |
| long tasks | none | 87, mean 199ms, 86% of the sample blocked |
| `throttledPct` | 0% | 91% |
| guest presents | 4.55/s | 3.14/s |
| blocks/s | 2.0M | 1.21M |
| phase split | `guest 0% / threads 99% / paint 0%` | `main 13.1s / workers 0.04s` |

Cooperative mode runs a 100,000-step slice on the main thread, so each slice
*is* a long task and the page cannot paint through it — that part is
architectural and load-independent. Worker mode does not make the emulator
faster in any deep sense (both arms are interpreter-bound in the same jgl
loops); it moves the work off the thread that has to composite.

## Why the sound stutters

`--trace-api=IDirectSoundBuffer_*` over one ~250-second cooperative run:

```
  96 IDirectSoundBuffer_Play      (dwFlags=1, DSBPLAY_LOOPING, one buffer 0x07f4e010)
  94 IDirectSoundBuffer_Stop
  12 IDirectSoundBuffer_Lock
  12 IDirectSoundBuffer_Unlock
```

Miles restarts the looping voice about **0.4 times a second** of real time but
refills its ring only **12 times in four minutes**. The ring is 65,536 bytes at
22 kHz/16-bit/stereo — 0.74 s of audio — so the device consumes the whole ring
roughly every second while new mixed content arrives every ~20 s. What a
listener hears is the same three quarters of a second repeating, with a
discontinuity at each `Stop`/`Play` restart (`playRing` builds a fresh
`AudioBufferSource` there).

This is not a bug in `lib/host-audio.js`'s ring handling — that path was fixed
earlier in this file and the cursor arithmetic is right. It is the same
throughput finding from the audio side: the Miles mixer runs in guest time at
roughly a twenty-fifth of the machine it was written for, and audio is the one
consumer that runs at real time no matter how slow the guest is. Nothing in
the host can paper over it; making the blitter loops cheaper is what would
also fix the sound.

## CORRECTION: the frame rate is 4.9 fps, and `guestFps` is a 2-second window

The table in the next section quotes `WinePerf.snapshot().guestFps`. **Do not
quote that field as an app's frame rate.** It is `_rate(this.guestFrames)` with
a default `windowMs` of 2000 (lib/perf-hud.js:364,418), so at a few presents a
second it is a five-sample estimate of an instant. Read across six snapshots of
this one app it returned 1.85, 2.05, 2.58, 2.69, 3.19 and **6.05** — a 3.3x
spread with nothing wrong in any of them.

Counted properly, from the raw present-timestamp ring over a **46.8-second
window: 230 presents = 4.91 present/s**. `tools/page-probes/read-handler-hist.js`
now hands that ring back and `tools/browser-handler-hist.js` prints the window,
so the number comes from 230 samples instead of 5. Everything below the
correction line stands as a *relative* comparison between the two backends —
both arms were measured the same wrong way — but the absolute figures there are
low by roughly 2x.

### And the blitter is ~60% of the interpreter, not 73%

Per present, measured in the same window: **356.0k block entries and 1.419M
threaded ops**, of which jgl.dll is 261.2k block entries — 73.4% of *blocks*.
But jgl's blitter blocks are smaller than the app's average (3.23 ops/block
against 3.99 overall), so its share of *ops* is only ~59%. Priced with
bench-loops' primitives (a dispatch ~8ns, a block transfer ~9ns on top):

| | ops/frame | block entries/frame | modelled ms/frame |
|---|---|---|---|
| jgl.dll | ~844k | 261.2k | 9.10 |
| whole guest | 1419k | 356.0k | 14.55 |

so jgl is **~62% of modelled interpreter time**, not 73%. Folding it perfectly
is `1/(0.375 + 0.625/10)` = **2.3x**, not the 2.8-3.4x §19.1 claimed off the
block-entry share. Applied to the corrected 4.91 fps baseline that is **~11
fps**, which is a better answer than the 6-8 the uncorrected numbers gave.

Also load-immune and useful: at 3.0-3.75 block entries per pixel (the range
`ck_lut16` and `ck_lut16_opaque` measure) jgl is blitting **~70-87k pixels per
frame** — well under the 940x736 canvas, so this is per-frame sprite work over
a retained terrain, not a full redraw.

### Confirmed on a second long window, and the throughput is NORMAL

| window | span | presents | present/s | ops/frame | **ops/s** | loadavg |
|---|---|---|---|---|---|---|
| A | 46.8s | 230 | 4.91 | 1.419M | **6.96M** | 43-113 |
| B | 67.0s | 278 | 4.15 | 1.688M | **7.00M** | 61-81 |

**SimGolf's real frame rate is 4-5 fps.** Two windows, 508 presents, agreeing.

And the last column kills the alarm in the next section. CLAUDE.md's Diablo
measurement is "ops per second is flat at **~7-9M**" — a different app, a
different day, the CLI harness rather than a browser. SimGolf comes back at
6.96 and 7.00M. **The interpreter is running at its normal documented speed
and this box is not costing it a factor of anything.** The two runs differ in
ops/frame (1.42M vs 1.69M — different amounts of sprite on screen) and their
frame rates differ in exact proportion, which is what a throughput-bound
renderer looks like.

So the arithmetic is simply: 7.0M ops/s ÷ 1.69M ops/frame = 4.15 fps. To reach
30 fps SimGolf needs its frame to cost 233k ops instead of 1.69M — a 7x cut.
A perfect jgl fold removes ~1.10M of those 1.69M ops, leaving 587k: **11.9
fps**, which is the same ~11 the ops-share estimate gave. It is not 30.

### RETRACTED: "the gap that matters more than the fold"

`356.0k blocks/frame x 4.91 fps` = **1.75M blocks/s** (the snapshot's own
`blocksPerSec` says 1.71M, so this is self-consistent). The same primitives
that price the table above predict `1e9 / 40.9ns` = **24.4M blocks/s**. The
emulator is running at **one fourteenth** of what its own dispatch cost
implies.

Explanation 2 is the answer, and no quiet box was needed to find it: at 7.0M
ops/s SimGolf is exactly on Diablo's documented ~7-9M, so there is no anomaly
to explain. The "gap" was me pricing a real app with bench-loops' primitives,
which is the error CLAUDE.md names in so many words — "**never quote a
microbench % as an app %**". A dispatch is ~8ns *in a three-op loop that is
perfectly BTB-predicted with everything in L1*; across a 2056-block working
set it is ~140ns, and that ~15x is the normal cost of being a real program,
not a defect. bench-loops says so itself: "it understates dispatch cost by
construction".

Two things I asserted while chasing this that are also wrong, recorded so they
are not repeated:

- **"The emulator only got 30-55% of wall clock."** That came from dividing
  `phaseMs.main` by `wallMs` in one snapshot. `phaseMs` is summed over the
  240-step ring; `wallMs` is cumulative since page load. Different windows,
  meaningless ratio. The profiler's own windowed figure is the right one and
  says the opposite: **69-81% of wall clock** is inside >50ms guest tasks, so
  the main thread is not being withheld at all.
- **"Every fps projection here is off a contaminated baseline."** The ops/s
  cross-check says the baseline is sound. Load affects wall-clock *latency*
  figures in this file — frame-interval tails, long-task counts, the threads
  page-fps comparison — but not the throughput the projections rest on.

## Measured browser frame rate: ~2-3 fps of gameplay, in BOTH backends (SUPERSEDED — see correction above)

Headful Chrome against `tools/dev-server.js --isolate --port=8123`, one
20-second sample after the loader, `?debug&perf` so `WinePerf.snapshot()`
carries phase attribution. `tools/profile-web-frames.js` grew a `--threads`
flag for this (it sets the page's `wine-assembly.threads` key between the
`localStorage.clear()` and the reload, serves COOP/COEP from its own static
server, and prints the backend that actually came up — worker startup can fail
and fall back, and a threads run that quietly measured the cooperative
scheduler is worse than no run).

| | cooperative | cooperative | worker threads | worker threads |
|---|---|---|---|---|
| loadavg during | 92 | 33 | 83 | 36 |
| **guest fps** (app's own presents) | **2.05** | **2.69** | **1.85** | **2.58** |
| page fps (compositor) | 24.7 | 16.8 | 60.0 | 59.4 |
| blocks/s | 2.73M | 1.32M | 1.89M | 1.12M |
| frame interval p50 / p90 (ms) | 17 / 149 | 17 / 251 | 17 / 18 | 17 / 17.5 |
| long tasks in 20s | 58 | 72 | 3 | 1 |
| main thread blocked | 66% | 81% | 0% | 0% |
| throttled | 99% | 98% | 0% | 0% |

**The game runs at two to three frames per second, and threads do not change
that.** What threads change is who waits: cooperatively the guest slice runs on
the main thread, so 66-81% of wall clock is inside a task the browser cannot
interrupt and the page composites at 17-25fps with a 250ms p90; on the Worker
backend the page is a clean 60fps with one long task in twenty seconds. The
emulated machine advances at the same speed either way — `guestFps` and
`blocks/s` are the same within the noise of this box, and `blocks/s` is
actually *lower* in the threads runs. A smooth 60fps page showing a 2fps game
is the outcome; `PRESENT/s`, application fps and page fps are three different
measurements and only the first two describe SimGolf.

Every one of these is flagged BUSY by the profiler (loadavg 33-104 across the
four runs), so read them as a floor. The ratio between backends is the robust
part; the absolute fps is not.

### Threads mode renders no terrain

The first threads run reported a flat 60fps and "the screen never changed",
which reads like a guest that never reached gameplay. It is not. Filming it
(`--film`) shows SimGolf **does** reach the interface — the title, the
`Christmas Pines MC / March 2001` course plaque, the control cluster — with the
entire course area **black**. The only pixels changing in that arm were the
perf HUD's own 300x152 box at (629,12), which is why the change probe read
idle. The cooperative film at the same point shows the course: water, shore,
trees and an animating swimmer.

So the worker backend is not slower on this app, it is **wrong** on it, and no
frame-rate comparison between the two is meaningful beyond the table above.
Untested hypothesis worth one session: SimGolf renders through the GL path,
`lib/gl-compat.js` needs a `document` and lives on the main thread, so a guest
main thread inside a Worker has to broker every GL call back — the terrain is
what would disappear first if that brokering drops commands.

### What the fold in docs/loop-idiom-superops-design.md §19.1 would mean here

2.0-2.7 fps now; the measured 2.8-3.4x puts it at **6-8 fps**. That is not
playable, but it is the difference between a slideshow and something that
animates, and it is the same factor that would let the Miles mixer keep its
0.74s ring fed. Nothing else measured on this app is worth more.

## jgl's blitter is a MATRIX of loops, not one loop

This section supersedes every "the hot loop is X" claim above it. Read it
before optimizing anything in `jgl.dll`.

### How this went wrong the first time

A single profiling window put `jgl+0x10017b6f` at **9.65% of block entries**,
top of the table. A superinstruction (H455 `CK_LUT16_RUN`, `a755708b`) was
built for exactly that loop, is correct, is tested against the interpreter as
oracle — and **moved the measured frame rate not at all**, because the next
window put the same loop at 1.6% and something else at 51%.

One window is not evidence about where an app spends its time.
`tools/hot-loop-census.js` exists because of this: it takes N of the page-probe
JSONs and prints each loop's share in *every* window with the spread between
them. A region at 51% in one window and 2% in another is a scene, not a fold
target.

### The matrix

`jgl.dll` does not have a blitter. It has a *generated family* of them: one of
a few pixel-body grammars crossed with one of a few advance tails. Counted in
the PE with `tools/find_bytes.js`:

| pixel body | sites | shape |
|---|---|---|
| `xor T,T / mov T8,[S] / mov T16,[L+T*2] / mov [D],T16` | **36** | bare keyed LUT16, no second arm |
| the same, plus a `cmp [S],0xF8 / jnb` shadow-blend arm | **8** | H455's grammar |
| alpha-guarded channel-wise RGB565 blend | **2** | second cursor `EBX` = an alpha plane |

and the 8 shadow-arm sites are themselves 2 tail families x a horizontal flip,
which is what a sprite blitter matrix looks like from the inside:

```
              unit step (1:1)                fixed-point scaler (stretched)
            ┌──────────────────────┐        ┌──────────────────────────────┐
  normal    │ 0x10017b6f  inc esi  │        │ 0x100180df  adc esi,[mem]    │
            │ 0x10017c58  inc esi  │        │ 0x10018267  adc esi,[mem]    │
  h-flipped │ 0x10017d49  dec esi  │        │ 0x100183f9  sbb esi,[mem]    │
            │ 0x10017e2c  dec esi  │        │ 0x10018592  sbb esi,[mem]    │
            └──────────────────────┘        └──────────────────────────────┘
   tail:  inc/dec esi / add edi,2      tail:  add dx,bx / adc|sbb esi,[mem]
          dec edx / jnz head                  add edi,2 / sub ebx,0x10000 / jns
```

All eight share a **byte-identical 24-byte head**, `80 3e ff 73 24 33 c0 80 3e
f8 73 0b 8a 06 66 8b 04 41 66 89 07 eb 12`. H455 matches the head and then
insists on the unit-step tail with `inc`, so it covers **1 of the 8** — and
declines the other seven correctly rather than silently. Accepting `0x48+S`
(`dec`) beside `0x40+S` (`inc`) and carrying a signed source step takes it to
2 of 8 for a few lines; the scaler tail is a separate tail matcher.

The lesson generalizes past this app: **match a head grammar and an advance
grammar separately.** A fold written as one rigid straight-line grammar covers
one cell of a matrix its author never sees.

### Measured: four independent browser windows

`tools/hot-loop-census.js` over four windows, armed 90s / 180s / 270s / 233s
into the run, ~76s of gameplay each, 1681 presents total. Shares are of *all*
block entries in that window:

| region | w1 | w2 | w3 | w4 | floor | spread |
|---|---|---|---|---|---|---|
| `jgl+0x100153a5` alpha-guarded blend | 51.6% | 49.5% | 28.0% | 53.8% | **28.0%** | 25.9pp |
| `jgl+0x1000e7f9` bare keyed LUT16 | 0.0% | 14.2% | 41.3% | 9.5% | 0.0% | 41.3pp |
| `jgl+0x10016eee` dest-indexed shadow | 11.2% | 14.0% | 9.1% | 13.6% | **9.1%** | 4.9pp |
| `golf.exe+0x42c2d0` grid lookup (a function) | 8.5% | 7.6% | 4.1% | 8.3% | 4.1% | 4.4pp |
| `jgl+0x100180df` scaled keyed LUT16 | 5.5% | 0.0% | 2.5% | 0.0% | 0.0% | 5.5pp |

Frame rate and cost per frame, same windows: 6.27 / 4.94 / 6.28 / 4.78
present/s at 1650k / 1913k / 2223k / 1762k ops per frame. Throughput is
10.4 / 9.5 / 14.0 / 8.4 M ops/s — in and above CLAUDE.md's documented 7-9M
house band, so the interpreter is not the anomaly; the app is doing a lot of
ops.

**The headline is the last column, and it is not any single row.** No one loop
is stable: the blend loop swings 28-54%, the bare LUT16 swings 0-41%. But they
are all the same family, and *together* they are

```
  w1 62.8%   w2 77.7%   w3 78.4%   w4 76.9%   of ALL block entries
```

So the thing to build is not a fold for the loop that led today's profile. It
is one keyed-LUT16 fold family general enough to cover all three grammars,
which is worth **63-78% of every frame** no matter what is on screen. Chasing
the top row of a single window is what produced H455.

### The three loops that actually cost frames

Disassembled, with their measured block-entry share across the four windows:

**1. `jgl+0x100153a5` — alpha-guarded blend, 28-54%, only 2 sites in the PE**

```
head:    cmp byte [esi],0xff / jnb advance      ; colour sentinel
         cmp byte [ebx],0xff / jnb advance      ; ALPHA sentinel, second cursor
         xor eax,eax / xor ebp,ebp
         mov al,[ebx] / cmp al,0 / jz opaque
blend:   ~45 ops, channel-wise RGB565: each of R/G/B is
         shr/and 0xf8 / mul cl / shr 8 / add / shr 3 / shl / or dx,ax
         mov [edi],dx / jmp advance
opaque:  mov al,[esi] / mov ax,[ecx+eax*2] / mov [edi],ax
advance: inc esi / inc ebx / add edi,2 / dec edx / jnz head
```

Per-pixel split, read straight off the block shares (head 14.52%, alpha cmp
8.43%, third block 8.18%, opaque 7.72%): **~42% transparent, ~53% a plain
LUT16 copy, ~3% the expensive blend.** So 97% of the pixels in the loop that
dominates the frame are doing work H455 already knows how to do — they are
just behind a guard it does not parse. This is the target.

**2. `jgl+0x10016eee` — dest-indexed shadow, 9.1-14.0%, the most STABLE of the three**

```
cmp byte [esi],0xff / jnb advance
cmp byte [esi],0xf8 / jnz normal
mov bx,[edi] / mov bx,[ebp+ebx*2] / mov [edi],bx / jmp advance   ; dst-indexed
normal:  mov al,[esi] / mov bx,[ecx+eax*2] / mov [edi],bx
advance: inc esi / add edi,2 / dec edx / jnz head
```

Two things stop H455 here and both matter. There is **no `xor T,T`**, so the
table index is `(EAX & 0xFFFFFF00) | b` and a fold must use the incoming high
bits rather than assume zero. And the index register (`EAX`) is **not** the
result register (`BX`), where H455 requires one register for both.

**3. `jgl+0x1000e7f9` — bare keyed LUT16, 0-41%, two blocks per pixel**

Nothing swings harder. It is absent from w1 and is the single biggest region
in w3 at 41.3%, bigger there than the blend loop. Its body is the one with 36
sites in the PE, so this is not one loop going hot — it is a whole family of
generated blitters that some scenes use and others do not.

```
80 3e fe    cmp byte [esi],0xfe     ; sentinel 0xFE, not 0xFF
73 0b       jnb advance
33 c0       xor eax,eax
8a 06       mov al,[esi]
66 8b 04 41 mov ax,[ecx+eax*2]
66 89 07    mov [edi],ax
46 83 c7 02 advance: inc esi / add edi,2
4a 75 e9             dec edx / jnz head
```

The simplest case in the whole family and the cheapest to fold: H455's grammar
minus the shadow arm, with a different sentinel constant. The sentinel must be
a *parameter*, not a literal — jgl uses both `0xFF` and `0xFE`.

### What a fold on the real loop is worth, measured

`tools/bench-loops.js --shapes=ck_blend16,...` prices `0x100153a5`
transcribed verbatim from the DLL, with the pixel mix taken off the block
shares rather than guessed (42% transparent, 55% plain LUT16, 3% blend):

| shape | ns/iter | ops/iter | blocks/iter |
|---|---|---|---|
| `ck_blend16` (the measured mix) | 324.0 | 15.37 | 3.74 |
| `ck_blend16_opaque` (every pixel cheap) | 368.1 | 18.00 | 4.00 |
| `ck_blend16_allblend` (every pixel blends) | 1190.4 | 66.00 | 5.00 |
| `ck_lut16` (loop 2's shape) | 217.7 | 12.12 | 3.75 |
| `lut16_h3` — **already folded by H418** | **5.5** | **0.01** | **0.01** |

The last row is the existence proof: a folded LUT16 row costs ~5.5ns a pixel
today, against 324ns for this loop interpreted.

**Project in ops, never in the ns column.** CLAUDE.md says why in so many
words — this harness understates dispatch by construction, a periodic loop
being perfectly BTB-predicted — and the ns figures here are 59x apart while
the app-level effect is nothing like 59x. Op counts are load-immune and do
carry over:

```
  per pixel today             15.37 ops
  fold the two cheap arms,    0.97 x ~0  +  0.03 x 66   =  ~2.1 ops
  bail on blend               ────────────────────────────────────
                              removes ~86% of the loop's ops
```

Applied to the four windows' ops/frame that is roughly **1.8x** — w1 6.27 to
~11 fps, w2 4.94 to ~8.8 fps.

**The benchmark also found the ceiling, which was not the guess.** After such
a fold the 3% of pixels that blend account for ~82% of everything left, at 66
ops each. So declining the expensive arm — the instinct H455 was built on — is
what caps the result here:

| design | removes | w1 fps |
|---|---|---|
| fold two arms, bail into the blend | ~44% of all ops | ~11 |
| fold the blend arm into the executor too | ~51% of all ops | ~12.8 |

The blend is fixed arithmetic: three channels of shift / mask 0xf8 / `mul cl` /
shift / add / shift, ~45 x86 operations that become perhaps 15 wasm ones with
no dispatch at all. Per line of WAT it is worth *more* than the easy arms.

Neither design reaches 30 fps, which needs a 233k-op frame against the ~930k
this gets to. 30 fps is not available from folding alone; it needs the blit
volume to come down (jgl moves 93-232k pixels a frame against a 940x736
canvas).

### Not a loop: `golf.exe+0x42c2d0`, 4.1-8.5%

A bounds-checked 50x50 grid lookup (`cmp eax,0x32 / jge fail` twice, then
`lea`-built index into a table at `0x537dc0`), entered ~38k times a frame. It
is a *function*, so no loop fold reaches it; it is worth knowing about only
because it is the largest non-jgl item and it says a measurable slice of the
frame is terrain queries rather than blitting.

### H455 is live, and the counters say so

`tools/page-probes/read-handler-hist.js` now reports the decode-time fold
counters (`722ebf77`), which is the difference between "the fold is broken" and
"this scene does not run that loop" — a hot-block table alone cannot tell those
apart, because in both cases the unfolded blocks are simply absent from the top
of it. One 76.5-second window:

```
ck_lut16_matches = 264          264 blocks matched the grammar
ck_lut16_runs    = 2,886,843    rows executed
ck_lut16_px      = 18,690,017   pixels blitted, ~39k/frame
```

with w3's window reaching `matches=495  runs=8,762,654  px=43,856,214` and
w2's only `8 / 73,550 / 287,220` — a 150x swing between scenes, which is the
same instability every row of the table above shows.

In w1, `0x10017b6f` shows up at 1.6% across 2 blocks —
*because* it is folded: the head block is now entered once a row instead of
four times a pixel, and the second block is the shadow arm's bail. The fold
works. It is aimed at 1 of 8 sites of 1 of 3 grammars, in a scene where that
grammar is not what is running.

## 2026-09-13: the cost was never the interpreter — it was our rasterizer's format gate

A CPU profile under real play (`--guest-key=0x27@2:16`, symbols verified in
sync with the shipped wasm) attributed the frame like this:

| share | function |
|---|---|
| 27.1% | `$gdi_raster_stretch_blt` |
| 17.3% | `$gdi_raster_read_blt_source` |
| 16.9% | `$gdi_raster_write` |
| 4.6% | **`$next` — the entire interpreter** |
| 3.7% | `$gdi_raster_channel_mask` |
| 2.1% | `_writePixelUnchecked` (JS) |

~71% in the WAT rasterizer against 4.6% for the emulator. **Every guest-loop
fold built for this app — H455, H456, H457 — could only ever touch a few
percent of its cost.** That is the reframe: the app is not interpreter-bound.

The reason is a format gate, not an algorithm. SimGolf's per-frame chain is
`StretchBlt(0x0031000a <- 0x0031000b)`, `StretchBlt(0x00310007 <- 0x0031000a)`,
`BitBlt(0x00310001 <- 0x00310007)` — every surface 800x600, so all three are
same-size copies. The bulk SRCCOPY path accepted only 32bpp on both sides or
palette-matched 8bpp; everything else fell to a loop that resolves each pixel
to a COLORREF and back through six non-inlined calls. `tools/bench-gdi-blit.js`
priced that: an 800x600 SRCCOPY with source and destination the same size cost
**1.68ms at 32bpp and 40.89ms at 24bpp — 24x for the format alone**.

Fixed in `2101a16f` (divisions per blit from O(area) to O(1)) and `183867b1`
(bulk path for every equal format, one `memory.copy` per scanline when the blit
is unscaled in x). Measured in the browser on two worktrees differing by exactly
that second commit, `--headful --warmup=240 --seconds=25`:

| | before | after |
|---|---|---|
| guest presents/s | 7.28 | **18.9** (two runs: 18.90, 18.94) |
| page fps | 13.2 | **60.0** (the compositor ceiling) |
| frames over 33ms | 37.0% | **0.0%** |
| long tasks >50ms | 123 (mean 186ms, max 262ms) | **none observed** |
| pixels through putImageData | 44.6M | 130.6M |

Two cautions for whoever measures next. `snapshot().guestFps` is a 2s/5-sample
estimate and recorded a 3.3x spread across six snapshots of one build — read
`window.WinePerf.guestFrames` (a ring of raw timestamps) and compute the rate
yourself. And the 240s warmup is load-bearing: without it the sample lands on
an idle menu and `profile-web-frames.js` says so ("the screen never changed").

The "before" arm also died three times out of four during that 4-minute warmup
("Attempted to use detached Frame"), leaving an orphaned Chrome each time,
while the "after" arm completed every attempt. Not investigated, so not
claimed as a finding — but if you are baselining the old behaviour, expect it.

## 2026-09-15: headless gameplay "stalls" after 26 frames — a game bug the clock seeds

`node test/run.js --app=simgolf_demo --headless-gl` reaches the textured course
and draws 26 GL frames, then goes silent: API calls stop at exactly 590,688 in
every run while T1 (sound.dll, `0xc1d01e`) keeps running, so the process looks
alive. The main thread has called through NULL
(`[eip-zero] ... dbg_prev_eip=0x00460d13`).

The chain, from `--watch=0x570294 --watch-log --stuck-after=100000000`:

| batch | `[0x570294]` | writer |
|---|---|---|
| 95762 | 0 -> `0x7e243e30` | jgl.dll `0xad2490` creates a sprite cell's sub-surface |
| 169045 | -> `0x03243e30` | golf.exe `0x45eb3e` `mov byte [0x56f860 + 51*esi + ebp], 3` with esi=51, ebp=14 |
| 169046 | -> `0x03030330` | the same store, next step (the reported `0x43fe50` is only the RNG called after it) |
| 187101 | — | `0x460d25 call [edi+0x54]` on `this=[0x570294]`, whose vtable word is 0 |

`0x570290` is element 0 of a static array of 36 sprite cells (0x2c bytes each,
ctor `0x4608f0`, filled by the 16x16-from-a-sheet loop at `0x43ac96`). It sits
directly after the 51x51 byte grid at `0x56f860`, so grid row 51 IS the cell's
pointer.

Row 51 comes from terrain generation at `0x45e97f..0x45ebb3`: 24 random walks,
each starting at `esi = rng(4) + (walk%4)*50/4 + 4` (at most 44), then stepping
`esi`/`ebp` by +-1 (`neg ax / sbb eax,eax / and 2 / dec`) five steps at a time
for as long as `rng(16) != 0`. **Nothing clamps the walk.** Its sibling grids
(`0x516620`, `0x549890`, `0x5156d8`) are 50 wide, so any walk that wanders off
the map scribbles on neighbouring data; only some seeds happen to land on the
sprite pointer.

The seed is `timeGetTime() * 37` (`0x4542a0` -> `[0x7ea4bc]`). The browser gets a
wall-clock seed; the CLI's `timeGetTime` is `batch * --tick-ms-per-batch`, so
every default headless run gets the identical seed and the identical crash.
Evidence it is the seed and not our flag emulation: the same command with
`--tick-ms-per-batch=37` keeps the pointer intact and is still making API
calls at 1.63M after 120s.

So for headless SimGolf gameplay, pass a non-default `--tick-ms-per-batch`
(37 is known good). Do not "fix" the emulator for this: real Win98 runs the
same unclamped walk, and a time-seeded crash is what it would do too.

Confirmed over a full 270s run:

```
node -r ./tools/gl-stats-preload.js test/run.js --app=simgolf_demo --headless-gl \
  --no-build --quiet-api --quiet-blocks --no-close --stuck-after=100000000 \
  --tick-ms-per-batch=37 --control=8177 --max-batches=100000000 --max-seconds=270
-> 3,228,280 API calls, 696,044 batches in 269.974s, no [eip-zero]
```

Two flags are needed for any long headless SimGolf run and are easy to lose:
`--stuck-after=100000000`, because the busy-wait at `exe+0x43fc60` trips the
stuck detector and ends the run at ~batch 728; and `--control=PORT`, because
the batch loop is synchronous and nothing on a timer (a stats interval, a
`ctl.js` step) fires without the periodic yield it turns on.

## 2026-09-15: what the OpenGL transport actually carries per frame

Same run, counters from `lib/gl-command-stream.js` / `lib/gl-compat.js`
(`stats` on both, added in 30779957; read them headlessly with
`-r ./tools/gl-stats-preload.js`, or in a page with
`tools/page-probes/{arm,read}-gl-stats.js`). "Frame" = one `glFlush` or
`SwapBuffers` reaching the executor — SimGolf ends frames with `glFlush` and
never swaps.

| per frame | gameplay (38 frames, tick=37) | earlier menu/course window (26 frames) |
|---|---|---|
| guest `gl*` calls crossing wasm->JS | 2569 | 3847 |
| `glBegin`/`glEnd` spans | 287 | 418 |
| spans enqueued | 287 | 418 |
| WebGL draws issued | 123 | 218 |
| vertices | 863 | — |
| spans per draw (merge rate) | 2.34 | 1.92 |

Top calls per frame: `glArrayElement` 859, `glTexCoord2fv` 859, `glBegin` 287,
`glEnd` 287, `glBindTexture` 171, `glTexParameteri` 50, `glTexImage2D` 13,
`glGenTextures` 13.

So the shape is ~2.5-3.8k boundary crossings per frame to produce ~120-220
draws: two calls per vertex on a quad-heavy immediate-mode path, and every one
of them is an individual wasm->JS import call today. `glTexImage2D` and
`glGenTextures` at 13/frame say textures are being re-created every frame, not
cached — worth its own look.

## 2026-09-22: the WAT software GL path (`--gl-renderer=software`)

SimGolf now draws its course on the WAT software rasterizer with no JS in the
draw path. Three things stood between it and a clean picture, and each looked
like a different one:

1. **sound.dll overflowed an mmio memory file into Terrain's textures**
   (fixed in `3c7b023e`). `mmioOpen` with `fccIOProc='MEM '` was treated as a
   disk file; the reads ran past the caller's buffer and corrupted the texture
   uploads and the GL command stream downstream of them.
2. **The span rasterizer always packed RGB565** (fixed in `9bebacdb`). The GL
   target is the app's own `CreateDIBSection` bitmap, `800x-600`, 16bpp BI_RGB —
   which is **X1R5G5B5**. Packing 565 into it moves green's top bit into red, so
   grass and trees read as red/magenta speckle that was worst at blended
   borders. The uploads were clean the whole time; checking them first is what
   ruled out the texture path.
3. **`glTexEnvi(GL_TEXTURE_2D, GL_TEXTURE_ENV_MODE, GL_REPLACE)` ×474** — the
   wrong target, which real GL rejects with GL_INVALID_ENUM. Honouring it drew
   the lit terrain unlit (same commit, both backends).

**"The course goes black after batch ~1850" is not a bug.** Every frame
afterwards does `StretchBlt(0x310009 @(64,40) ← cache 0x31000b)` — a scroll —
and GL fills the exposed strip. The headless cursor sits at (0,0), which is the
top-left scroll edge, so the view scrolls off the course into void. Park the
mouse mid-screen:

```
node test/run.js --app=simgolf_demo --no-build --gl-renderer=software --quiet-api \
  --quiet-blocks --batch-size=100000 --max-batches=2400 --max-seconds=280 --no-close \
  --input=100:mousemove:400:300,1500:mousemove:400:300,1900:mousemove:401:300,2350:png:out.png
```

At 2350 that shows the course, the clubhouse and the welcome dialog.
GL context: `CreateCompatibleDC` → `0x310009`, bitmap `0x410008`; the
`SelectObject(0x310009, 0x41000a/b/c)` pairs returning `0x3001d` are font
swaps for text drawn into the GL DC, not a change of render target.

## 2026-09-29: call forms by runtime weight, and the uop tier's one gap

Headless gameplay route, counts only (load-immune), taken on a bench box:

```
node test/run.js --app=simgolf_demo --no-build --quiet-api --quiet-blocks --no-close \
  --gl-renderer=software --batch-size=100000 --max-batches=4000 --tick-ms-per-batch=37 \
  --stuck-after=100000000 \
  --input=100:mousemove:400:300,1500:mousemove:400:300,1900:mousemove:401:300,2400:keydown:13,2405:keyup:13 \
  --handler-hist-thread=0,0,0 --handler-hist-start=2500 --handler-hist-stop=4000 \
  --edge-hist --hist-json=sg2.json --hist-json-blocks=0 --uop-census > sg2.log
node tools/call-form-weighted.js sg2.json.T0.2500 sg2.json.T0.3000 sg2.json.T0.3500 \
  --exe=$D/golf.exe --pe-dir=$D --log=sg2.log      # D = .../simgolf-demo-installer/installed
```

The Enter at 2400 dismisses the "Welcome to Dolphin Coast" box. From then on
golfers walk the course and the frame keeps changing. The route runs 4000
batches in about 26s. By batch 1800 the course is up.

**Where the block entries go.** The windows agree to within 0.2pp:

- 74% of all block entries run inside uop programs.
- Terminators of the rest:

  | terminator | share of all entries |
  |---|---|
  | jcc | 19.2% |
  | jmp rel | 2.6% |
  | fallthrough | 1.6% |
  | call rel32 | 0.9% |
  | ret | 0.9% |
  | guest-target indirect | **0.21%** (137-148 sites, all monomorphic) |

jgl.dll is 48% vtable calls statically (`tools/call-form-census.js`), but at
runtime a vtable call ends only 0.19% of block entries. The hot sprite loops
make no calls. A vtable inline cache has nothing to buy here; see
uop-tier-design.md §15.

**The one loop the tier cannot take.** One loop is 79.5% of the *threaded*
entries, which is about 20% of all of them: `jgl.dll+0x100180df..0x1001811a`.
It is a scaled blit with a colour key and a `0xf8+` shadow case, and a 16.16
source step:

```
100180df  cmp byte [esi],0xff / jnb 0x10018108      ; transparent
100180e4  cmp byte [esi],0xf8 / jnb 0x100180f6      ; shadow via [ebp+eax*2]
100180eb  mov al,[esi] / mov ax,[ecx+eax*2] / mov [edi],ax
10018108  add dx,bx / adc esi,[0x10062e58] / add edi,2 / sub ebx,0x10000 / jns 0x100180df
```

uop-census names the cause:

- `adc r32, r/m32` (opcode 0x13) is unsupported.
- The scan from `0x10018108` stops there and declines `no-backedge`, weight
  28.5M entries per 500 batches.
- The head `0x100180df` installs a program that exits at `0x10018108` every
  pixel (1.5 blocks per entry), which is then retired `poor`.

The other big blitters are live programs: `0x10017b69` (5324 blocks per
entry), `0x1001546b` and `0x10016e88`. That includes the colour-key LUT loop
the 2026-09 browser profile blamed.

## 2026-10-30: original browser putting-green construction

Run `scratch/runs/20261030T2236Z-simgolf-action/` advances the original demo
beyond its retained course using trusted browser keyboard/mouse input. I
inspected `course-before.png` (welcome dialog and empty grass),
`welcome-dismissed.png`, `tee-preview.png` (actually labelled **Putting Green**),
`putting-green-built.png`, and `final-built-course.png`. Enter dismisses the
welcome dialog; clicking the build button at browser (110,628), the putting
green thumbnail at (335,653), then grass at (235,460) constructs a visible green
with flags and a small attendant structure. The balance changes from 120,000
to 110,000. Moving the pointer away leaves the construction visible; golfers
continue moving. Escape opens the game's retirement dialog; Enter selects
“Wait, I don't want to quit yet!”, and clicking the build button closes its
palette. This is successful construction, not evidence of a completed golf
hole, player swing, scoring, audio, or long-term stability.

The local loopback browser route was `simgolf_demo` via `index.html?debug&no-log&gl-renderer=webgl`,
Chrome 151.0.7922.108, main guest thread on the page (`WINE_THREADS=false`),
1024x768 browser viewport and 800x600 guest drawable. Read-only replay
instrumentation observed the executing context's `WebGLBackend`, WebGL 1,
`software=false`; the WAT `gl_sw_enabled()` export returned 0. Its reported
renderer was WebKit WebGL, with unmasked string
`ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6 (Core Profile) Mesa 23.2.1)`.
Launch arguments requested SwiftShader; that request is not the backend
measurement and this run makes no physical-GPU claim. All 24 observed input
events were trusted, with paired key and button releases.

The retained module copied from `build/wine-assembly.wasm` at launch and the
actual HTTP response both hash to
`7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`
(1,892,586 bytes). Its compiled source commit is **unknown**; checkout HEAD at
launch was `b2745ff6f370a7a7d2a8c89ce76a150209240094`, which is not a claim
about module provenance. `retained.wasm`, `loaded.wasm`, `loaded-module.json`,
`registration.json`, `served.jsonl`, and `provenance.json` preserve exact tested
identities. The original installed fixture remains 1,763 files / 65,166,518
bytes; all before/after SHA-256 values match. The lazy runtime actually served
1,103 distinct installed files, including golf.exe and all five DLL seeds;
every served file matches its original hash. The package source/hash and
extraction recipe remain those above; the installer was not recovered or
reverified in this run. No asset edits or guest-state writes were used.

`python3 scratch/runs/20261030T2236Z-simgolf-action/verify.py` passes module,
served/original asset, backend, trusted input, screenshot existence, and cleanup
checks (`verification.json`). The global evidence checker still reports the
pre-existing unrelated Zuma reference outside its run; this run's metadata
references only its own artifacts. No emulator defect was encountered, so
there is no source repair or build claim. Browser PID 1051807 exited, loopback
ports 18700/18701 and CDP 37375 closed, and the private profile was removed;
/home retained more than 9 GB free. No Boat or assigned box was used (ID,
state, expiry: N/A). Next gap: construct a full tee-to-green hole and attempt
native player play/scoring on the original course.

## 2026-10-30: tee-to-green hole opened; null virtual call blocks further play

Run `scratch/runs/20261030T2245Z-simgolf-hole/` uses fresh original-demo
frames and trusted browser input. The **Build Course** button is the large
golfer button at browser (47,610); its palette contains separate Tee and Green
tools at (268,654) and (321,654). This differs from the **Add Buildings**
palette used for the earlier practice putting green. On the first generated
Christmas Pines course, placing a tee at (310,465) and green at (475,350)
produced the visible label **Hole 1 / 150 yards / Par 3** and the native prompt
**Press 'h' to open hole** (`hole-created.png`); money changed from 120,000 to
119,500 to 118,500. Pressing H ended that guest session, without retained
diagnostics identifying its cause.

A second launch in the same browser generated a different terrain layout.
The old green coordinates were now outside the course; placing the green on
land at (400,500) and pressing H kept the guest running. I inspected the
flagged green, tee markers and arriving/moving golfers in
`attempt2-opened.png` and `attempt2-palette-closed.png`. Selecting Boris opens
his native panel (`gary-selected-later.png`): **Boris (Professor)**, Normal,
age 37, Nice and Nice, with a hole-1/par-3 score grid containing 0. That is an
initial score panel, **not a completed stroke score**. Gary's tutorial advances
to “We've built one hole, let's build more!” (`gary-native-panel.png`). No
controlled practice round, confirmed swing/ball flight or completed score was
verified.

The concrete continuation blocker is retained in `terminal-lifecycle.json`:
the second guest reached EIP zero during continued simulation, with last block
`golf.exe+0x4fce1` (VA `0x0044fce1`), previous block `0x0044fcd7`,
ECX `0x01617064` and EDX zero. Original-binary disassembly shows that block
loads the object's vtable into EDX and executes `call [edx+0x10]` at
`0x0044fcec`. The host stopped at its EIP-zero check, not its exception handler.
The browser resize marking this stop is timestamped 22:45:46.829Z, before the
22:45:52.106Z right-click probe; that later probe did not cause this exit.
The origin of the invalid object/vtable remains undiagnosed. No guest writes,
asset edits or speculative emulator repair were made.

The loaded and retained module both have SHA-256
`7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`
(1,892,586 bytes); its compiled source commit remains unknown. Checkout HEAD
at launch was `3a228c05b`. The local route, Chrome version and thread mode
match the preceding run. Replay inspection measured the first launch's actual
`WebGLBackend`, WebGL 1, `software=false`, 800x600 drawable, with the same
ANGLE/Mesa renderer string. The observer deduplicates context handle 1, so
it does not independently measure the second launch's backend; the WAT
software-enabled export was not successfully sampled. All 117 recorded input
events were trusted with paired releases. All 1,763 original installed file
hashes remained unchanged, and all 1,105 distinct installed files actually
served matched their originals. `verify.py` checks these identities, native
input, retained failure, captures and cleanup. Browser PID 1059035 is absent,
ports 18710/18711/CDP 34571 are closed and its private profile is removed;
the controller acknowledged quit but ended before writing its final cleanup
record, so `cleanup.json` records direct process/port verification. No Boat or
assigned box was used (ID/state/expiry N/A); /home retained over 9 GB free.
Next: trace the null vtable's allocation/lifetime and repeat native player
practice play through a completed score. No code/build correctness claim is
made by this documentation-only run.

## 2026-10-30: null-call interface identified; original failure not reproduced

Run `scratch/runs/20261030T2252Z-simgolf-null/` narrows the earlier
`0044fcec` failure to a **JGL palette**, rather than an unidentified golfer
object. Original-binary disassembly and a fresh live object agree:

- Startup `004380d8` passes wrapper `007e5dd8` and the string at `004ac2e8`,
  `Bodies\MaleSwap01`, to loader `00469070`. The preceding resource uses the
  same name and wrapper `007e5d80`; wrappers are spaced by `0x58` bytes.
- Wrapper vtable `0049e854` has initializer `0046fab0`: it first releases old
  resources through `0046faf0`, requests a palette from manager
  `[00802460]` slot `+0x6c`, and stores the result at wrapper `+4`.
- JGL factory original VA `10040820` allocates `0x820` bytes and calls
  constructor `100417e0`. That installs vtable `1005c938` and records the
  wrapper backlink at object `+0x808`. The live object was `01617064`, the
  **same address** as the earlier failing ECX. Its backlink was `007e5dd8`;
  vtable `00adf938` resolves to `1005c938` using JGL runtime base `00a83000`.
- Vtable slot `+0x10` is original VA `10041aa0`, runtime `00ac4aa0`. Its
  thiscall contract is `(outputRgb, firstIndex, count)`, ending in `ret 0x0c`.
  It reads three bytes from each four-byte palette entry at object `+8` and
  writes packed RGB triples. The failing caller requests entries 0..119 into
  its local buffer. Its `0x31c`-byte stack frame accommodates those 360 bytes.
- Normal JGL destruction `10041830` clears `[owner+4]` when the backlink is
  nonzero, installs base vtable `1005c95c`, and runs the base destructor.
  The deleting destructor `10041810` subsequently frees the object when its
  flag requests deletion. The caller's wrapper-pointer null check would
  therefore skip an ordinarily destroyed palette with an intact backlink.

These are disassembly-derived interface names, not recovered C++ symbols.
`palette-lifecycle-disassembly.txt`, full EXE/DLL disassemblies,
`object-initial.json`, and `final-palette-lifetime.json` retain the details.
The initial live vtable was already valid before gameplay; its exact
constructor execution was not breakpoint-captured.

A watchpoint on the palette's first word recorded **no change** through
native construction/opening of a 125-yard par-3 hole on Ocean's Edge
(`opened.png`, inspected). Watchpoints disable the uop tier, so the run then
removed the watchpoint and checked the first word after each execution
quantum with the tier guard confirmed zero (`passive-installed.json`). That
also recorded no change through arriving golfers, the first-green-fee
tutorial and continued simulation into June. The final retained palette had
the same pointer/vtable/backlink, with matching live/compiled palette serial
46226. This is not an original-failure reproduction or a fix.

**Unresolved causal distinction:** the previous failure retains EDX=0 after
`mov edx,[ecx]`, but does not retain memory at `01617064` at that moment.
Consequently, a cleared vtable word and an interpreter load/register error
remain distinguishable hypotheses. No allocation overlap, stale-pointer
release, offending write or faulty opcode has been proven. Capture both the
object word and EDX at `0044fce1`/`0044fcec` on the next reproduction before
changing code. Neither the call nor guest bytes were patched or skipped.

Native people/player selection attempts did not establish a practice round,
swing or completed score. Escape eventually opened Gary's retirement-choice
dialog (`final-course.png`, inspected); that is not scoring. Some exploratory
CDP connections used Puppeteer's default viewport and temporarily changed
input geometry. `geometry*.json`, `input-mapping.json`, and
`proper-mapping.json` preserve this limitation; later connections explicitly
used `defaultViewport:null`, restoring 1024x768. Do not treat missed selection
clicks as an emulator defect or compare terrain coordinates across layouts.

The loaded/retained module remains SHA-256
`7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`,
compiled source commit unknown. `provenance.json` records checkout HEAD when
sampled, not proof of compilation provenance. Route: local loopback Chrome
151, main guest on page (`WINE_THREADS=false`), WebGL requested; no actual
WebGL backend observer was installed in this run, while the final WAT
`gl_sw_enabled()` sample was 0. All 1,763 original assets / 65,166,518 bytes
remain unchanged; all 1,110 distinct served fixture files match their hashes.
`verify.py` passes those checks, retained/loaded module identity, 159 trusted
input events with paired releases, stable final palette, and cleanup.
Browser PID 1073634 exited; dynamic loopback ports 44163/34411 and CDP 41101
closed; private profile and own watcher were removed/stopped. No Boat or
assigned box was used (ID/state/expiry N/A); /home retained over 9 GB free.
No source edit, focused code regression, or full-build correctness claim is
made. The next task is still the original failure reproduction with object
memory retained, followed by native practice/player scoring.

## 2026-10-30: practice attempt stops at a different JGL virtual call

Run `scratch/runs/20261030T2303Z-simgolf-practice/` prioritizes native gameplay
without a watchpoint or guest patch. I inspected `green-built.png` (Hole 1,
100 yards, Par 3), `opened-closed.png` (flagged green and tee), `players.png`
(moving people and Gary's employee tutorial), and `person-selected.png`
(guest window gone). Christmas Pines initially appeared black because the
view was outside the course; zooming out and scrolling brought the original
terrain into view. Construction required held mouse input; quick placement
clicks sometimes left only a preview. H opened the hole and people arrived,
but no player practice, swing, ball flight or completed score was verified.
The people tabs and moving-person selection attempts did not establish a
Gary player panel. Do not use those missed selections as proof of a defect.

The concrete execution blocker is a **different** virtual call. At
`2026-10-30T23:06:57.011Z`, the release-time diagnostic captured EIP 0,
last block `00a9aa35`, preceding block `00a9aa13`, EBX=ECX=`0156299c`,
and EDX=`80008000`. The word read at ECX in that same snapshot was also
`80008000`. JGL loaded at `00a83000` from original base `10000000`, so the
last block is original `10017a35`:

```asm
10017a35: mov edx,[ebx]
10017a37: mov ecx,ebx
10017a39: call [edx+0x18]
```

`terminal-lifecycle.json`, `terminal-runtime.json`,
`jgl-terminal-disassembly.txt`, and `failure-analysis.json` retain the
observations and address conversion. The observed object word agrees with
EDX; this occurrence supplies no evidence of a mismatched load result.
Its allocation history and the source of that word remain unknown. The
snapshot was taken at guest-memory release, not at an instruction breakpoint;
the full failing object, stack and target slot were not retained before
release. The later query for those fields failed after `wine.instance` was
cleared. No speculative repair was made.

The earlier `0044fce1`/`0044fcec` palette failure was not reproduced. At this
new stop the original palette remained at `01617064`, with valid first word
`00adf938`. The stop precedes the later `paused2` and `person-selected`
input attempts; those screenshots show an already-ended guest, not a pause
or successful selection. Next: reproduce JGL `10017a35`/`10017a39` with the
failing object's allocation/write history and target slot retained, prove the
cause, then return to native practice/scoring.

This run served a retained copy of the provenance-verified module from
`scratch/runs/20261030T2315Z-dx-current-build/`: SHA-256
`7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`,
1,892,586 bytes. The actual HTTP response matches it. That build records
source commit `8cfa97b0dfbfc8d5e84e8430ed317fa860d9eb3e`, an empty tracked
source patch, a passing locked canonical build and 1,148 unchanged source
hashes across compilation; copies of that evidence are retained here.
No source changes or new code-build claim accompany this documentation update.
The local Chrome 151 route used `WINE_THREADS=false`, fixed 1024x768 viewport,
800x600 guest drawable and requested WebGL. The sampled `gl_sw_enabled()` was
0; the actual browser backend was not independently observed in this run.
`verify.py` checks original/served asset hashes, module identity, trusted
paired input, the terminal signature and cleanup; `verification.json`
contains counts. The asset baseline is copied from the preceding original
fixture audit, with a fresh post-run hash census. Browser PID 1091572 exited,
dynamic static/control/CDP ports 43691/34525/44343 closed, and the private
profile was removed. No Boat or assigned box was used (ID/state/expiry N/A);
/home retained over 1.5 GB free. Evidence remains local and gitignored.

So the next SimGolf lever is `adc r32,m32` taking the carry from a 16-bit
`add` in the uop compiler. In this window it is the only `adc` in any
declined scan (4 heads).

## 2026-09-29: the blitter is a live uop program (adc lowered)

The uop compiler now lowers 32-bit adc/sbb in every form, memory operands
included (commits aeb999d8 and 856774d5; see uop-tier-design.md §15.1).
Here is the same census command as above, on box 3, base e4dddd7d against
the adc build:

| | base | adc |
|---|---|---|
| block entries inside uop programs | 77.05 / 74.23 / 74.32% | **94.30 / 94.60 / 94.65%** |
| threaded entries per 500 batches | 46.7M / 52.5M / 52.4M | 11.6M / 11.0M / 10.9M |
| `jgl+0x100180df` (blitter head) | retired poor (exit at `0x10018108` every pixel) | live, 31 insns, 4710 blocks/entry |
| `jgl+0x10018108` (`add dx,bx` step) | declined no-backedge | live, 3117 blocks/entry |

What stays threaded (about 5.5% of all entries):

- exe call/ret chains, with no verdict or declined `no-backedge`, about 1.6%
  each;
- live-program exits, 1.8%;
- `mul8` at `jgl+0x100153ed` (0.3M entries), the largest single decline left.

A/B timing (box 3, `tools/uop-game-ab.js --games=sg --branch-clock`):
- Frames are identical on all four arms.
- Whole-run user CPU: 20.85/21.53s against the pre-change reference's
  23.10/23.56s. That is **−10.8%**, with a null band of about 2–3%.
- Gameplay phase 2500..4000: 1.3/1.4s against 1.9/2.0s.

The full table, with H3 and WC3g (both neutral), is in uop-tier-design.md §15.1.

## 2026-10-30: JGL write history and a proven PCM cursor defect

Run `scratch/runs/20261030T2312Z-simgolf-jgl/` retains the original working
driver/module and adds allocation, write, and call-slot observations. No guest
memory or installed asset was patched. The original 1,763-file asset census
is unchanged. `causal-history.json` and `served-verification.json` contain the
machine-readable evidence; diagnostic compiler changes remain in the run directory.

The exact original call is `10017a39: call [edx+18]`, following the object-word
load at `10017a35`. Twenty valid native call snapshots establish vtable
`00adf938`, slot `00adf950`, method `00ac4d30` (original `10041d30`), which
returns `this+408`. This is the palette-buffer accessor, not the earlier
independent faulting palette pointer. Objects `0156299c` and `012a37ac` each
have a captured 2,080-byte allocation and constructor transition to this vtable;
no captured free or replacement allocation spans either object before overwrite.

Two diagnostic runs catch the actual writer. The loaded second copy of
`sound.dll` has base `0115d000`; block `011628b8` maps to original `100058b8`.
Its `100058c4: mov WORD PTR [edi],ax` converter advances ESI by eight and EDI
by two. In `probe3`, writes at object-minus-one and object-plus-one change
`00adf938 -> 00adf980 -> 00800080`. ECX is already negative, and the loop
continues across both live objects. The independent `lean` run captures the
same writer storing zeros. This establishes the overwriting loop, but not the
origin of its bad count. These runs terminate differently from the prior
`10017a39`/`80008000` snapshot; they are not an exact replay of that terminal
call. Probe3's intermediate UI inputs also include a corrected viewport error;
the lean overwrite does not require those viewport changes.

A separate proven emulator defect is the snapshot audio clock reporting
partial PCM frames. The retained original-module retest reports a stereo
16-bit cursor of 25,142 bytes (frame size four), and converter-entry snapshots
show odd destination addresses. The original caller divides lock lengths by
four, then doubles the frame count before entering its unguarded converter.
A zero-count entry would therefore explain the underflow, but was not captured:
the bounded breakpoint run's full entry history is retained in
`original2/audio-history.json`. Do not claim that missing causal step as proved.

`lib/host-audio.js` now rounds elapsed snapshot playback to complete PCM frames
before converting to bytes. The focused regression fails against the old
calculation (`actual 3`, `expected 0`) and passes with the fix, covering browser
and guest clocks, stereo/mono, 8/16-bit, and ring wrap. Existing cursor, ring-wrap,
frequency, and refresh tests pass. The callback census changes only the reviewed
host-audio hash/reason; invocation ownership remains pending. The required locked
build passes with explicit exit status zero in `build-final.exit`; its module
is `d83e413fbc38ca5aa5447a7be62d10010783fd5490c98ec07c076553897950e5`.

The fresh `fixed` native retest deliberately retains the supplied original
`7e8d3194…` module with the repaired host JavaScript, WebGL selected, SwiftShader,
and cooperative guest threads. Inspected screenshots establish a 75-yard par-3
open for play, Gary's practice setup, the practice scorecard, and tee shot controls.
Initial zeroes on that scorecard are not completed strokes. Native construction
inputs accidentally removed the green once; it was rebuilt through the original
UI. Subsequent intended shot clicks again applied the construction tool; none
establish a scored stroke or an input-emulation defect. At closeout the guest
is still running with both tracked object words valid. The exact invalid-call
regression and completed scored shot remain unproven. Next capture converter
entry arguments and the preceding DirectSound lock outputs without a timing-heavy
breakpoint, then verify native play-tool selection before repeating the stroke.
All local test browsers, ports, and private profiles are cleaned up; no Boat box
was used or shut down. See `result.json` for final module/backend/cleanup evidence.

### 2026-10-31: Lock-to-converter cause captured; original practice scored

Run `scratch/runs/20261030T2358Z-simgolf-lock/result.json` closes the missing
entry-argument trace and reaches native scored practice. No additional production
change is justified: the existing complete-PCM-frame cursor repair `6a28a08e3`
already addresses the demonstrated cause.

A diagnostic module adds observation-only host callbacks at converter entry and
after DirectSound Lock has written its outputs. The converter callback is guarded
by the exact entry address; observations use bounded counters and a 300-event ring,
without breakpoints or guest memory writes. The reconstructed source closure,
three VFS overrides, compiler script, and module hashes are retained. Identical
module `9d183ea4…` was compared with current repaired host audio and the exact host
audio from the parent of `6a28a08e3`; original game assets were unchanged.

At `2026-10-31T00:00:58.052Z`, the old clock's Lock on the 65,536-byte ring had
`offset=62891`, `bytes=2646`, `flags=0`. It returned spans `(19228599,2645)` and
`(19165708,1)`. The original caller converts each span using
`2 * floor(spanBytes / 4)`, producing converter counts **1322 and 0**. The second
entry's stack explicitly contains destination `19165708`, source `18679608`,
count zero, and return address `0x01162a12`. Original `sound.dll:10005890` executes
its conversion body before decrementing ECX; zero therefore underflows and runs
past the output buffer. This connects the prior captured negative-ECX writer at
`100058c4` to a concrete fractional-frame DirectSound boundary. The guest then
stopped with tracked object words `[0x00adf938,0]`. This comparison did not replay
the exact prior `10017a39` terminal, so that particular terminal is not claimed.
See `old-clock/causal-zero-count.json` and the surrounding retained samples.

The repaired comparison observed 3,357 converter entries and 5,134 Locks with no
recorded anomaly; both tracked JGL words remained `0x00adf938`. Aggregate statistics
were enabled midway: those later 1,333 converter entries had minimum count two,
and 1,277 Locks included 56 wraps with no unaligned spans. These bounded
observations support the existing repair, rather than a new converter workaround.
Focused cursor, ring-wrap, and frequency regressions all pass. This task changes
only this note, so it does not claim a new locked production build; the repair's
locked build remains documented above.

A separate original-game play run used the supplied retained `7e8d3194…` module
with repaired host audio `f8770324…`, cooperative threads, WebGL selected and
SwiftShader, with the game drawing through GDI. That retained module's source
provenance remains unknown; it is not represented as the freshly traced build.
Native construction opened a 55-yard par-3 at Ravenwood Farms. Gary's People menu
started practice; selecting the native **Straight Shot** tool and aiming at the
green displayed the actual shot line and Lob Wedge controls. The inspected
`play/shot-button-after-aim.png` shows Gary's first-hole score **2**, with Jimmy
still at zero; `play/scored-practice.png` subsequently shows both at **2** and the
hole's stroke average **2.00**. `play/aim-green.png` preserves tool selection.
These are original UI inputs and original scoring, not synthesized gameplay.
The Information button tried earlier opens Reports and was not the needed play
tool. The initial black field was an off-course camera position; native panning
revealed the course. Neither observation establishes an input or renderer defect.

At closeout the game was running and both tracked object words were valid. All
111 captured browser input events were trusted, with keys and buttons released.
All 1,763 native asset files (65,166,518 bytes) remain identical, and served original
asset hashes were checked against that census. All four owned browsers (including
an excluded early 404 launch), ports, and private profiles were closed or removed.
No Boat box was used; box ID/state/expiry are not applicable. Full traces, module
identities, original screenshots, and cleanup checks remain in the run directory.

### 2026-10-31: native visitor hole completion; Gary finish unverified

Run `scratch/runs/20261031T0013Z-simgolf-hole/` is one original-game browser
attempt, 00:12:24–00:22:00 UTC, within 20 minutes. This launch generated
**Dolphin Coast**. Native construction opened hole 1 at **79 yards, par 3**
(`people.png`). Gary's People/pro control started a **Practice Round** against
Bing. Straight Shot aiming is inspected in `aim-course-hole.png`; the first
shot hit a tree (`first-shot.png`). `photo-current.png` preserves native shot
history. `recovery-current.png` explicitly reports Gary's second shot, a 16-yard
Lob Wedge recovery to within two feet of the pin, and a Recovery Skills award.

The new completed hole result is **Bing's five-stroke double bogey**.
`skills-assigned.png` shows Double Bogey and his first greens fee;
`photo-current.png` preserves the fee notification. Most decisively, inspected
`final-hole-result.png` shows hole 1, par 3, stroke average **5.00**, and **one
recorded score in the five-stroke column**. Bing then left the green. This
establishes a native visitor course-hole completion, not Gary's completed hole
or a player-controlled tournament finish. Gary's last inspected practice score
is two (`after-recovery.png`), which alone must not be interpreted as completion.
A skill-award screen (`pause-tooltip.png`) required assigning three points;
after that dialog, practice controls disappeared and Gary walked away. His
final putt/result was not captured. Next: preserve Gary's explicit completion
message/history through that intervening skill dialog. The Begin Tournament
tooltip was inspected, but the grey control did not establish a tournament or
its eligibility requirements. No causal emulator fault was demonstrated.

The executing retained module is `7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`
(1,892,586 bytes), with **unknown compiled source provenance**. Launch checkout
HEAD was `03e361f0d`, not an asserted module source. Served repaired host audio
is `f8770324…`, host.js `3f6b8405…`; full hashes/times are in `verification.json`
and `served.jsonl`. Route: `index.html?debug&no-log&gl-renderer=webgl`, Chrome
151.0.7922.108, 1024×768 viewport, 800×600 native drawable, cooperative threads.
Actual presentation is CanvasRenderingContext2D/GDI, no window GPU layer, no
D3DIM draws/targets; selected WebGL is not evidence of GPU scene rendering.
AudioContext was running; audible quality was not independently reviewed.
The guest remained running with both tracked JGL words `0x00adf938`.

Startup full-page screenshots briefly stalled; subsequent evidence uses direct,
unmodified native canvas PNGs. `verify.py` passes module identity, unchanged
1,763-file/65,166,518-byte asset census, and all 1,120 served original-response
hash checks. The retained input snapshot contains 139 trusted events, with all
keys/buttons released. The final visitor lookup click after that snapshot used
the same CDP input/finally-released mouse route but was not separately captured
in the event snapshot. No guest-state writes or asset edits were used. No code
changed, so no new runtime tests or locked build are claimed. Browser PID and
three ports are verified absent/closed, profile removed, board watcher stopped.
No Boat or assigned box was used (ID/state/expiry N/A). Exact identities,
inspection evidence and cleanup are retained in the run directory.

### 2026-10-31: Gary's native practice hole completed

Run `scratch/runs/20261031T0026Z-simgolf-gary/` preserves the interrupted
worker's original browser, continued without relaunch at 00:39 UTC and closed
at 00:42:09 UTC. The entire browser attempt remained below 20 minutes.
This is **Ocean's Edge MC, hole 1, 75 yards, par 3**, against Twyla.
Native Straight Shot/Lob Wedge controls and an aimed first shot are retained
in `target-hover.png` and `lob-result.png`. `frames/0110.png` shows Gary's
first stroke; inspected `gary-history-now.png` shows **two strokes** on both
his Golf Pro card and the practice scorecard. That card's history still shows
only the first-shot commentary, so it alone did not establish completion.

Inspected `frames/0239.png` and the continuation's first capture,
`cont-initial.png`, supply the missing completion: **Gary Golf snakes a putt
five yards into hole 1**, with Twyla witnessing it and Gary acquiring Luck.
Together with the two-stroke native card, this establishes Gary's completed
two-stroke practice hole. The original game resolves the putt; no separate
manual putting input or tournament finish is claimed. The native skill dialog
then appeared; three points were assigned to Power Hitter, with Accurate
Putter +100% and Luck +30% visible (`cont-skills-assigned.png`).

During subsequent inspection, clicking the practice control started another
round against Trudy and reset the displayed card to zero (`cont-gary-history.png`).
That is a new round, not a revised score for the completed Twyla round. No
second-round completion is claimed. The native Save Course control reported
"Ocean's Edge Municipal saved for championship play" (`cont-options-held.png`).
`final-save-manifest.json` preserves its unmodified 86,831-byte CSE file as
`final-course-0.cse`, SHA-256
`facfa36306f4194d7249576ee484254ea4a51741cac903b351ba939caf295821`.
Keep the earlier export too. This is a championship course export, not a
verified resumable career checkpoint; no `.sve` was present. To recover the
course, mount those bytes at the manifest's native path through the ordinary
launcher VFS and use the game's course loader. Reload was not tested here.

`verify.py` passes the retained module identity `7e8d3194…` (source provenance
unknown), all 1,763 unchanged original assets, 1,124 served-original response
hashes, and all 200 trusted input events with keys/buttons released. The guest
was running with both tracked JGL words `0x00adf938` at close. Chrome
151.0.7922.108 used cooperative threads, 1024×768 viewport, 800×600 native
canvas and GDI presentation without a window GPU layer; the WebGL URL selection
does not establish GPU rendering. AudioContext was running; listening was not
tested. No guest patches, asset edits, production faults or code changes were
introduced, so no new runtime build is claimed. `result.json` links the inspected
captures, exact inputs, verification and save manifest. Browser/controller are
absent, all three ports closed, private profile removed and inherited board
watcher stopped. No Boat or assigned box was used (ID/state/expiry N/A).

### 2026-10-31: exported Ocean's Edge reloaded; native championship won

Run `scratch/runs/20261031T0155Z-simgolf-reload/` performed a fresh native
reload and new scored gameplay at 01:54–02:07 UTC, within 20 minutes. The
previous export was mounted through the ordinary launcher at its recorded
`c:\themes\championship\ocean's edge mc.cse` path. Its 86,831 bytes retain
SHA-256 `facfa36306f4194d7249576ee484254ea4a51741cac903b351ba939caf295821`.
No course bytes, guest code, skills, or scores were patched.

There is an important recovery prerequisite missing from the earlier recipe.
Original `golf.exe:0040d99e` passes `saved games\AS1.sve` to FindFirstFileA;
on failure, `0040d9b8` skips the startup menu and generates a new course.
The extracted original zero-byte marker is instead mounted under
`Saved_Games` with an underscore. The first two launches therefore generated
Ravenwood Farms and Christmas Pines. Native retirement exited through the
demo splash screens. For the third launch, an ordinary additional file mapping
mounted the **unchanged original** `installed/Saved_Games/AS1.sve` at
`c:\saved games\AS1.sve`. This is the original empty marker, not a fabricated
career save. Its SHA-256 is
`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`.
No production source or manifest was edited. `startup-disasm.txt`,
`save-string-xrefs.txt`, `alias-mappings.json`, and `actions.jsonl` preserve
the reason and exact launch/input sequence.

The native startup menu then offered **Play a Championship** (`alias-now.png`).
`back.png` shows its course loader recognizing Ocean's Edge MC as one hole,
75 yards, par 3, Fun Rating 57, with Twyla's course record of 2. Selecting it
and original **Sid Golf.pro** loaded the course. `native-course.png` and
`people.png` show its clubhouse, waterways, coastal tee, and island green;
`reference-export-layout.png` preserves the prior export view for comparison.
The later hole inspection in `sid-card.png` confirms 75 yards/par 3, stroke
average 2.00 and one recorded two-stroke score. This verifies retained course
layout and native loading, not recovery of Gary's career or the Trudy round.

The championship loader starts a **Professional Tournament**, the 2001 San
Diego Open, rather than a Practice Round. Native People/Straight Shot controls
and a green target produced a new inspected shot: `first-stroke.png` explicitly
reports Sid Golf's **70-yard Lob Wedge to within 10 feet of hole 1**, with Luck
improving to 30%. `stroke-score.png` shows Sid at one stroke and Juice Pro at
zero. The game subsequently resolved play. Most decisively,
`score-control.png` displays **Tournament Results: Sid Golf −1, 2 strokes,
wins 20,000 dollars; Juice Pro +4, 7 strokes**. This is a new native tournament
hole completion and win. A new practice round was not verified; use this
championship route when recovering the CSE, and do not call it a career or
practice checkpoint. No tournament save/resume is claimed.

`verify.py` passes the retained module identity `7e8d3194…` (1,892,586 bytes;
compiled source provenance still unknown), all 1,763 unchanged original assets
(65,166,518 bytes), all 3,337 served-original hash checks and 77 trusted input
events with all keys/buttons released. `input-hashes.json` pins the export,
marker and reused driver helpers. `served.jsonl` pins the executing module,
export, original assets, host.js `5a8fd3ba…` and repaired audio `f8770324…`.
Chrome 151.0.7922.108 used cooperative threads, a 1024×768 viewport and native
800×600 GDI canvas, without a window GPU layer. AudioContext was running;
audible quality was not assessed. The game was running with both tracked JGL
words `0x00adf938` at close. The explicit quit completed browser/server cleanup;
the controller process later reported exit 143, with signal sender unknown.
Browser PID and all three ports are verified absent/closed, private profile
removed, and own board watcher stopped. No Boat/test box was used; ID, state
and expiry are N/A. No emulator defect was established, no source changed,
and no new runtime build is claimed. Recovery commands and evidence remain
in `recovery.txt` and `result.json` in the run directory.

### 2026-10-31: second-hole attempt blocked by championship recovery route

Run `scratch/runs/20261031T0215Z-simgolf-hole2/` tested the retained course
at 02:11–02:20 UTC. **No second playable hole or new architect save was
completed.** The input CSE remains byte-exact, SHA-256
`facfa36306f4194d7249576ee484254ea4a51741cac903b351ba939caf295821`
(86,831 bytes). A separate preservation export, `reloaded-original.cse`, has
the same bytes/hash; it is not a newly saved two-hole course.

The native loader again recognized Ocean's Edge MC as one hole, 75 yards,
par 3, with Twyla's record of 2 (`loader.png`, `retry-course.png`). Selecting
Sid starts a Professional Tournament. Once that transition finishes, Build
Course is gray and clicking it does not open its palette (`build-palette.png`).
Early construction clicks during the transition produced an incidental green
and expenditure, but no verified tee/green pair, hole-2 label or opened hole;
these unsaved changes were discarded by native retirement. Subsequent shot
inputs produced a native water-shot complaint; no completed round is claimed.

A second fresh native CSE load reached **Pick a Pro**. Escape, another Escape,
and Enter did not leave that picker for an architect session
(`before-pro-cancel.png`, `pro-cancel.png`, `pro-cancel2.png`, `final-picker.png`).
The concrete blocker is the available recovery route: championship import
starts tournament play, while no resumable career `.sve` was retained. The
only mounted `.sve` files are the unchanged original empty marker and its
space-path alias. This bounded attempt did not find a native import-to-editor
route; it does not establish that every native route is impossible. Next work
needs a verified native editing/import route or an original career checkpoint
containing this layout. No emulator defect was established or source changed.

Capture caveat: after gameplay presentation switches, `#screen` can retain the
loader image while `#screen-present` shows the live course. After relaunch,
the latter can itself retain the previous black frame during startup. The
full-page captures settle which image was actually presented; do not infer
loading stalls from either canvas alone. An initial marker-URL typo was
corrected in the run-local driver before the successful fresh launch.

`verify.py` passes all 1,763 original assets (65,166,518 bytes), 1,790 served
original-response hashes, the retained module identity
`7e8d3194fd189a8e0089b41ee5972b08b67fd5650d6dfbe2a2fbb9d3c323a327`
(1,892,586 bytes; compiled source provenance unknown), and 91 trusted inputs
with keys/buttons released. `additional-verification.json` verifies the
unchanged input, reloaded VFS export, served host copies and first-browser
cleanup. Chrome 151.0.7922.108 used cooperative threads, 1024×768 viewport,
800×600 native GDI presentation and no window GPU layer. AudioContext was
running; listening was not assessed. No guest patches, cheats, synthetic
assets, source fixes or new build are claimed. Both browsers are absent, six
ports closed and both private profiles removed. The first controller exited
0; the second reported 143 after successful explicit cleanup, sender unknown.
The board watcher is absent. No Boat/test box was used; ID/state/expiry N/A.

## 2026-12-12: fresh default browser reaches Ocean's Edge; interaction unproven

Run: `scratch/runs/simgolf-current-browser-runtime-blocker-fix-20261212T3884/`.
This investigation concerns the original game's Win98 UI, host APIs and browser
presentation. It performs no guest reverse engineering, disassembly, memory
inspection or patching. The historical imported-course/editor route above was
not used.

The fixture had directories but no surviving files. After auditing survivors,
recovered only missing originals from the exact 41,170,929-byte
`https://archive.org/download/Simgolfdemo/simgolfdemo.exe`, SHA-1
`81b72aea22cb147979cb3068588cab8b024f8cea`. The existing manifest/fetch recipe
identified the self-extracting CAB and InstallShield `Disk1/data1.cab` and
`data2.cab`, groups `Program Executable` and `Program Files`. Package/member
pins and recovery commands are retained locally. All 1,763 originals total
65,166,518 bytes; the six original EXE/DLL files total 4,722,342 bytes. The two
original empty members, `Saved_Games/AS1.sve` and `logfile.txt`, remain empty.
The ordinary browser manifest mounts the complete original tree at `C:\`,
without aliases, replacement configs, registry overrides or a seeded career.
The shipped restrictive EA EULA and readme were read. Extraction is not license
acceptance; native installation remains untested and the assets remain local.

A fresh Node 24.18.1 locked full build pinned all 157 compiler inputs to
published main `ee6ebfbc87306baf7c5c35d43fac2af1423f8fa9`. Its 2,777,251-byte
module is SHA-256
`85dfdad5849dfdc52008f6047286cd0bd48ff795675e496fe470a624cadf4d83`.
Dirty foreign source and callback-review work was excluded using Git reads;
no shared source was restored or changed. GL/GDI composite ordering,
DirectSound ring wrap and complete-frame play cursor, Worker callback,
terminal-stop and `check-load-pe-callers.js` checks passed. This is not a
qualification of the later mouse-event commit `06a7184fe6`, published after the
last browser had closed.

Each browser had a fresh private profile, normal renderer/settings, default
Worker and deadline clock, running audio, 512 MiB guest memory, a finite native
supervisor and one weighted slot. No old module, cooperative mode, clock
change, optimizer override, snapshot, save, imported course or forced backend
was used. Captures inspect the full page and actual `#screen-present`, including
the whole GDI UI and course; the stale `#screen` loader is not used as a stall
oracle.

The first ordinary launch faulted during startup at 07:53:33 UTC with an
unmapped access to `0x7ef40000`. It had no menu/course click. The terminal guard
closed it promptly: native exit 1, no leak, browser exit 0 with both output
streams ended, released guest memory, removed profile and closed server.
The fault does **not** establish its cause. No post-failure guest diagnostics
or stale endpoint contacts were made.

A separate diagnostic setup failed before starting the guest because the
legacy Launch button was hidden. That scope also closed completely, native
exit 1. Its replacement selected the registered original app and invoked the
same ordinary picker `launchApp` handler in that page. It added read-only
wrappers around public audio imports and selected DirectSound API logging;
all results were returned unchanged. Four observed host audio calls showed
stereo 16-bit snapshot rings, zero start offsets, no notification registration,
and frame-aligned cursor returns. Subsequent Worker-local cursor returns were
not observed by those host wrappers. All 4,423 logged Lock requests had
four-byte-aligned offsets and lengths. The suspected notification branch is
therefore unsupported as this game's startup cause. The observers affect
timing, so this run cannot establish that the initial fault disappeared because
of a repair. No emulator fix was made.

The diagnostic original progressed naturally to the default **Ocean's Edge
MC**, March 2001, with 120,000 cash, clubhouse, Gary Golf, trees, water and the
complete UI visible (`diagnostic2/startup-later.png` and its actual-presented-
canvas counterpart). There was no visible New Game or legal agreement prompt;
no menu route was invented. The original empty career marker had not been
replaced. The welcome panel described inheriting Ocean's Edge and invited
building the first golf course.

Exactly one trusted left mousedown was delivered at page `(546,620)` on the
visible clubhouse. The controller awaited 350 ms and its `finally` mouse-up
call before taking the next capture. The welcome panel disappeared and the
course remained visible, but neither a persistent selection indicator nor a
placement/cost/tile change was demonstrated. A later idle capture still showed
120,000 cash and the ordinary Build Course instruction. **The requested
meaningful course interaction is unproven.** No second click, placement or other
gameplay action was attempted. The document-level input listener missed the
mouseup, and the sampled renderer button field was wrong; the completed
controller call is not a full guest-input-release oracle.

Stopped normally at 08:01:29 UTC: native exit 0/no leak, browser exit 0/both
streams ended, guest memory released, no pin, server closed and private
profile removed. The stop helper returned `scope closed` after the normal stop
acknowledgement; it was not treated as a failed live runtime or retried. All
three scopes' served runtime-code hashes match the published source/module
pins; original fixture and browser manifest hashes remain unchanged. The
verification records 2,173 pinned responses and 601 hash-only catalog/static
responses across the three scopes, 164 recorded native/receiver/browser/
launcher/watcher PIDs absent, and three former listening ports absent from
`/proc/net/tcp*`. No Boat box was created (ID/state/expiry/stop receipt null).
This notes-only result earns fresh default course presentation, but neither a
proven compatibility root fix nor the bounded meaningful interaction goal.

## 2026-12-12: first persistent selection in a fresh default browser course

Run: `scratch/runs/simgolf-first-course-response-runtime-fix-20261212T3892/`.
The original demo reached **Dolphin Coast MC, March 2001** through ordinary
startup on published main `761f8ece6344b485a0c7ba9d7aaa42126974ec82`.
The full course, GDI interface, welcome panel and 120,000 cash were visible.
There was no New Game or agreement prompt. This task used visible UI and
host/API/presentation observations only, with no guest reverse engineering,
disassembly, memory inspection, patches or fixture writes.

Enter dismissed the welcome panel as preparation. A hover identified the
visible **Build Course** control by its original tooltip; one trusted left
click at page `(75,614)` selected it. The button became yellow and the original
terrain palette opened, with labeled Tees, Green, Sand trap and other tools.
After button release and moving the pointer away to `(512,384)`, that yellow
selection marker and expanded palette remained visible **10.552 seconds after
release**. Gary's original instruction advanced to “First we need to build a
tee.” Full-page `build-course-selected.png` and `selection-persists.png`, plus
the latter's actual `#screen-present` PNG, were inspected. The measured button
region contains zero yellow pixels before selection, 2,156 after selection and
2,495 with the pointer away; 99.9989% of the palette region is unchanged between
the two post-release frames. This establishes a persistent **Build Course mode
selection**, not an individual tile selection, placement or expenditure.
Cash stayed 120,000. Stop followed this first consequence; no second click or
deeper play occurred.

The window-capture input recorder retained all eight trusted events, including
Enter down/up and the single left-button down/up. Production
`renderer._mouseButtonsMask` and `renderer.getMouseButtons()` both measured
`1 -> 0 -> 0` at down, up and persistence; the input queue was empty after
release and at persistence. This corrects the predecessor's missing-up and
wrong-field evidence limitations. It does not infer a release from the
controller's mouse-up call alone.

A fresh Node 24.18.1 locked full build passed; all 157 compiler inputs match
that published commit. The newly built, served and compiled 2,778,151-byte
module is SHA-256
`a3bf2c06da3a7d1bdd86a46b71fce027e681ffc9e5bfea3659376a067608ff7c`.
All 1,403 pinned HTTP responses match the source/module/original-media census;
121 catalog/static responses have separate hashes. All six original EXE/DLL
seeds were served. Focused GL/GDI compositing, DirectSound ring wrap, complete
PCM-frame cursor, Worker audio cursor, terminal stop and LoadPE caller checks
passed. No production code was changed. The predecessor's plain startup fault
did not reproduce, so this run proves neither its cause nor a new repair.

Settings remained ordinary: default Worker, deadline clock, running audio,
512 MiB memory, fresh private profile, 1024x768 viewport and 800x600 guest
window. The renderer automatically fell back to its software executor after
the default WebGL context request was refused; no backend was forced. The
actual course was presented through the normal GDI composition. An AudioContext
in the running state is not an audible-quality check. All 1,763 original files
(65,166,518 bytes) and the existing browser manifest remain unchanged; no
download, installation, aliases, save/import or generated fixture was used.
The restrictive EA/local-only and untested-native-installer limits above remain.

Normal close completed at 08:12:33 UTC: native exit 0/no leak, browser exit 0
with both output streams ended, guest memory released, no pin, loopback server
closed and private profile removed. All eight native scopes exited 0 without
recorded leaks; 251 recorded supervisor/receiver/browser/launcher/watcher PIDs
are absent and the former server port is not listening. Unsampled short outer
waits are not claimed independently observed. No Boat box was created (ID,
state, expiry and stop receipt null). Evidence remains local and gitignored;
the result earns the requested first persistent selection and stops there.

## 2026-12-13: first tee attempt blocked before placement

[Bounded default-browser first-tee investigation](simgolf-browser-first-tee-20261213.md):
one fresh Ravenwood Farms original retained black terrain despite updating UI;
zero mouse clicks and no tee attempt. The internal rendering cause remains
unknown; no emulator fix or tile progress is claimed. Original media/defaults
were preserved, and Stop released guest memory. Outer closure qualification
and null audio/render ACK limits are recorded in the dated note.

## 2026-12-13: bitmap/software presentation control passes; cause unresolved

[Authored WGL/DIB/GDI path control](simgolf-bitmap-software-path-control-20261213.md):
three ordinary browser scopes presented all 16 literal texture cells across
16/32-bit and both DIB orientations, including flush-only reverse context
rebinding and default buffers without a clear. Software/GPS active, decline 7
and zero GPS readbacks also occur with correct visible output. The original
raster-result versus selected GDI source/write boundary remains unobserved;
no causal RED, production patch, new original launch or tee attempt occurred.

## 2026-12-13: original bitmap boundary observed; composition repair, black course open

[Original raster/GDI boundary investigation](simgolf-original-raster-boundary-20261213.md):
public context/DIB identities, triangle-array submission, cache blits and final
window presentation are now observed. An independent literal fixture reproduces
private GL color/depth surfaces incorrectly covering correct GDI output; two
nondisplay flags fix it with RED/GREEN/exact-reversion proof. The one postfix
original still has a black course with no DX overlay, so this is not a claimed
SimGolf terrain repair. One visible-welcome Enter, zero mouse clicks, no tee;
colored writes versus late cache selection/clipping remain unresolved.

### 2026-12-13 — computed fragment/cache boundary (4804)

[Computed fragment/cache note](simgolf-fragment-cache-boundary-20261213.md):
`65d2407fe` adds default-off bounded store/selection/clip diagnostics, preserving
`6a19412c`. Authored literal triangle and actual browser/controller controls,
Node24 locked build and 11 focused checks pass. The sole original diagnostic
shows terrain: late 22,984 nonblack GL stores, full cache restore and transfer,
then 148,026 nonblack final GDI conversion stores to the published window/no DX
layer. This does **not** repair or reproduce prior black Cinnabar Pines.
The remaining unknown is that black branch's terrain generation/cache contents
at the full-image restore. One visible-welcome Enter, zero mouse/placement
clicks; no second original or speculative core fix. Local EA assets remain
local-only. Evidence: `scratch/runs/simgolf-fragment-cache-boundary-20261213T4804/`.

### 2026-12-13 — default browser first-tee attempt exits during startup (4820)

[First-tee attempt and startup exit](simgolf-visible-course-first-tee-20261213.md):
the single current-published `697e630b8` original stopped at the public Worker
EIP=0/yield=0 exit boundary before its first course capture. Diagnostics stayed
off; zero guest inputs or placement clicks. Terrain/course identity, tee and
black-cache cause remain unknown; no rendering repair or extra original.
The new command/late-arm path passed compact actual-controller controls;
both scopes closed with memory release and all 60 recorded runtime PID
observations absent. EA/local-only restrictions remain unchanged.

### 2026-12-13 — startup terminal provenance remains unresolved (4832)

[Terminal provenance investigation](simgolf-startup-terminal-provenance-20261213.md):
a stale authored-controller selector consumed the one original allowance before
qualification; that scope closed without an original terminal report or course
review. No second original, engine fix, guest input or tee click. Corrected
authored Worker controls prove explicit main exit, secondary exit with main live,
an exact computed main RET-to-zero and disabled-observer behavior. These do not
identify 4820's historical transfer or reinterpret EAX260 as an exit code.
All six browser scopes closed with memory release and 188 runtime PIDs absent;
EA/local-only restrictions remain unchanged.

### 2026-12-13 — corrected selection; startup terminal does not reproduce (4844)

[Corrected startup investigation](simgolf-corrected-startup-terminal-20261213.md):
explicit selector/manifest assertions and authored no-original-fetch control pass.
The single qualified current-published original stays live at Ravenwood Farms
with black course terrain; zero guest input or tee clicks. All three Worker
PID/TID/endpoint envelopes and pre-Stop scalar state are retained. The bounded
late whole-image GDI sample misses initial terrain generation; neither startup
terminal nor an emulator cause is reproduced. No production fix or second
original; normal memory release and all 66 recorded runtime PIDs absent.
EA/local-only restrictions and pending real-Win98 return reference remain.

### 2026-12-13 — initial terrain/cache observation attempt (4856)

[4856 investigation](simgolf-initial-terrain-cache-cause-20261213.md): existing
literal RGB555/default-off/copy controls and two actual authored Worker scopes
passed. Sole original served published41ff2191/module4d4741d7 with 160 compiler
and 1,763 media pins, but Worker startup timed out and importScripts reported a
NetworkError; cooperative fallback remained endpoint-null. Failed scope stopped
with explicit primary SIGTERM/exit1 and Stop memory ACK; no restart, guest input,
tee, qualified original frames/provenance or renderer fix. Initial GL stores →
cache copy/invalidation/selection → chosen DIB → public presentation remains
unresolved. Reference4614 still pending; prior 4788 fix unchanged.

### 2026-12-13 — Worker timeout/cancellation boundary (4864)

[Startup cause investigation](simgolf-worker-startup-cause-20261213.md): three
actual authored Worker controls pass through 4856's server/bootstrap and initial
render observer. Withholding the Worker's second helper request at browser
interception reproduces the unchanged 20-second timeout, termination,
`ERR_ABORTED`, helper importScripts NetworkError and cooperative fallback.
This proves a cancellation mechanism, not the historical stall's cause. The
retained 676-byte helper serve predates the Worker; no second serve is recorded.
372 startup polls/max63ms gap exclude a continuous 20-second polling stall.
Historical browser issuance/Fetch continuation/network delivery remains unknown;
no speculative fix, original launch, terrain observation or tee attempt. All
four scopes closed with memory release and 113 recorded PIDs absent.

### 2026-12-13 — Initial colored stores and cache-loss boundary (5116)

[Initial cache investigation](simgolf-initial-cache-black-terrain-root-cause-20261213.md):
one qualified ordinary Worker original reaches **Christmas Pines MC** with a
black course and zero input. Initial GL records contain 323,018 nonblack stores;
a full cache save and following window conversion with 326,473 nonblack stores
are retained. Twelve partial restores `[64,40,800,600]` followed by full cache
saves accompany a decline to 37,027 nonblack conversion stores. Thus initial
colored output exists on this black branch; source-coordinate mapping and
intervening overwrite coverage remain unknown. No causal renderer RED, source
fix, matched cross-course A/B, postfix run or tee placement is claimed.
Authored green-cache/late-black/green-restore and identical default-off output,
selector/dependency/readiness, Node24 locked full build, focused provenance,
4788 composition and LoadPE checks pass. Native target/Chrome exit0 and Stop
memory release are recorded; the outer wrapper separately reports SIGTERM with
unknown sender after the native receipt. Four browser scopes closed and 138
recorded runtime PIDs are absent. Pending4614 and all frozen actions unchanged.

### 2026-12-13 — partial-copy coordinates and authored GDI controls (5128)

[Copy-coordinate boundary](simgolf-partial-cache-copy-coordinate-boundary-20261213.md)
records eleven exact public-GDI RGB555 offset/overlap/clip/scale/ROP controls and
published default-off copy-argument support in `8274e78b8`. Actual Worker
observer-off/on public pixels match for green-cache/lateblack/nonzero partial
restore/full-save controls, with zero original fetches. No renderer defect was
reproduced. The sole pinned original closed on an unmapped-access startup fault
before GL/course/cache-boundary observation; no input, restart or placement.
Root cause and historical5116 source map/overwrite coverage remain UNKNOWN;
5116's outer SIGTERM after native0, senderUNKNOWN, remains recorded. The4788
fix and all frozen actions are unchanged. Evidence:
`scratch/runs/simgolf-partial-cache-copy-coordinate-cause-20261213T5128/`.

### 2026-12-13 — public startup fault ownership boundary (5136)

[Startup fault investigation](simgolf-public-startup-fault-root-cause-20261213.md):
the single qualified diagnostic original on published7344000/module82dc4630
reproduces unmapped7ef60000/eipc1d04a before GL/course activity. Public loader
metadata locates sound.dll; real TID2's1MiB stack ends at that address.
The callback sees a separate4KiB noaccess reservation with a present read-only
PTE there. This post-mapper/SEH, unsynchronized state cannot identify the
initial miss, operation or API/handler sequence. Authored public-PE controls
show a handler commit plus CONTINUE_SEARCH can produce that combination;
CONTINUE_EXECUTION avoids the diagnostic. No causal emulator RED/fix,
allocator rollback, extra original, postfix or gameplay input. Node24 locked
full build,160source/9compiler/1763media pins, actual Worker default-off
equivalence/finite probe/real initialized TIDs1..16 and LoadPE checks pass.
Native1outer1/nullsignals/Chrome0/StopmemoryACK; prior5116 outerSIGTERM after
native0/senderUNKNOWN remains recorded. All frozen actions and4788/8274
remain unchanged. Evidence:
`scratch/runs/simgolf-public-startup-fault-root-cause-20261213T5136/`.

### 2026-12-13 — initial miss / synchronous SEH diagnostic (5148)

Published default-off finite metadata support `59d4a9d78` records the actual
failed lookup PTE, pre-handler miss, existing SEH admission/raw disposition/
result and retranslation-or-sentinel outcome, plus only targeted public
allocation/protection scalars. Authored PE controls, actual TIDs 1..16,
canonical Worker off/on whole-public-PNG equivalence/zero-original-fetch,
Node24 locked full build and ten focused gates pass. This is diagnostic
support, not a game fix or causal emulator RED.

The sole current-published canonical original closed at an earlier different
`7ee60000`/`bf7dbe` diagnostic, actual PID1000/TID3/endpoint3/slot2. Its captured
lookup PTE was absent, API depth1 excluded synchronous SEH, and the existing
path returned the sentinel. A readonly PTE/three-page reservation appeared by
outcome; no observed public API packet attributes that transition. The final
pre-Stop host remained running with no terminal event: the existing harness
fault guard ended the scope, not a proved guest unhandled exception. The
historical TID2 `7ef60000`/`c1d04a` outcome remains unresolved; no restart,
allocator change, guest override, postfix or GL/course qualification occurred.
Native1/outer1/nullsignals/Chrome0/StopmemoryACK; render/audio ACKs null. See
[simgolf-initial-miss-seh-result-20261213.md](simgolf-initial-miss-seh-result-20261213.md)
and `scratch/runs/simgolf-initial-miss-seh-result-cause-20261213T5148/`.
All frozen actions and 4788/8274 fixes/diagnostics remain unchanged.

### 2026-12-13 — actual diagnostic/terminal guard and bounded startup (5164)

[Guard and startup investigation](simgolf-diagnostic-versus-terminal-guard-20261213.md):
the actual exported run-only browser harness now retains reserved/first-chance
diagnostics while continuing bounded public progress/terminal observation.
Actual authored Worker RED/GREEN proves diagnostic then ExitProcess(0), plus
nonzero exit, real Wasm trap, pageerror, cancellation, deadline, endpoint failure,
finite cap and rejection of post-Stop contact. No production semantic change.
The one pinned current-published original naturally reaches colored **Dolphin
Coast MC**, with initial GL/cache/copy coordinates retained and zero input;
normal Stop after 100.289 seconds releases memory. No diagnostic reproduced,
so historical TID2/TID3 faults and black-copy causality remain unknown. No
renderer root fix, second original, cross-course A/B or placement is claimed.
Node24 locked full build, eleven focused checks, native PE/TIDs1..16 and LoadPE
pass. Original native/outer/Chrome0, null signals, memory ACK/no pin; individual
render/audio ACKs null. EA/local-only and every frozen action remain unchanged.

### 2026-12-13 — first tee blocked by black Ravenwood Farms terrain (5176)

[Bounded first-tee attempt](simgolf-visible-course-first-tee-5176-20261213.md):
the actual 5164 guard and finite 59d4/8274 observers were reused, with one
authored control proving the actual command entry, composed-frame geometry,
balanced mouse/Enter consumption and no post-Stop guarded contact. The sole
fresh published06d999b1/c84661a8 original naturally reached Ravenwood Farms MC,
120,000 cash, with black terrain in successive neutral captures. Zero guest
inputs, Build/Tees selections or tee attempts; no clear plot could be selected.
Initial 278,454 nonblack GL stores and 292,550 nonblack full-window stores precede
declining output and retained partial-copy coordinates, but no wrong operation,
causal renderer RED, semantic fix or cross-course A/B is established. Cause
UNKNOWN. Historical startup faults did not reproduce. Native0/Chrome0 and Stop
memory release are recorded; the outer wrapper separately reports SIGTERM just
after native0, sender UNKNOWN, without reinterpreting historical5116. Three
native scopes closed/no recorded leak/83 recorded PIDs absent. 160 source,
nine compiler and 1,763 media pins passed; no fresh full-build claim. EA/local-only
and every frozen action remain unchanged.

### 2026-12-13 — restore-to-save redraw ordering (5188)

[Retained redraw boundary and authored list/state controls](simgolf-cache-restore-redraw-root-cause-5188-20261213.md):
all eight retained Ravenwood partial restores to following full saves have zero
observed GL primitive/fragment counter deltas. Actual GL activity precedes those
restores; repeated flush ordinals reuse banks. Six distinct banks contract from
278,454 candidates/stores to zero, with zero sampled alpha/other/depth rejects.
This narrows the unknown to submission and pre-raster coverage/state; it does
not establish a wrong clip, copy, surviving-pixel count or terrain fix. Six
independent authored GL/cache/partial-restore/list/state/full-save controls pass
off/on with identical public output, demonstrating absent, compile-only,
clipped, off-target and successful redraw distinctions. No causal renderer RED,
semantic change or fresh original; exact missing per-operation list/viewport/
clip/state boundary recorded and investigation stopped. All twelve Node native
scopes exit0/null signals/no recorded leaks; LoadPE passes. No fresh full build
or Worker/TIDs1..16 qualification claimed. 5164 remains a different course;
5176 outer SIGTERM after native0/sender UNKNOWN remains separate. All frozen
paths, 4788/8274/59d4 support and EA/local-only restrictions remain unchanged.

### 2026-12-13 — actual submission/list/rejection boundary (5200)

[Qualified finite submission and rejection observer](simgolf-submission-list-state-rejection-5200-20261213.md):
new default-off, one-shot scalar bank distinguishes compile capture, actual list
replay, selected batches, current primitive state and named pre-raster outcomes.
Six independently expected public-pixel cases pass off/on, plus cap exhaustion,
real initialized TIDs1..16, final canonical Worker forwarding, locked Node24 full
build, focused checks and LoadPE. An execution-marker RED was diagnostic only;
no causal renderer RED or semantic repair was established.

Exactly one original runtime used published35512bfee/canonical7983f91c and all
160 source/nine compiler/1,763 local media pins, normal defaults and zero input.
An earlier nonblocking slot denial75 ran no supervisor/emulator; the original
used the same fixed720s+30Stop deadline. Its public screenshot naturally shows
colored Ocean's Edge MC, a different branch from historical black Ravenwood.
55,880 new records/no suppression expose 11,166 triangle entries with context1,
bitmap4259848, viewport800x600, color mask15/GL_BACK/color-off0. Actual clip-plane
and zero-row/zero-span decisions now differ from absent submission. Seven
covered partial-restore/full-save pairs have zero intervening new events, with
actual execution preceding restores; all uninstrumented writes remain UNKNOWN.
Early `gl_period_polygon` culling is a remaining exact diagnostic boundary.

The original reported root Program exited, cause/guest code UNKNOWN, before
completing the planned observation; native1/outer1/null signals and Chrome0 are
retained. Stop releases memory/noPin/server/profileclosed/no stale endpoint
contact; no second original/postfix run. All186 distinct native scopes close/no
leak,631 recorded PIDs absent. Black-terrain cause UNKNOWN/no semantic fix;
5164 cross-course evidence and5176 outerSIGTERM senderUNKNOWN remain separate.
4788/8274/59d4, all frozen actions, foreign WIP and EA/local-only restrictions
remain preserved; no box/subworker/deployment. Evidence result is written last.

## 2026-12-13 — Root Program exited source boundary (5212)

[5212 provenance note](simgolf-root-program-exit-cause-5212-20261213.md) traces
5200's exact `Program exited (worker)` message to selected root main Worker
zero-EIP/zero-yield/no-pending-send, logged before Stop. It differs from the
plain public ExitProcess import message; retained5200 has no children, but
its consuming RET/JMP/CALL and guest exit code remain UNKNOWN. Seventeen
independently authored actual-browser lifecycle discrimination cases qualify
root/child/API/return/Stop/cancel identities and existing finite scalar
provenance, including real TIDs1–16; no production extension or semantic fix.

The sole fresh published317d3499c/f6726fcb original naturally chose Christmas
Pines MC, zero inputs, black public play area with calendar advancing. No root
terminal was observed before the fixed720s deadline. Outer tool143 then lost
native/Chrome/Stop receipts, sender UNKNOWN; this is FAILED/UNKNOWN custody,
not guest exit or historical5176. Verified owned Chrome cleanup finished
21.014s beyond the fixed30s allowance; all recorded PIDs are absent, missing
ACKs remain unknown. No matched Ocean'sEdge/terrain conclusion, guessed repair,
second diagnostic original or post-fix original. Full locked build and focused
lifecycle/observer/LoadPE checks pass; no CI/Windows parity claim. Evidence:
`scratch/runs/simgolf-root-program-exit-cause-20261213T5212/` (result.json last).
