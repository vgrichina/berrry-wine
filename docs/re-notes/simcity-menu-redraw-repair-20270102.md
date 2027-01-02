# SimCity: bounded JS menu reuse candidate rejected

**SOURCE REPAIR NOT QUALIFIED. No affected original allocated.** Evidence:
`scratch/runs/P2-simcity-menu-redraw-repair-20270102T1430/`.
Guest input and state inspection serve emulator compatibility, not real input
capture. No game, save, music or device change was made.

The retained [serial diagnostic](simcity-onebatch-responsiveness-20270102.md)
attributes 404 complete-memory searches to one menu paint, alongside 452 in
its completed outer `run`. The [configured-four attempt](simcity-four-scanner-busy-20270102.md)
remains CLOSED FAIL at ctl192/ACK8032; actual worker rows and joins remain
unproved. Neither historical endpoint was contacted again.

The new fixture loads an authored PE into the canonical module and uses real
public USER/GDI APIs, the WAT painter, RasterCanvas and snapshot host parts.
On unchanged source, a second unchanged composite executes two bar painters,
one per window. This establishes redundant rendering. WAT surface sizing and
host-rectangle-before-CONTROL_GEOM ordering were read only; the genuine
one-pixel-border requirement is preserved.

The attempted JS repair compared exact compact WAT menu bytes, current window
geometry, guest owner and canonical canvas identity. It reused a completed
closed bar until explicit frame invalidation or intersecting surface damage;
client-only damage did not invalidate the bar. Open menus and MDICLIENT frames
retained the existing painter. A derived WeakMap was excluded from snapshots
and cleared on restore, including rollback. Lazy flushes were not guest damage.

Initial focused tail/compat tests and existing open-check tail/compat,
missing-mirror, borderless-click and refusal-allowlist controls passed. The new
fixture covered changed text/pixels, two mutations in one batch, menu state,
open/hover/close, client damage versus window-DC overdraw, resize, explicit
reentrant invalidation, failed paint, guest-owner replacement, actual snapshot
parts, retired numeric HWND validation and conservative MDI handling. It was
discovered in the unit tier. These initial passes are **insufficient**.

The stronger required control reenters real GetWindowDC/PatBlt/ReleaseDC from
the paint callback after native menu painting. It demonstrably changes bar
pixels. The following composite executes **zero painters where one is owed**.
Reentry uses an authored synchronous host seam; this is a rendering-contract
counterexample, not an observed SimCity callback.
`reentrant-damage-counterexample.log` retains the failure. The candidate's
`state.painting` guard incorrectly classified all in-flight damage as its own.
Explicit frame-invalidation reentry alone did not reveal this defect.

The unresolved technical boundary is precise: existing surface damage
notifications identify the surface and rectangle but carry no producer or
invocation identity distinguishing the painter's writes from nested guest
writes. Ignoring both is unsound; preserving both as damage prevents this
attempted completed-paint reuse. Extra label, geometry or batch keys do not
resolve that ambiguity. This candidate cannot establish the required
reentrant rendering contract. This is not a claim that every possible JS
repair is impossible; no other causal repair was qualified in this task.

All three owned runtime edits and the unready tracked fixture were withdrawn.
Exact Git provenance, the rejected runtime diff and the complete new-file test
patch remain in the run directory. No speculative code was committed. The
candidate's build stopped at callback-census for unreviewed owned host-file
changes; it has **no FULL PASS**. After withdrawing them, absolute Node24.18.1
normal `flock /tmp/wine-build.lock bash tools/build.sh` passes. Production
runtime source and both shipped module bytes are unchanged.

Cave/LF2 actual native exit0/null/no-termination/no-leak joins and absent tracked
PIDs were checked before runtime edits or FULL. No fresh SimCity original,
recording, replay or finish was allocated because the repair failed its
correctness prerequisite. Actual scanner workers/joins, END, strict endpoint
replay, ordinary Exit, finish and window denominators are **UNRUN/null for this
task**. No recorder policy, pure/range/synchronization rule, timeout or snapshot
refusal changed. The prepared scanner4 caller was never launched.

No CPU/FPS or verified optimization claim is made. V8/SpiderMonkey native
disassembly was not captured; there is no interpreter/JIT/module variant.
All 43 authorized nonmusic assets and Music=No remain unchanged; ordinary sound
quality independently remains OPEN pending owner real-Windows reference8317.
No worker, agent or box was created; all box fields are null. Foreign staged
Simdead50 and current Cave/LF2 publications are preserved.
