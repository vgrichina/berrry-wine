# Civilization II MGE city BitBlt boundary, 2026-12-03

The first unobserved predicate is **an actual BitBlt from original callsite `0x55c7ad`, on the city object's copy path, with its synchronous arguments and return**. Positive redraw/normal-path/return samples and a later varied source bitmap do not establish this predicate. No renderer defect or repaint change follows from the missing city information.

This is bounded read-only original Win32 MGE disassembly and maintained GDI/DC/renderer inspection for Windows 98 emulator compatibility. It does not investigate the separately assigned Win16 selected procedure. No build, guest/emulator/browser execution, input variant, forced repaint/call, guest write, executable patch, download, snapshot, replay, profiling, timing, box or worker occurred. Only this note is published; the maintained game note and shared code/tests/TODOS/config/media remain untouched as assigned.

Evidence: `scratch/runs/20261203-civ2mge-city-blit-boundary-static/`. Recheck from the repository root with `node scratch/runs/20261203-civ2mge-city-blit-boundary-static/check.cjs`. This performs static checks only and writes that run directory. `pins.json` names 31 inputs with SHA-256/size readbacks; `byte-checks.json` has 23 exact original instruction checks and PE import identities; `original-excerpts.txt` contains 15 bounded listings. `controls.json` checks the actual value-probe parser on synthetic memory, including negative getter/indirection/extent controls and coordinate examples; these are neither WAT execution nor runtime evidence. A draft extra indirection failed its control, was corrected, and is retained as a negative control.

## Identity and retained evidence

Original: `test/binaries/candidates/civilization-2-mge-win32/installed/civ2.exe`, **1,970,688 bytes**, SHA-256 **`f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`**. Original PE base is `0x400000`; the `.text` offsets below equal VA minus `0x400c00`. These are guest PE addresses, never WASM table bases.

The [redraw observation](civ2mge-city-redraw-observation-20261202.md), published at `db328c23fb8424d2074f93165b10ddde024636f9`, supersedes the earlier [static note](civ2mge-city-canvas-static-20261202.md)'s unresolved callback boundary. Its retained `reply-4.json` has two positive main-instance samples at wrapper `0x4d0145`, inner `0x4cfc39`, pass/normal/region landings and return `0x4d0155`. Valid city index/count/record/enable/flags are `2/3/3/1/0,0,0`. These histograms are unordered. They include source HDC variants `0x3107f9` and `0x310dd6`; handle constancy must not be assumed.

At frozen batch 3930 only, `reply-4.json`/`reply-5.json` show source wrapper `0x016a2974`, HDC `0x310dd6`, selected bitmap `0x41027f`, **660×458×8**, stride 660, with three of four selected 8×8 storage patches varied. Original logical dimensions are 658×458. Destination record `0x00e2e37c` contains HWND `0x10077` and HDC `0x3107f8`. The actual city child and parent `0x10006` were visible; the child lacked an own canvas/presentation, and the parent had a 640×480 canonical canvas. The prior worker personally viewed the final composite as map; this task did not make a new visual observation. None of these later mappings or indices is a calltime tuple, decoded city image, associated copied pixel, or publication receipt. No broad surface dump was repeated.

## Original copy map

Let `O` be the original city object (`0x61e2f8` on the retained original route), `W=O+0x48`, `S=[O+0x40]`, `D=[W+8]`, and rectangles use four signed LONGs `{left,top,right,bottom}`. Labels here describe inferred roles, not original symbols.

| Original boundary | Exact role/signature |
| --- | --- |
| `0x4cfd20 → 0x4024a0`; `0x55b0df → 0x4024a0` | Inner normal redraw calls copy; outer `0x55b0a4` calls copy after its callback too. A positive callback count does not predict an equal copy count. |
| `0x4024a0 → 0x4024c0(0)` | `thiscall`, ECX=O. Null rect selects full rectangle `R=O+0x24`; nonnull rect uses the supplied R. |
| `0x402551: e8 53 df 15 00` | Calls `0x5604a9(W,R,R)`, ECX=O. Partial-rect counterpart is `0x402504`. Callee ends `0x560582: c2 0c 00` (three stack args). |
| `0x5604bc..0x560505` | Requires nonzero O+0x40; otherwise diagnostic and exit. Getter `0x565020` tests O+0x34; if zero, runs `0x55fcf1` and remembers to call `0x55fe10` after copy. This does not bypass the copy. |
| `0x56050a..0x56051b` | Getter `0x55b3f0(W)` returns `[W+4]`; passed to `0x560842`, which may synchronize palette state (comparison via `0x565220`, update through `0x5836fc`). Not a source-HDC getter. |
| `0x56052b → 0x40c580(W)` | Getter returns **D=[W+8]**, not an HDC. D+4 is used as HWND by the validation path; D+8 supplies the destination HDC. |
| `0x4020e0(R)` / `0x402100(R)` | Return width=`R.right−R.left`, height=`R.bottom−R.top`. No original coordinate scaling or clipping is performed in this argument construction. |
| `0x56055f: e8 dd c1 ff ff` | Calls cdecl `0x55c741(S,Rs.left,Rs.top,Rs.width,Rs.height,D,Rd.left,Rd.top)`. Here Rs=second and Rd=third argument of `0x5604a9`; the full/partial callers pass the same R for both. |
| `0x560564: 83 c4 20` | Return from helper, caller pops 32 bytes. Helper's API BOOL is not tested here; subsequent cleanup/validation can replace EAX. |
| `0x402556..0x40259c → 0x55c1eb` | ValidateRect uses `[D+4]` as HWND and R. It follows copying regardless of BitBlt success; validation is not pixel publication. |

Inside `0x55c741`, EBP+8 is S, +0xc/+0x10 are sx/sy, +0x14/+0x18 are w/h, +0x1c is D, +0x20/+0x24 are dx/dy. Exact guards:

```text
55c747  83 7d 08 00 0f 84 62 00 00 00    S==0 -> 55c7b3
55c751  83 7d 1c 00 0f 84 58 00 00 00    D==0 -> 55c7b3
55c75b  8b 45 1c 83 78 18 00 ...         if D+18 !=0 and [5c0fa8]==1:
55c77c  ff 15 24 47 64 00                RealizePalette([D+8])
55c782  68 20 00 cc 00                   push SRCCOPY
55c78f  8b 45 08 8b 40 04 50             push [S+4] (source HDC)
55c7a6  8b 45 1c 8b 40 08 50             push [D+8] (destination HDC)
55c7ad  ff 15 20 47 64 00                call [644720] = GDI32 BitBlt
55c7b3  e9 00 00 00 00                   return landing / null-guard merge
55c7b8  5f 5e 5b c9 c3                   preserve EAX, cdecl ret
```

The complete pushes are pinned in `original-excerpts.txt`. Signature is `BOOL WINAPI BitBlt(HDC dst,int dx,int dy,int w,int h,HDC src,int sx,int sy,DWORD rop)`, nine arguments, stdcall. Immediately **before** the call ESP+0..32 contains those nine dwords; **at API entry** ESP contains return `0x55c7b3`, ESP+4..36 contains the args. Normal return discards 40 bytes including the return address. EAX at `0x55c7b3` is that BOOL only for the path that actually called BitBlt; null guards reach the same landing with no BOOL contract. The helper has no original executable forwarding thunk: it calls the import directly. On the emulator, `src/08-pe-loader.wat` writes the resolved IAT pointer to an allocated eight-byte thunk metadata slot; `src/09b-dispatch.wat` reads name/import identity and API ID at slot+4. Current `src/api_table.json` identifies BitBlt as ID 12, nargs 9, stdcall, BOOL. The future loaded thunk address/index must be read afresh, never copied from a prior run.

## Transforms, clipping, next publication

Maintained `$handle_BitBlt` resolves destination/source descriptors. For each axis, `$gdi_line_map_x/y` computes `ownerOffset + viewportOrigin + round((logical−windowOrigin) * viewportExtent/windowExtent)`, with signed ties toward +infinity. Destination extents are `map(dx+w)−map(dx)` and `map(dy+h)−map(dy)`; source origin is independently mapped. Thus matching original Rs/Rd does not imply matching storage coordinates. Window DCs may share their top-level owner's surface: `$gdi_surface_descriptor` derives client/window-to-owner offsets, whereas selected bitmap DCs resolve their bitmap storage. Missing child `_backCanvas` alone is not a failure predicate.

`$gdi_raster_bitblt` requires valid descriptors and positive device extents. It clips destination bounds while retaining source alignment, checks source bounds, and applies the destination clip/system region through its row/fast paths. Fully clipped or update-locked work can return success without writing pixels. Indexed data may require palette conversion; matching source/destination raw byte values is not a general RGB-copy test.

The next ordinary emulator publication boundary is **inside the BitBlt handler, before API return**: successful raster result → `$gdi_geometry_present` → `$gdi_write_surface_upload(desc.surfaceId,rect)` → host `gdi_surface_upload`. That host resolves the presentation, bounds the rectangle, attaches its target HWND surface, increments version/write sequence, marks dirty/pending upload; it may return 0 for missing presentation/attachment. The BitBlt handler does not turn the discarded upload return into its BOOL. A successful BitBlt therefore proves neither upload nor visible composition. Later renderer attachment, lazy canvas flush, ancestor visibility, own/shared surface selection, clipping and stacking still matter (`attachWindowSurface`, `_childSurfacesForComposite`, `_compositeChildSurfaces`, `_repaintOnce`). Ordinary original opening also proceeds to ShowWindow via `0x4cff78 → 0x4025e0 → 0x55bf3a`; it does not prove that the copied surface was presented. No forced repaint is proposed.

`current-layouts.json` records the existing on-disk compiler facts identity/artifact hash and selected `GdiDcState` (96 bytes) and `GdiBitmap` (48 bytes) declarations. DC bitmap/window-binding offsets are +84/+92; bitmap width/height/bpp/flags/bits/stride are +8/+12/+16/+20/+24/+28. No WASM table base is embedded in this note or its probe specification. Existing facts are not asserted to compile today's dirty shared sources; any future runtime must use its own verified module/facts pair and corresponding source layouts.

## One minimal future observation (not executed)

Use **one separately authorized fresh original unchanged city-opening route**, the retained `input.txt` through batch 3862, stopping at 3930 without its historical Escape. Preserve the existing batch/thread/clock/original-patch-disabled recipe, source lease/build provenance requirements and finite closure discipline. A concrete bound is CLI 350 s/10000 batches, autoquit 340 s, controller 350 s, native 380 s/cleanup 390 s, sequential ACK deadline 30 s, maximum advance 100 batches. Arm only while frozen at 3700; enable through 3930, then pause and close ordinarily. If any bound fails, close and retain UNKNOWN without retry or input changes.

1. Rehash the exact original and route. Require loader original/loaded EXE bases both `0x400000`; resolve `exe+0x55c741`, `exe+0x55c782`, `exe+0x55c7ad`, `exe+0x55c7b3`, `exe+0x56055f`, `exe+0x560564`, getters `exe+0x40c580`/`exe+0x55b3f0`, object `exe+0x61e2f8`, IAT `exe+0x644720`. Read and compare **all 23 `byte-checks.json` spans** through the current guest mapping before arming. On mismatch/relocation, stop this specification rather than guessing. Read loaded IAT pointer and mapped metadata, check its API ID 12 and canonical BitBlt identity using current thunk layout/facts. Do not compare the rewritten IAT value to its original import-name RVA.
2. Launch with existing `--quiet-api --trace-api=BitBlt --trace-api-paused --trace-stack=BitBlt:6 --value-probe`. Turn tracing on with the supported `{action:"trace-api",on:true}` command at the frozen pre-opening boundary; keep dedup/count-only modes off. Main API headers synchronously capture all nine typed args, ESP and caller return. For an eligible hit require `ret=0x55c7b3` and the copy stack (`0x560564`, full/partial caller and inner/outer redraw chain), then retain its immediately associated main `log_api_exit` BOOL. Do not filter by historical HDC numbers. API tracing is available; it simply was not armed in the retained observation.
3. Use only two value probes, at **existing block entries** `0x55c782` (branch target / RealizePalette return) and `0x55c7b3` (return / guard merge). The call instruction `0x55c7ad` is interior to the push block, so is not a supported independent count/probe point. `controls.json` supplies the exact parser-checked specification, resolving its two address prefixes with `va('exe+...')` before `valueProbe.arm`. Its joined tuple is:

```text
[ebp+4] | [[ebp]-8] | [ebp+8] | [ebp+0x1c] |
[[ebp+8]+4] | [[ebp+0x1c]+4] | [[ebp+0x1c]+8] |
[ebp+0xc] | [ebp+0x10] | [ebp+0x14] | [ebp+0x18] |
[ebp+0x20] | [ebp+0x24] | [[[ebp]-8]+0x40] | [[[ebp]-8]+0x50]
```

The tuple means helper caller, parent O, S, D, source HDC, destination HWND/HDC, sx/sy/w/h/dx/dy, and O's current S/D fields. At return prepend `eax|`. Interpret `[[ebp]-8]` as O **only** for helper caller `0x560564`; require it equals resolved city O, S matches O+0x40 and D matches O+0x50. These are simultaneous fields within a single histogram key, not ordered per-hit records. Do not pair entry and return histogram bins, sum matching counts into invocation identities, or reinterpret guard-merge EAX as BOOL. Positive eligible API entry/exit is the primary predicate; zero probes are not absence proof.

Coverage limits: this value-probe instance reads **main exports only** and does not inherit probes to cooperative instances. Filtered API tracing also logs cooperative headers with TID/arguments/caller/stack, but `makeWorkerApiLogger` handles `log_i32` diagnostics; the main authoritative `log_api_exit` EAX observer is not installed there as an equivalent per-thread observer. Do not promote a cooperative integer line to an associated final BitBlt BOOL. If the associated copy is only cooperative, report its positive entry and the unqualified return gap; real Workers and child processes are outside this specification. Existing copied-EIP-entry observation captures a specific pointer/string contract, not arbitrary bitmap pairs.

**Associated per-hit source-before/destination-after pixel pairs are unsupported by these selected existing trace-api/value-probe interfaces.** No new instrumentation is invented here. Main arguments and BOOL can settle whether the associated call occurred and what it reported; unordered object-field tuples provide supplementary call-interval facts. Any later frozen DC/bitmap/pixel/renderer reads must be labeled later state, not synchronous copy evidence. Pixel correctness, effective calltime clip/DC storage mapping, upload acceptance and inclusion in the next ordinary composite remain UNKNOWN after this minimal observation unless independently captured by already supported observations. This scope ends at that first copy predicate, without selecting a renderer fix.

Recovery is the recorded Git commit plus relevant binary diff and owned new-file patch, and the original/existing input paths and hashes; no source tree or media copy is retained. Documentation-only publication requires no build. `result.json` is sealed last after publication and artifact hash readbacks, then board RELEASE and stop. No automatic review rejection occurred. Box ID/state/expiry/create/delete time/stop receipt are all null.
