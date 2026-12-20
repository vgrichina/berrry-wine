# Spelunky Classic software COPY investigation, 2026-12-20

Bounded investigation of the software stretch hotspot in the
[normal-play report](spelunky-normal-play-20261220.md). Evidence belongs to
`scratch/runs/P1-spelunky-classic-software-copy-20261220/`.
The CPU7992 CopyRecord/Delphi attempt remains closed.

## Source and actual lowering

The fresh source view pins published main
`889a5c32f2d7b54f8948ff533533dab59fe11866`, excluding the 14 foreign P0
worktree proposals through the existing Git source reader. All 163 compiler
inputs match the retained production module
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
Recovery uses the recorded Git input hashes and `tools/build-compile-wat.js`;
the run records the retained module location and verifies its hash.

`lib/gpu-stream-software.js::_copy` waits for native raster work before
lowering RT-to-RT COPY. Its native source format is always 21 (A8R8G8B8),
regardless of the original resource format. Native destination format is
22 only when bit 24 of the COPY filter word requests opaque output;
otherwise it is 21. The low byte selects NONE/POINT/LINEAR. Copies into
texture levels use a separate JavaScript swizzle and never call this export.

`src/09am-d3d-color.wat::d3d9_stretch_pixels`, exported as
`d3d_software_copy_color`, bulk-copies rows only for equal-size 21→21.
Other cases use center sampling and source-rectangle clamping. LINEAR
interpolates four channels with f64 arithmetic and rounds after vertical
interpolation; either format 22 forces the final alpha to 255. A raw bulk
copy cannot replace opaque conversion without preserving that alpha rule.
Any candidate must also preserve the native export's existing overlap
behavior, rather than assuming distinct resource IDs prove disjoint memory.

## Acceptance boundary

The current `scratch/perf-suite/spelunky_classic/recipe.json` is explicitly
`game-preparation`, without an accepted current gameplay WARP. The historical
fold recipe is also preparation-only and does not authorize reopening CPU7992.
No recorder retry, new capture framework, optimization candidate, benchmark
box, or performance-gain claim is authorized by those historical inputs.

Shared-host cadence and debugger observations are diagnostic; final
optimization acceptance would require exact output and genuine fixed-work
gain on quiet V8 and SpiderMonkey.

## Genuine tutorial COPY census

The fresh headful Chrome 151.0.7922.108 scope ran under all three emulator
locks from 16:27:03 to 16:31:19 UTC, after the existing LF2 scope released
them. Admission had 4,651,260 KiB available RAM. Chrome kept its 15,000 ms
startup bound and omitted only `DBUS_SESSION_BUS_ADDRESS` from its child
environment. Default Workers, audio, clock, Auto slice selection and original
game media/settings remained in use. The actual renderer was software
fallback with one tiled raster helper.

Ordinary Enter, Left/Right and Up reached START and the tutorial cave.
Left/Right, Z jumps and X whip inputs were then delivered during play.
The retained gameplay-end screenshot shows the character airborne, displaced
from the entrance; the HUD remains at four hearts, zero bombs, two ropes and
$0. This census concerns this tutorial window, not every Classic scene.

An existing CDP conditional breakpoint at the call to
`d3d_software_copy_color` in the render Worker recorded COPY fields and the
already-lowered native packet without pausing. It changed no renderer,
guest code, pixel, filter or packet field. The recorded breakpoint resolves
to line 762 (zero-based), column 22 of the published software executor.
The bounded run-local observation retained 254 packets out of a capacity of
2,048, without truncation. All 254 had exactly this shape:

| Field | Observed value |
|---|---|
| Source rectangle | `(0,0,640,480)` |
| Destination rectangle | `(0,0,960,720)` |
| Native source/destination format | `21 → 22` |
| Native source/destination pitch | `2560 → 3840` bytes |
| Native filter | `2`, LINEAR |
| Packed stream filter | `0x01000002`, LINEAR plus opaque bit |
| Equal-size native copies | **0 / 254** |

Both stream RT resources report format 15; that stream enum is not the
native D3DFORMAT. The native packet directly establishes the 21→22 lowering.
The worker's observation interval is 151970.33999991417 to
180922.87999987602 ms on its own performance clock. Page and Worker clocks
have different origins and are not directly subtracted.

The input sample's separate page logical-counter window is
203411.41999983788 to 215876.50499987602 ms, count 1392→1447:
55 completed steps / 12.46508500004 s = 4.4123 steps/s. Debugger observation
was enabled and the box was shared. This is diagnostic only; it is not an
A/B, quiet CPU result, or a revision of the earlier unprofiled 5.4505-step/s
sample. The asynchronously polled render counter advances 2793→2900
presents; those boundaries differ. AudioContext was running and advanced
107.0092→119.2461 s, without a physical-speaker claim.

## Decision and exact remaining blocker

An equal-dimension opaque fast path has **no demonstrated call coverage** in
this gameplay window. Extending the current same-size 21→21 bulk path to
21→22 therefore does not address these observed calls. The measured shape is
a genuine 3:2 LINEAR stretch with mandatory opaque alpha.

The scaled opaque case computes an alpha interpolation that is subsequently
overwritten with 255. Avoiding that discarded work is a possible exact local
candidate, but no whole-game gain above 1% has been established. The earlier
22.15% render-Worker sampled residency is neither a whole-process CPU share
nor an Amdahl denominator; main-thread wait residency cannot supply one.
No WAT candidate or regression-test change was made.

Acceptance is blocked by the absence of an accepted current genuine gameplay
software-rendering fixed-work batch containing these native render-Worker
calls. The existing browser scope is not a WARP recorder, and the canonical
Classic suite row remains preparation-only. A synthetic copy microbenchmark,
null-GPU replay, historical fold assay or shared-host cadence would not prove
the required real-game gain. Per the task boundary, this investigation stops
here: it does not add capture machinery or repeat the failed full-memory
recorder routes. Hardware-GPU release testing is a separate open requirement;
it did not prevent this software-path diagnosis.

## Validation and closure

The existing Git source-reader regression passes. Post-run verification
matches all 7,691 pinned source entries against current published main,
124 served files against Git/module hashes, all 163 compiler inputs, and
154 original media files. The 14 foreign tracked WIP diffs remain byte
identical. The run preserves source pins, exact binary diff, native packet
observations, commands, selected named screenshots, analysis and cleanup.

Host Stop released guest memory and instance; native target and supervisor
exit 0 with no leaks, all 32 tracked PIDs are absent, the Chrome profile is
deleted, and the launcher/lock holders are absent. This is host Stop, not an
in-game Quit test. Minimum monitored free disk was 12,190,769,152 bytes.
The optional unpublished `build-info.js` request returned 500 and is retained
in the error list; it did not stop gameplay or packet observation.

Only this note is published. No code change, locked-build claim, candidate
adoption, new capture framework, CPU median, deployment or benchmark box.
Box ID, state, expiry and stop receipt are all null. CPU7992 stays closed.
