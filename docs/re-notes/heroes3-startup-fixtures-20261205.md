# Heroes III original desktop startup fixtures

Windows 98 emulator compatibility preparation only. Run
`heroes3-original-fixture-diagnosis-20261205T1756` recovered all 266 original
host pins from the manifest and ordered patches linked by
`scratch/runs/heroes3-manifest-finish-20261205T1612/RECOVERY.md`. The original
Node20, module0408 and save044349 identities remain mandatory. Perf-suite
`T-797f7d86-2926-4c12-9343-2d1e89762b43` is recipe linkage only; CPU is null.

The inert CLI fixture uses the unchanged original desktop module and its
original dependency closure, supplied in memory. Positive fixtures establish
an authenticated authority/client handshake, snapshot roundtrip, close and a
bounded output write. Negative fixtures cover stale endpoints, duplicate
clients/authorities, malformed Worker options/buffer/entry, output overflow
and reuse, cancellation, and the original dependency-probe listen fence.
Long Unix socket paths fail before spawning. Other fixtures cover pinned
descriptor reads/drift, missing imports/packages, finite timeout, setup
failure, pre-abort and single-use lifecycle.

Failure diagnostics now survive fixture cleanup through
`error.fixtureDiagnostics`. The first fresh development failure was a test
assertion that wrongly required a clean writer after intentional cancellation;
its retained receipt proves close, both EOFs and process absence. A second
development attempt reached the socket-length preflight with the long evidence
root. The completed suite uses a short disk-backed temporary root and retains
27 passing real-child cases. The earlier 1740 missing-stdout cause remains
UNKNOWN; fresh fixture failures do not establish its cause.

No original game CLI, guest memory, game input, snapshot, WARP, emulator slot or
box was allocated. Guest startup, save consumption and gameplay remain OPEN.
Historical qualified/OPEN/UNKNOWN/rejected scopes and peer edits are preserved.

Fresh completion: `heroes3-original-startup-completion-20261205T175023`
recovered and authenticated all 266 original sources and revalidated all 27
real-child cases. The fixture now checks supplied source digests before spawn
and returns successful stream/terminal diagnostics as well as failure evidence
before cleanup. Diagnostic collection preserves readable logs even if another
read or PID check fails. Runtime success requires close, both EOFs, completed
writer EOFs and PID identity absence.

Two additional negative checks establish source drift refusal before spawn and
diagnostics retention after an intentional synthetic desktop failure. Every
fresh fixture child has real close, both EOFs and independent PID absence.
The run retains its native supervisor receipts and original identity checks;
the locked build and publication receipts are recorded there. No game startup,
save consumption or performance claim follows from these startup fixtures.
The original1612 recovery recipe and T-797f7d86 linkage remain unchanged, and
the peer `heroes3-demo.md` diff is preserved.
