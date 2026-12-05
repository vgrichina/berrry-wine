# Quake II authenticated native dependency transfer

Evidence: `scratch/runs/quake2-native-map-transfer-20261205T1558/`.
This is Windows 98 emulator compatibility engineering. The native-entry paths
named in the task were absent at admission; this task creates them.

`tools/quake2-native-entry.cjs` transfers the provenance-authenticated original
source Map into a fresh native-supervised child over a one-shot private fd 3.
The parent pins the envelope digest in the literal child command. The child
checks the digest, reconstructs private Maps, verifies every source/helper pin,
and authenticates the original lock and pngjs archive before reporting READY.
A separate one-shot stdin release permits the original consumer to execute.
The source Maps remain active through admission and READY; pin Maps are copied
at admission so later caller changes cannot bless drift. Missing or changed
bytes refuse before release. No checkout, global source cache, node_modules,
live source, URL import or endpoint supplies source to the child.

The original0532 source recipe is Git
`ab55c712f16488bd5c85878008ab862be8680e86` plus the authenticated runtime dirty
and four lib patches. Thirty-three original files are recovered in memory,
including the original native supervisor, native-proc and child-observation
helpers. The original supervisor's spawn seam installs transfer and lifecycle
observers. Its process-group supervision remains active with finite runtime,
cleanup and independent observer deadlines. The engine is pinned by SHA-256
and Node version. This is a dependency-entry seam with three finite operations,
not an implementation of a full game launch.

Published `a7714a109` computed-import and `6a8128f55` package implementations
are used unchanged from their Git bytes. The child independently checks the
retained manifest digest, all eight computed boundaries, original package-lock
identity, archive SHA-256 and original npm SRI. The original inherited
`WINE_REGION_MAP` remains **UNKNOWN** and loading its region map still refuses.
Neither the child's environment nor an authored absence closes that ambiguity.
Seven original inactive boundaries retain their explicit refusal contracts.

Twelve maintained unit tests and the fourteen existing computed-import checks
pass. Twelve fresh original-source cases include nine actual native children:
original raster PNG encoder/decoder with two authored input pixels, original
media `mod` with an explicitly authored alternate active manifest, original
UNKNOWN region refusal, original inactive media refusal, corrupt transfer,
source drift after READY, source deletion during actual-child setup, running
cancellation and setup failure. Pre-spawn missing/drift and pre-abort checks
also pass. Raster pixels and alternate route selection are test fixtures,
never gameplay or historical environment evidence.

Every final native child has actual close, stdout EOF, stderr EOF, independent
`kill(pid, 0)` ESRCH and `/proc/PID` absence. READY is after authentication;
cancelled, missing, drifted and setup-failed scopes never release the consumer.
The initial development run passed eight child cases; final validation adds
actual-child missing-source setup coverage and immutable admission pins.
All tests use fresh process scopes and no closed helper is executed.

The locked full build passes. Original full-runner dependency/game closure,
optional native packages and gameplay remain unqualified. Perf-suite
T-797f7d86 links only to original0532 Git-plus-patch recovery preparation; CPU
timing and gameplay progress are null/false. Qualified inputs, all OPEN and
UNKNOWN records, SQLite, peer WIP and every part of rejected Quake054201
finalization remain untouched. No game, media/source-tree copies, slots,
workers, boxes, snapshots or WARP are created. Box id/state/expiry/stop receipt
are null. Compact Git and own-file patch recovery are retained in the run.
