# DrawEdge BF_ADJUST shared RECT investigation, 2026-12-04

Run: `scratch/runs/20261204-refill-1239-drawedge-adjustrect/`.

Stopped at a resource prerequisite before authoring a fixture or executing any
emulator, build, or focused test. `/home` available space was initially
6,491,451,392 bytes and later 6,396,911,616 bytes, below the required
6,442,450,944-byte (6 GiB) floor. Shared activity changed free space; no foreign
files were removed. No defect is claimed. Production remained read-only.

Inspected DrawEdge, DrawFrameControl, adjustment, and related tests first:

- `test/test-wat-gdi-shapes.js` asserts EDGE_RAISED (5), BF_RECT|BF_ADJUST
  (0x200f), and `[1,1,7,6] -> [3,3,5,4]` through the raster helper.
- `test/test-wat-gdi-geometry-handlers.js` checks the handler route and
  `[1,1,10,8] -> [3,3,8,6]`.
- `test/test-drawedge-rect-span.cjs` uses public guest calls, linear controls,
  separately backed VirtualAlloc pages and literal inset coordinates. Its
  128-case browser/pixel route exceeds this task's requested narrow fixture.
  It does not allocate the output RECT with HeapCreate(HEAP_SHARED).
- `test/test-drawframecontrol-checkbox.js` and
  `test/test-drawframecontrol-radio.js` check public DrawFrameControl and its
  DrawEdge fallback; those checks do not establish an allocated HEAP_SHARED
  BF_ADJUST output contract.
- `test/test-adjustwindowrect-shared-output.js` supplies a related public
  compiled-x86 call/ABI/allocation-guard pattern for another API.
- `test/test-system-metrics.js` asserts SM_CXEDGE/SM_CYEDGE = 2. This and the
  existing inset tests are project expectations, not new Windows evidence.

No equivalent actual allocated HEAP_SHARED DrawEdge output fixture was found
in the inspected tests. None of these tests was executed in this task.

`$handle_DrawEdge` in `src/09a-handlers1-user.wat` already uses guest_span_in
for the RECT and guest_span_writeback for BF_ADJUST, otherwise span_release.
It advances ESP by 20 bytes (return address plus four stdcall arguments).
`$gdi_draw_edge_desc` in `src/10g-gdi-raster.wat` counts the outer and inner
layers and adjusts the selected sides. This is static inspection only, not
proof of correct runtime translation or ABI preservation. DrawFrameControl
has distinct checkbox/radio routes and an existing raised-edge fallback;
this task makes no change to any of them or to pixel rendering.

[Microsoft's DrawEdge documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-drawedge)
defines EDGE_RAISED as raised outer plus raised inner borders, BF_RECT as the
entire border, and BF_ADJUST as shrinking the RECT to exclude drawn edges.
It does not explicitly establish a numeric two-pixel Win98 inset in a normal
memory DC. Do not present the project's existing literals as independently
measured native behavior. A resumed task must establish the independent inset
prerequisite before using that literal as its semantic oracle; if native
behavior remains ambiguous, obtain an owner-provided real Windows VM run.
No Wine reference was used.

The requested `test/test-drawedge-adjustrect-output.js` was not created.
There was no function ownership claim, source edit, runtime, emulator slot,
media/module copy, worker, benchmark box, deployment, or automatic rejection.
The mandatory locked build and focused/original tests were not attempted after
the prerequisite failure. Only this independent investigation note is eligible
for commit; foreign WIP remains untouched. Evidence records source diffs,
hashes of inspected files, an observed (untested) module identity, the note
patch, publication result, and explicit limits. All box fields are null.
