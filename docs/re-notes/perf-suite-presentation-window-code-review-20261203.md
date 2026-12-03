# Presentation window code review, 2026-12-03

One CPU-light source review; no game, browser, WebAssembly execution, replay,
profiling, benchmark host, API, credentials, download or worker. Evidence:
`scratch/runs/20261203-perf-suite-presentation-window-code-review/`.
No concrete producer or arithmetic defect was demonstrated. No production or
tracked test changes; no full build was needed for this documentation commit.
The legacy canonical evidence contract has the precise assurance gap below.

## Window and denominator

- `test/run.js:8845` invokes `replayRecorder.mark` before desktop/message
  servicing. `tools/wasm-replay/record.js:556` takes SNAP, writes the first
  MARK, then invokes the original boundary observer; at the ending loop top
  it writes MARK, observes, then finishes. Guest work is from the start loop
  top up to the end loop top, excluding that end batch's guest servicing.
  Boundary getter crossings themselves are recorded at both endpoints.
- Original `guestClock.publish()` and `presentFramesSnapshot()` use the
  same batch clock in virtual mode (`lib/guest-clock.js:60`). Duration is the
  difference in original guest **milliseconds**, not batch count times a
  nominal step, guest tick getter reads, replay elapsed time or CPU time.
  Recipe eligibility requires 8,000–12,000 guest ms and positive presentations.
- `lib/present-frame-audit.js:32` reads unsigned per-instance frame-end
  counters. Missing getters omit a row; they do not prove zero. The CLI's
  main/live-thread map alone is insufficient for retired instances.
  `tools/perf-suite.js:360` decodes the getter's actual global and matches
  unsigned raw endpoints for **every** recorded instance against the compact
  producer ledger and snapshot META identities. Retired cooperative instances
  contribute even without live getter calls. Live getter histories must be
  exactly the two endpoints. This producer refuses instances created after SNAP.
- That stronger path checks original CLI clocks/rows, raw SNAP globals,
  complete typed WARP/END, all-instance observations and their pinned receipts.
  Its outer projection checks the clock subtraction and sum of instance deltas.
  Zero-contribution instances are valid; missing raw rows or a decreasing
  counter are refused. Crossing `0x7fffffff` to `0x80000000` is valid unsigned
  progress. A reset or unsigned rollover that decreases the endpoint is
  refused, not repaired with modular arithmetic. Endpoint subtraction cannot
  establish hidden full counter cycles or reset-and-regrowth; no such behavior
  was demonstrated. The explicit frame reset export is a test seam, not an
  ordinary runner operation.
- Canonical GDI-only evidence uses the changed-display-publication ledger,
  requires zero DirectX boundary counters and no mixed publications, and audits
  the ledger (`tools/perf-suite.js:497`). Raw uploads, unchanged publications,
  WARP marks and run calls are not that denominator. WARP does not rerasterize
  host display pixels or prove logical game frames.

## Precise assurance gap

The legacy **canonical DirectX** `replayWindow`/`replaySegments` path does not
reconstruct raw all-instance presentation endpoints or subtract original clock
boundaries. `loadRecipe` requires hash-pinned logs, reviewed gameplay assertions
and identical recipe/evidence work; `projectCapture` then trusts those work
assertions for the denominator. The stronger alternate `window-*` path above
is not automatically applied to canonical evidence. GDI has its separate audit.

The retained tiny control calls the actual `loadRecipe` then `projectCapture`:
an authored canonical fixture with an assertion-only log and no boundaries is
accepted; changing both work declarations from 300 presentations/10,000 ms to
17/8,000 is also accepted. This demonstrates the review dependency, **not** an
incorrect count in any real capture or permission to manufacture frame evidence.
The maintained producer-schema test explicitly accepts a minimal canonical
projection. A blanket new raw-proof requirement would change that compatibility
contract; no speculative migration or validation weakening was made here.
Consequently canonical admission alone does not establish exact-window counts:
the original reviewed per-instance ledger and clock evidence remain necessary.

## Consequences for FPS

`tools/bench-box.js:589` reports the owner-requested diagnostic:

`(presents / (guestMs / 1000)) * (guestMs / medianPureMs)`
`= presents * 1000 / medianPureMs`.

The cancellation is correct even for a non-10-second window. A bad guest
duration distorts original presentations/guest-second and replay speed in
opposite directions; it still invalidates fixed-window provenance and CPU per
guest-second. A missing cooperative contribution directly underestimates the
ceiling; multiplying a count by an erroneous factor scales the ceiling by that
factor. Marks are loop boundaries (normally end−start+1), never presentations.
No reported arithmetic substitutes marks or run calls for presentations.

`fpsCeiling`/`legacyPurePresentationFpsCeiling` use the median positive pure
run-export time minus host imports and exclude startup/restore/compilation.
Incomplete repetitions or missing/zero/nonfinite pure samples yield null.
These are replay compute ceilings for the reviewed scene, not observed browser
FPS, logical game-frame rates or steady gameplay guarantees. Browser rendering,
host work, scheduling and display pacing remain outside that estimate.
Whole-process CPU normalization and `cpuPresentationFpsCeiling` use their
separate CPU denominator; neither is the pure replay ceiling or browser FPS.

## Verification

`check.cjs` runs the maintained compact producer fixture and its negative
controls, then adds a retired cooperative positive delta, unsigned sign-bit
crossing, decreasing-endpoint refusal, duration/zero eligibility, canonical
assertion-only admission, median/units/null checks and the maintained recorder
mark body with a JS event sink. The tiny WAT fixture is compiled to bytes only;
WebAssembly construction/execution is guarded to throw. No retained run is a
tracked-test dependency. With 11 presentations, 9,825 guest ms and median pure
9 ms, the actual bench path returns 1,222.222… presentations/s, independently of
the three fixture marks and two run calls.

Two task-harness setup failures are retained: a missing outer fixture variable,
then an aliased-count triple decrement. Both were corrected in the task-owned
harness; the final checks pass. No production failure or performance result is
inferred from either. Source hashes, exact Git identity/diff, authored note patch
and final check output are retained; `result.json` is written last.
No benchmark box was created: ID/state/expiry/create/delete/stop receipt are null.
