# MDK2 software allocation investigation, 2026-12-20

Evidence: `scratch/runs/P1-mdk2-software-allocation-20261220/`.
Guest input and read-only original-code inspection serve Windows 98 emulator
compatibility. The original executable, Lua, configuration and media stay
unchanged.

The retained predecessor is
`scratch/runs/P1-mdk2-tutorial-target-reviewed-20261220/`, published in
`948aafeaed3b9693d70cfea90c0451c0494322d8`. It proves both original shooting
targets' death credits and state 5's grenade instruction, generated nonzero
audio, and ordinary Pause / Quit / Yes returning to the title. It does **not**
prove full-program Quit: the software allocation failure at
2026-12-20T18:13:44.493Z precedes any title ExitProgram input. Its files named
natural-exit and natural-retirement explicitly record forced retirement.
Guest exit 0 and successful host cleanup do not change that verdict. Its
retired endpoint is never contacted by this task.

## Established failure location

The retained actual stack reaches `Device.alloc` in
`lib/d3d9-software-backend.js` from the workspace allocation in
`lib/d3d-raster-tiles.js`'s `flush` (then line 481). That flush is called from
the draw-setup pressure handler (then line 682). It fails the existing
64 MiB software allocation budget. The old log does not contain requested
bytes, charged live bytes, resident levels or the responsible stream sequence.
It therefore cannot distinguish oversized workspace, retained residency or
another accounting defect.

The executor's RELEASE path calls `_dropTextureKeys`, which frees the named
native resident levels and clears the resource's key set. Upload invalidation
also uses that path. The GL producer emits RELEASE when replacing cached
single levels and mip chains. Inspection separately finds final GL storage
retirement going through `gl_sw_tex_release` and `dx_surface_release` without
an obvious corresponding GPS cache retirement. This is a hypothesis to test,
not an established cause of the predecessor's failure. Deleted texture
generations can remain referenced by other contexts or saved attribute
bindings, so deletion alone is not a sufficient final-release condition.

The predecessor's last title read (`76-inspect-title-after-original-quit-read.json`)
was 46.544 seconds before the allocation error. This leaves title idle / attract
reload as another unproved contributor; it does not identify the failing draw.

## Bounded follow-up: controller failure, no causal repair

The one permitted fresh diagnostic original acquired all three slots at
18:37:53.655Z, after the earlier queues. Its canonical compiler and Node reads
were pinned to `948aafeaed3b9693d70cfea90c0451c0494322d8`, excluding the
foreign 14-file patch. This is a launch-revision investigation, not acceptance
of later laptop Braid changes. Exact source-read hashes and the later Git
delta are retained in the run.

The diagnostic served-source hook kept the guard, sizes, releases and game
settings unchanged, adding failure-time allocation/stream/tile inventory.
The run entered original New Game / Medium, skipped the comic/cinematic
segments with balanced Escape, selected original Pause / Continue and moved
forward. Named screenshot `22-walk-to-shooting.png` still shows the movement
instruction. The worker then incorrectly invoked `target-read.js` before the
shooting targets existed. Its strict `not gob userdata` assertion closed the
controller at 18:42:13.074Z. This is a worker/controller error, **not** a new
allocation-budget failure, target damage, tutorial advance or normal Quit.
No renderer inventory at the budget guard was obtained. Requested bytes,
charged live bytes and the responsible original stream sequence remain unknown.
The failed scope was never contacted again and no second original was started.

The exact UUID / command / named-PNG SHA-256 ACK gate produced 22 matched
receipts; the failing target read has no ACK and remains pending evidence.
Missing, stale and wrong-command rejection preflights passed. Chrome's
15-second bounds and the 7.5-second evaluate bound were preserved, with only
the Chrome child's DBUS session variable omitted. On this exception path the
controller did not persist its served-file manifest or Chrome EOF receipt;
compiler/Node read hashes must not be relabeled as served-file verification.

## Exploratory lifetime probe

Under the same locks, the run-local `probe-lifetime.cjs` exercised real GL
entry points, the WAT GPS producer and native software Executor: upload one
32-by-32 RGBA texture, draw/swap, delete its name and swap again. Both before
and after deletion, the Executor held `gps/5/1/0/0`, 4,096 resident bytes, and
271,392 total native bytes. The stream had zero RELEASE records. Its proposed
zero-residency assertion failed (native exit 1), retained in `probe.log`.
This establishes post-delete cache retention in that reduction. It does not
prove an unbounded leak, erroneous byte charge, or the cause of the original
MDK2 budget failure. Cache replacement already has a RELEASE path. The probe
stays uncommitted in evidence; it is not a maintained regression or a passing
before/after test. Saved attribute/context lifetime behavior was not tested.

No production file was claimed or edited, no speculative fix was committed,
and no full-build, fixed-budget, performance or full-program Quit pass is
claimed. The task ends with the allocation cause unresolved.

The failed browser/native scope exited 1 with no supervisor process leaks;
its temporary profile was removed. Its last live sample still had a guest
Worker and 512 MiB memory, forced flag false. Guest/render retirement,
post-close memory release and Chrome native EOF were not observed; host
process cleanup is separate from those unproved guest outcomes. The lifetime
probe also exited 1 with no process leaks. All tracked PIDs are checked absent
in `cleanup.json`. All three slots were released at 18:43:25.974Z. No worker or
Boat box was created; box ID, state, expiry and stop receipt are all null.
