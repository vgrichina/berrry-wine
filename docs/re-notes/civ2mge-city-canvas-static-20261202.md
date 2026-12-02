# Civilization II MGE city canvas: static diagnosis, 2026-12-02

No unsupported emulator API is established by this investigation. The first unresolved **live** boundary is the original city redraw callback `0x4d0145` → `0x4cfc39`, followed by its offscreen-to-window copy. The retained records do not show whether that callback ran, passed its guards, generated city pixels, or published them to a visible surface. A repaint fix is not justified.

This is original Win32 MGE disassembly and Windows paint/message inspection solely to learn emulator compatibility requirements. No guest patch, forced call, new gameplay gate, runtime, build, replay, download, timing, browser, native guest, benchmark box or worker was used. Movement, founding and turn advancement remain accepted observations from [live](civ2mge-live-20261202.md) and [clean recording](civ2mge-clean-record-20261202.md); they were not requalified. This answers a narrow rendering question under TODOS Dashboard Tier A request `T-c2cdfca7-6fdf-4927-aa08-823742849143`.

Evidence: `scratch/runs/20261202-civ2mge-city-canvas-static/`. `check.cjs` performs 26 exact byte/header checks and emits 29 bounded instruction excerpts, PE import identities and 19 input/source SHA-256 pins. Run from the repository root:

```sh
node scratch/runs/20261202-civ2mge-city-canvas-static/check.cjs
```

It reads existing originals and writes only this task's evidence directory. Recovery uses those original paths and hashes plus Git and the retained relevant binary diff; no media or source-tree copy is included. Result metadata is published last.

## Original identities and addressing

All three files are in `test/binaries/candidates/civilization-2-mge-win32/installed/`:

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `civ2.exe` | 1,970,688 | `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40` |
| `CITY.GIF` | 66,152 | `96d45d56d41bdac1bd0b88650cd2338c613cf2d237417dbfccbe2c97c8f2dca9` |
| `CITY.TXT` | 6,785 | `8155cce5e5771520feab366948c9d3ffaa34738ccc0b48a6ec09a73aba399c87` |

Addresses below are original PE VAs, image base `0x400000`, **not** emulator allocator addresses. For the cited `.text` instructions, file offset = VA − `0x400c00`. For the `.data` string `0x5ba08c`, file offset is `0x1b7c8c`. `lib/pe.js` verifies section mappings; `byte-checks.json` records individual offsets. No live relocation/address observation was made.

## What the retained display actually establishes

I personally viewed the existing `20261202-civ2mge-live/rome-founded.png` and `city-view-ready.png` without copying them. The former shows the Found New City dialog; the latter shows the map, Rome and normal side panels. Thus the reported blank city-information canvas is **absence of the expected city information from the composite**, not an observed uniformly blank city bitmap.

`explore.log:444,575,593` records an empty-title window `0x10077`, style `0x46400000`, at `(-10,-9)`, size `658×458`, then ShowWindow commands 5 and 0. `commands.ndjson:116,118,119,122` records captures at batches 3890, 3930, 3930 and 3931; the later visible-only enumeration at line 123 contains `0x10077` (decimal 65655), parent main `0x10006`, with `back:false`, `surface:false`. Main has `back:true`; its z value is 452 versus 329 for `0x10077`. These fields do not establish native stacking order or the actual canvas/DC owner. A separately created `0x10078` is absent from that visible-only enumeration; its class, role and ancestor visibility were not captured.

Line 121 records a historical host `renderer.repaint()` request. This task did not repeat it. Recomposition cannot prove a guest WM_PAINT was dispatched. The quiet API log has no city-targeted BeginPaint/BitBlt/callback trace; that observer silence says nothing about whether city pixels were correct or generated. Historical module identity is `79ac087fe48c259c1b5e808b0f55beef4720a26c1b7269e82ad6382bbdc2e522`, per retained `provenance.json`; current maintained source inspection is not attributed to that module.

## Bounded original path

Names here describe inferred roles, not original symbols. Exact instructions and offsets are retained in `original-excerpts.txt`.

| Stage | Original anchor → file offset | Supported interpretation |
| --- | --- | --- |
| Initialize | `0x41659f` → `0x1599f`: `mov ecx,0x61e2f8; call 0x4d4492` | Identifies the city object used by the later callback. |
| Install redraw | `0x4d45ed` → `0xd39ed`: `push 0x4d0145; ... call 0x4025b0` | Setter at `0x4025c2` stores the argument at object `+0x110`. |
| Select/open | `0x4cfda0` → `0xcf1a0`; `0x4cfecc` → `0xcf2cc`: store city index at `+0x159c` | Opening has preliminary mode/network guards; reaching the store was not observed live here. It clears `+0x15a4/+0x15a8` at `0x4cff36/40`. |
| Draw then publish | `0x4cff70` → `0xcf370`: call `0x55b0a4`; `0x4cff78`: call `0x4025e0` | Ordinary branch first redraws/copies, then shows through `0x402610` → `0x402640` → `0x55bf3a`; `0x55bf53` calls ShowWindow(5). A different mode takes `0x4b2cb0`. |
| Callback | `0x55b0d7/df` → `0x15a4d7/df`: call `0x55b4c0`, then `0x4024a0` | `0x55b4df` indirectly calls object `+0x110` if nonzero. Installed target `0x4d0145` loads `ecx=0x61e2f8`, calls `0x4cfc39`. |
| Generate canvas | `0x4cfc39` → `0xcf039` | Rejects an invalid city index, zero city record field at `0x5d3fb4 + index*88`, or zero byte `0x5b2d84`. Mode flags `+0x15a0/+0x15a4` change the path. Normal path reaches layout, `0x4cf534`, and region drawing `0x4cf3d5(0)`, then copies via `0x4024a0`. |
| Region drawing | `0x4cf3d5` → `0xce7d5` | Guards on `+0x15a4/+0x15a0/+0x15a8` and city index; calls eight region routines. `0x4c7f73` selects drawing target via `0x54cb60`; `0x4c7ef2` feeds source `0x61e2b0` and destination object into `0x54cede` → `0x5600c3` (surface copy). This is separate from display publication. |
| Window copy | `0x402551` → `0x1951`: call `0x5604a9`; `0x56055f` → `0x15f95f`: call `0x55c741` | Uses source object `+0x40` and window wrapper `+0x48`; validates the copied rectangle via `0x402580` → `0x55c1eb` → ValidateRect. At `0x55c782` pushes SRCCOPY `0x00cc0020`; at `0x55c7ad` → `0x15bbad` calls BitBlt IAT `0x644720`. Return value/pixels/target visibility are unknown live. |

Resource evidence: `CITY.GIF` starts `47 49 46 38 37 61 80 02 e0 01 f7 00 00` (GIF87a, 640×480). Original `0x4c7903` / file `0xc6d03` pushes its NUL-terminated name at `0x5ba08c`; `0x4c790e` calls loader `0x55eba1`. Nearby code requests `0x27c×0x1a5` (636×421), scales through city helper `0x4d4960`, and prepares surface `0x61e2b0`. This is a resource/drawing connection, not proof the loader succeeded in the blank state. `CITY.TXT` begins `CIVILIZATION CITY LIST`; it is not evidence of a city-window layout template.

## WM_PAINT, publication and visibility are separate

The original registers `MSWindowClass` with procedure `0x57b9a8` (`0x57b78a` / file `0x17ab8a`). Its message comparison at `0x57c0e5` branches for `WM_PAINT=0x0f` to `0x57bd09`, calls BeginPaint at `0x57bd14`, performs conditional background/icon work and calls EndPaint at `0x57c040`. This static registration does **not** identify the actual registered/subclassed procedure for historical HWND `0x10077` or its client. Nor does it prove delivery to either. The application redraw callback described above is a distinct mechanism.

Maintained sources inspected and SHA-pinned:

- `src/09a5-handlers-window.wat`: `$handle_GetMessageA_fetch`, `$handle_PeekMessageA_fetch`, `$handle_DispatchMessageA`, ShowWindow and UpdateWindow; `docs/messages.md` describes damage ownership and synchronous paint.
- `src/09a-handlers2-runtime.wat`: `$begin_paint_core` / BeginPaint; `src/09a4-handlers-gdi.wat`: EndPaint, CreateDIBSection, `$handle_BitBlt`.
- `src/10g-gdi-raster.wat`: `$gdi_geometry_present` → `$gdi_write_surface_upload` → host upload after successful raster copy.
- `lib/host-imports.js`: `gdi_surface_upload` and surface attachment; `lib/renderer.js`: `attachWindowSurface`, `_usesOwnWindowSurface`, `_childSurfacesForComposite`, `_compositeChildSurfaces`, `_repaintOnce`. Child/ancestor visibility, canonical surface ownership, clipping and stacking matter separately. `repaint()` composites existing content; it is not proof of guest paint dispatch.

Implementation presence proves none of these functions ran for this city. Changed GDI display-publication events can include geometry/chrome and are not logical game frames; the clean recording's accepted publication ledger does not diagnose the earlier city state.

## Smallest later observation

In a separately authorized ordinary city opening, first capture **one bounded callback interval**: entry/return of `0x4d0145`/`0x4cfc39`, the city index and guard values above, and source surface identity/extent at object `+0x40`. Pair it with the actual HWND/class/current wndproc and visibility chain of the city/client. No forced callback or repaint is needed.

If the callback passes its guards and produces city content, the next minimal boundary is the single associated `0x55c7ad` BitBlt: source/destination DC-to-surface/HWND mapping, rectangle, return value and a small source/destination pixel comparison, followed by that destination's inclusion/clipping in the next ordinary composite. If the callback is absent or gated, stop at that earlier boundary. A separately delivered WM_PAINT must be identified by HWND/message/current procedure and its BeginPaint rectangle; its presence alone does not establish city generation. These conditional observations distinguish dispatch, offscreen generation, copy and visibility without replaying accepted gameplay or presuming a cause.

Static checks passed; runtime cause remains **UNKNOWN**. No shared source/test/TODOS/media/config edits or build were needed for this documentation-only result. No automatic review rejection occurred. No box was created: box ID/state/expiry/create/delete time/stop receipt are all null.
