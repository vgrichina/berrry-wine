# Original S75301 configuration, verified offline

Windows 98 emulator compatibility evidence:
`scratch/runs/bg2-saved-config-reconstruction-20261205T1806/`.
No game instance, route, new snapshot, WARP, media or box was created.

`tools/bg2-saved-config.cjs` constructs six explicit original autosave mounts;
it never discovers additional files or mounts a later quicksave. Pass absolute
`autosaveDirectory`, `wasm` and `snapshot` paths to `construct`. The original
paths are recorded in the run's `exact-args.json`; `prove.cjs` reproduces the
offline check without executing a historical launcher. `verify` accepts the
authenticated historical snapshot session implementation and checks both its
`runFingerprint(args)` and the original module hash against actual META.
The focused test uses synthetic paths and data, independently of retained runs.

The published `122bc38235363d23ab3a87a12cd79b08f0cbfd2b`
`tools/bg2-runtime-startup.cjs` source-transfer loader authenticated 166 source
rows (148 unique) recovered from `8aff1f1989565463523338519e5c84c39e7676e8`
plus the original 0427 patches. Its recovered snapshot session proves the
constructed fingerprint exactly equals actual S75301 META. The 1246 recipe
fails this same check because it adds eight quicksave mounts. This establishes
a historical task recipe defect, without establishing an emulator or source
transfer defect. The new maintained constructor prevents that accidental
directory/mount expansion; the historical recipe remains evidence, unchanged.

Actual original module SHA-256:
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Actual S75301 snapshot SHA-256:
`9fea6df80ae52cf263abdc60ad56194482542301b7fd88d3a9013d75b9aedb9f`.
The recovered session's `prepareBytes` produces 2693277 bytes with SHA-256
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`;
`WebAssembly.compile` accepts those exact bytes without instantiation.
This establishes the snapshot twin's input identity rather than inferring it
from the base module. All six autosave and eight quicksave pins match the
prepared receipt. The quicksave files are preserved on disk.

Metadata inspection verifies META's digest and framing through EOF; whole-file
SHA-256 authenticates the retained snapshot. Full restore, host-part digests,
scene and further party progress remain untested. All synchronous Git helper
children closed, with exit status and `/proc` absence recorded in the proof.
Historical1322 exit/EOF remain UNKNOWN. Rejected BG0416 EVERY part, including
`/tmp/bg2-0416-reading.txt`, was untouched. Qualified/OPEN/UNKNOWN/rejected
scopes and peer WIP retain their prior status.

T-797f7d86 original recipes remain linked and hash-checked: top-level recipe,
clean-current immutable recipe, party-progress nested recipe and quiet queue
under `scratch/perf-suite/baldurs_gate2_demo/`. No CPU measurement is claimed.
Box ID/state/expiry/stop receipt are null. Tests, locked build and publication
status are recorded in the run's final `result.json`.
