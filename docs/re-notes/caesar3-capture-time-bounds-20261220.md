# Caesar III: finite production capture limits, 2026-12-20

Run: `scratch/runs/P2-caesar3-capture-time-bounds-20261220T2309/`.
This P2 change supports the already-public P1 Caesar III performance entry.

The prior full-state original reached batch 4333 of the required 4300–4500
window before its explicit 300-second limit. A fresh request for a finite
40-minute original and independent recording then failed before guest admission:
`perf-production-runner.cjs` capped both ordinary requests at 15 minutes.
Those failed runs remain failed; their logs establish no completed entry.

The runner now accepts explicitly requested DirectDraw, D3D and OpenGL display
measurement capture and independent recording limits up to 2,400,000 ms.
Positive safe-integer limits and a finite outer CLI bound remain mandatory.
Legacy GDI/unspecified presentation retain their 900,000 ms ceiling, since that
path also uses the capture limit for native replay. The existing continuation
original ceiling is unchanged. An omitted recording limit still inherits `timeoutMs`; this
change does not introduce a new default or modify timer cancellation.

This changes harness wall-time admission only. The workload, guest clock,
memory size, canonical host schema, original-observer authority, independent
recording identity, END, crossing checks and measurement gates are unchanged.
It supplies no performance improvement or CPU measurement.

The new unit-discovered configuration test fails on the previous runner and
passes after the change. It admits the 40-minute original and matching record,
retains existing shorter requests and legacy ceilings, and rejects invalid/excessive values,
excessive outer bounds, clock/capture substitutions and record-config drift.
It starts no guest or timer and waits no simulated capture interval. Existing
observer-cost, observer-metadata, 110 original-observer controls and 39 service
clock controls pass under Node 24 with native supervision.

The first locked build rejected large configuration literals in the new test
as apparent test execution timeouts. Named configuration-duration constants
clarified their role; the timeout checker itself and runner test budgets were
not changed. That failed build remains in the run directory.

The final ordinary locked build passed: native exit 0, no leaks, all 56 tracked
PIDs absent. Its outer command returned 143 after the native result was written;
the cause is unknown, and no outer-wrapper pass is claimed. Final focused tests
also pass after the presentation-specific compatibility check was added.
Publication and process receipts are recorded in the run result.
Actual current-game capture, independent recording, exact native replay and
perf-suite measurement remain separate unproved requirements. No game was run,
no quiet benchmark box was created and no release checkbox was completed here.
