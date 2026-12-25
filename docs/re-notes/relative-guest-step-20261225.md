# Relative cursor and DirectInput guest-pixel steps

P2 for UT and Deus Ex: fractional canvas motion could move the Win32 cursor
before DirectInput received a whole guest-pixel count. With a 640×480 guest
displayed at 1280×960, a canvas delta `(1,-1)` moved the cursor from
`(420,290)` to `(420,289)` while both DirectInput axes remained zero.
Negative fractional motion was rounded down during presentation mapping,
whereas DirectInput correctly retained the signed fraction. A lazy physical
viewport or logical-canvas resize could also leave the conversion scale stale
until after that event had already been converted.

`handleRelativeMouseMove` now refreshes lazy presentation first, accumulates
fractions in guest units, and uses the same whole guest-pixel step for both
the virtual cursor and DirectInput. The final presentation round trip uses
the target pixel's center. DirectInput still receives physical motion before
Win32 confinement, and absolute input keeps its existing mapping. Foreground
input ownership and the existing message-dispatch path are retained.

The discovered unit test `test/test-relative-guest-step.js` exercises the real
renderer with mocked guest exports/memory. Its literal coordinate/count/message
oracles cover signed half steps and reversal, switching canvas/count units,
physical viewport changes, logical canvas resize and confinement. It fails on
the published predecessor and passes with the fix. The neighboring relative
autodetection, browser latch, DirectInput reacquisition and CLI stepped-motion
suites pass. The latter two execute guest fixtures; an initial execution lacked
the required supervisor. Their supervised repeat passes with native exit 0,
no tracked leaks, minimum sampled disk 6,076,280,832 B and RAM 4,111,454,208 B.

During the initial unsupervised test window, available RAM fell to
2,975,797,248 B and ROOT's guardian stopped the AoE preparation and UT fixture
models. Their run-level results/final replies were not produced; their work
remains interrupted and unqualified. The later supervised test does not erase
that failure. Fresh workers received separate output directories and tasks.

The pre-existing untracked `test/test-relative-count-transitions.cjs` was read
as a diagnostic and remains byte-identical, unedited and outside this change.
No held emulator/compiler proposal is adopted. The narrow renderer host-file
callback review chains from the current published predecessor and the actual
497-boundary census passes; it makes no general callback-ownership claim.

Evidence is `scratch/runs/P2-ut-relative-guest-step-20261225/`, including the
original failing test, corrected focused tests and process receipts. After the
owner-authorized offload restored headroom, the normal locked full build passed
on 2026-12-25 at 10:01 UTC, with native exit 0, no tracked leaks and no guard
trigger. Minimum sampled disk was 11,143,028,736 B and available RAM was
3,636,727,808 B. The receipt is `full-guarded-owner-offload/check.json`.
The earlier default-text and serial optional-text-free scopes stopped at the
6 GB disk floor; other attempts were refused before launch, including a finite
workspace wait. Those failed/refused scopes remain preserved. The passing
normal build does not adopt any other modified source into this commit.

This is emulated Windows input compatibility work. There is no new real-game,
native pointer-lock delivery, performance or release acceptance. In particular,
this fractional-coordinate defect does not explain the earlier oversized
trusted DOM first-motion event; that native/Chrome handoff cause remains open.
