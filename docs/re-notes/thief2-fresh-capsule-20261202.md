# Thief II fresh original mission capsule, 2026-12-02

Tasks `T-3446ed2f` and `T-797f7d86`; evidence:
`scratch/runs/20261202-thief2-fresh-capsule/`. This is a private compatibility
fixture. Input operates the guest game inside the emulator. No public deployment,
Wine reference, guest patch, historical module/snapshot execution, worker or
benchmark box was used.

The installed fixture needed no fetch. The recovery test passed all 41 files,
including the reconstructed installer configuration; all 40 registered media
entries were inventoried. Original EXE SHA-256 remains
`5e5f831ba549081c35e592afaa540f336f76c828a996b4fcb74edef46beba942`.
Media was not changed.

Fresh compilation checked all 152 compiler inputs before, at actual reads and
after compilation, alongside the compiler/provenance reads. The full flock build
passed. Canonical module SHA-256 is
`091963331eb8f475446a94044ab5cde7241216f220c6b6b7cc73e498d3339bf9`;
the fresh named sibling is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
The actual snapshot/recording twin is
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
The initial Git commit, binary source diff, untracked source recovery patches,
phase-specific host pins and actual runtime read/module receipts are retained.
This describes the shared checkout with recorded WIP, not a clean-tree build.

The ordinary New Game / Normal / The Unwelcome Guest / gear / Play Mission route
used the documented clicks at batches 400, 800, 1400 and 3400. Fresh world,
walk, right turn and crouch captures were personally inspected. These used
100,000-block batches, explicit 200 ms/batch, entropy 3446, cooperative threads
and software 640×480 rendering. S was held at 4100..4200, Right at 4300..4330,
and F at 4430..4455. The walk crosses the starting ledge into the opening; the
turn faces the adjacent wall and the crouch lowers the viewpoint against it.

One ordinary Water Arrow attempt selected VK52 at 4560..4570 and held/released
the normal left button at 4620..4700. Selected/held/released captures at
4610/4660/4780 all show ammo 10. Selection is established; firing, a torch effect,
loot, opening a door and mission completion are not. This does not identify a
specific emulator input defect, so no input or game repair was made.

Fresh `verify3` S/A/C/R passed 4800..4850: all 512 MB hash
`ae305966:4a41c43d`, 1,628,808 guest crossings and their digest, all 19 host parts,
equal endpoint pixels, and all 22 non-META snapshot chunks. Independent raw
observations matched all 4,322 base mutable globals plus the synthetic depth
global of each of the three actual instances at both endpoints. Future ordinary
input is S at 4800..4820 and Left at 4825..4840, while crouched. The round-trip
snapshot was subsequently losslessly gzipped with decompression/SHA verification;
the producer snapshot remains raw.

Two earlier scopes remain excluded. Initial A earned a snapshot and ended
normally, but C refused a changed `test/run.js` pin before any guest launch after
the producer reader hold had been released. A subsequent author configuration
supplied a base `--snapshot-load` that took precedence over the verifier's C/R
paths. Its maintained PASS was rejected by an additional direct non-META check
(`HOST/run-loop` differed). Neither result is used as the final S/A/C/R proof.
The clean `verify3` boot removed that argument. Excluded snapshots were compressed
losslessly with original hashes and recovery instructions preserved.

The current native producer recorded the tiny 4800..4802 calibration with END.
Strict FULL replay passed every crossing/count, all 512 MB and all 4,323 mutable
globals of all three instances at both endpoints. A changed global word was
explicitly rejected. This calibration contains 400 actual guest milliseconds,
zero presentation events and three MARKs. No settings, loose comparison,
promotion or flush was used. The raw original endpoint receipts include native
memory hashes and all global values; the closed calibration was losslessly gzipped.

The full 4800..4850 collection used the same policy: all 1,484 conservative seed
chunks (97,255,424 bytes), derived from fresh nonzero memory, live host guest
allocations and named input regions; future allocations followed both mapping
endpoints. Every impure import and the existing pure-import probes retained full
scans, including full file-read synchronization. No synchronization policy was
changed during collection. Diagnostic parsing of its flushed prefix showed
MARK 4808, 10,022 address-map exports, 5,011 allocations and thousands of software
render exports. These are partial-log diagnostics, not fixed-work qualification
or performance measurements.

The independent disk guard stopped the scope at 16:25:50Z after observing
1,685,250,048 free bytes, below its 1.7 GB reserve. Observed free space remained
above the required 1.5 GB floor. The supervisor recorded controller SIGTERM,
then SIGTERM/SIGKILL cleanup of the remaining guest and no leaks. The original
96,468,992-byte WARP has only a starting boundary and no END; the maintained
grammar audit refuses it as `crossbuild: truncated WARP payload`. Its exact bytes
were losslessly compressed with original/decompressed hashes retained. This is
an incomplete collection stopped by resource protection, not an emulator crash.
No second full attempt, smaller window or weakened check was substituted.

The precise remaining prerequisite is sufficient shared disk headroom to finish
the conservative 50-batch collection, followed by complete END, strict FULL,
both actual guest-clock/presentation boundaries and maintained loader admission.
The owned suite subdirectory is explicitly excluded preparation; the existing
root recipe and queue place were preserved. No qualified ten-second capsule or
quiet queue entry is claimed. No CPU timing, logical-frame/FPS estimate, audio,
browser/mobile or mission-completion qualification was added. All owned native
scopes and helpers were closed; box ID, state, expiry and stop receipt are null.
