# Public ArcTo direction contract, 2026-12-04

Run: `20261204-refill-0933-gdi-arc-direction-contract`.

No production defect was found. Added `test/test-gdi-arc-direction-render.js`
after checking the existing public state test (`test-gdi-arc-direction.cjs`),
geometry-handler fixture, and path fixture. Those already cover direction state,
a clockwise connector/current position, and recorded path geometry, respectively;
none combines public x86 ArcTo dispatch with pixels distinguishing both sweeps.
No production ownership was claimed or production file changed by this task.

Microsoft's [ArcTo documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-arcto)
defines radial intersections, a connector from the current position, and an
updated current position at the ending intersection. Its counterclockwise
description is the default: [SetArcDirection](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setarcdirection)
explicitly applies the selected direction to ArcTo and returns the previous
direction. [GetArcDirection](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getarcdirection)
reads that state. These official pages were consulted for this fixture; no Wine
reference or Windows capture was used.

The single 24x20 top-down DIB uses an ellipse bounded by (4,3)-(20,15),
current position (2,17), start radial (28,9), and end radial (12,-9).
The projected endpoints are (20,9) and (12,3), deliberately distinct from
each other, the radial arguments, and the previous current position.
Counterclockwise traverses the upper right quadrant; clockwise traverses the
other three. Literal left and bottom midpoint pixels distinguish the sweeps;
an upper-right region contains 9 red pixels counterclockwise and 0 clockwise.
The count 9 is an observation, not an asserted native rasterization oracle.
The fixture checks the connector's initial pixel, absence beyond its projected
start, the public current-position output with guards, and a following LineTo
pixel that consumes the updated endpoint. It also checks red/black-only output,
setter previous values, getter values, stdcall stack/argument guards,
nonvolatile registers, deselection/deletion, DLL unload, guest allocations,
and an empty guest-span cursor. All 45 public calls passed.

The existing public direction test passed all 30 calls. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained baseline
module SHA-256 is
`f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`;
its retained compiler facts agree. The locked build produced the same module.
Foreign GDI modifications, selected-object guards, and ownership were preserved.
The new fixture is independent of those unrelated production changes.

Evidence contains the exact tested module, compiler facts, control artifact and
manifest, logs, finite native-supervisor receipts, relevant binary Git diffs,
and owned new-file patches. An initial run-local supervisor import path typo
failed before any child or emulator was started; its log is retained separately.
All actual supervised scopes exited successfully without tracked leaks. No
game/browser route, worker, benchmark box, Wine reference, or deployment ran.
Box ID, state, expiry, and stop receipt are null. Claims and the board watcher
are released at task closure; result.json is published last.
