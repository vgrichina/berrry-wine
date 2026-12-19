# Enigma original Windows first puzzle 9096

**UNREADY for performance measurement.** Original-media puzzle rendering,
marble motion, an opened Oxyd stone and normal guest Quit are proved.
Maintained same-plan snapshot verification passes. No WARP, engine replay,
CPU measurement or benchmark box is claimed.

The [gameplay note](../../../../re-notes/enigma-first-puzzle-9096-20261219.md)
records package recovery, two causal Winsock repairs and reviewed images.
Evidence root: `scratch/runs/enigma-first-puzzle-9096-20261219/`.
Source main `94b63f5921ac490f7d399b9f5b1cab72825930c1` plus the owned
repair yields module
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`.
The final locked Node 24 rebuild on main
`0741dbfc37e332fdcc80d378ee65f4e0efd38866` plus the repair passes and produces
the identical module, compiler facts and map; the intervening commit changes
only Pocket Tanks documentation.

Declared work is **6552..7656**, batch size 20,000, `--branch-clock`, default
service clock (5000 blocks/s), default calendar/audio and 640×480 presentation.
It starts on Tutorial / Oxyd Stones 1 and includes marble movement, opening an
Oxyd stone and the earned pause/resume sequence. `input.json` contains the
complete comma-separated input string through normal menu exit. Preserve the
**same entire string** in snapshot, verifier and WARP commands. Removing prior
inputs or changing future inputs changes saved run-loop state.

Run the original executable with one VFS tree mount, correct CWD and the eight
providers in the note; `route5-args.json` pins the ordinary launch.
`snapshot-command-bounded.json` and `verify-gameplay-command.json` pin the
executed snapshot and verifier arguments, including the identical full plan.
Use the maintained tools only, under a finite native supervisor and weighted
emulator lock. The snapshot is batch 6552, 13,041,044 bytes, SHA-256
`35c8a8923bc45b2a7abebe2686dc3cd60035bce8ed6c8a36e8814f967e942807`.

The recorded verifier PASS covers 25 chunks, complete memory, all 5,154 globals
in each of two instances, all 21 host parts, round trip and 237,767 crossings.
A/C images exactly match the independently earned opened-stone frame. Bounded
reference storage uses the unique raw `puzzle.wasnap` and
`verify-gameplay/A-end.wasnap`; preserve both bases and their referenced outputs.

The exact retained command can be rerun into a **new empty output directory**
after admission. `launch.cjs` uses a different directory for its native receipt
and logs; that directory must not be used as the verifier's output directory.
The command has `--from-snapshot`, `--reuse-from-snapshot`, `--at=6552`,
`--k=1104`, `--reference-snapshots`, `--gzip-reports`, a 2 MiB per-reference cap
and a 1.55 GB minimum-free bound. It does not mask or edit any saved state.

The concrete current constraint is shared disk pressure: the first gameplay
scope's disk guard stopped it at 1,599,590,400 free bytes. Only owned redundant
images and recoverably compressed build evidence were cleaned. Retaining the
unique seed and verifier bases left about 1.568 GB free, about 18 MB above the
conservative live-run guard. WARP recording was not launched with that headroom;
its required size is unknown. No replay-call count, presented-frame count or
engine exactness is invented. Obtain bounded storage headroom before recording.

`suite/enigma/recipe.json` uses the maintained preparation schema. Validate:

```sh
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/enigma/first-puzzle-9096/suite
```

This must report one preparation and zero measurement recipes until the
snapshot/replay and reviewed capture requirements are actually met. Shared-box
functional runs supply no performance or CPU optimization claim.
