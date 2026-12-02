# Pharaoh original demo: fresh clean recording, 2026-12-02

Tasks T-5289186c / T-797f7d86. Evidence is retained in
`scratch/runs/20261202-pharaoh-clean-record/`.

This task tests compatibility and performance recording for the Windows 98
WebAssembly emulator. Input controls operate only the original guest demo.
Historical notes supplied text route instructions only. Withdrawn modules,
snapshots and WARP capsules were never executed or requalified. No Wine,
Python, workers, benchmark boxes or public deployment were used.

The original media were checked in place before any fetch: all 304 manifest
entries match their retained text inventory's sizes and SHA-256 hashes.
The manifest is `8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`;
`PharaohDemo.exe` is 1,589,248 bytes, SHA-256
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.
No media were fetched, copied or patched.

A fresh compile from current shared main admitted all 152 compiler inputs
against before, actual-read and after hashes. The named module is
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
its snapshot twin is
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Compiler fingerprint:
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
Actual and committed DirectX source both match
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The locked full build passes and reproduces the fresh unnamed artifact exactly.
The retained Git anchor, binary patches, facts and read journals disclose the
shared tree's foreign changes; these were preserved.

The compiler supplies complete unique identities for 18,092 functions and
6,110 globals; the snapshot twin appends one function and mutable global.
The twin has 4,323 mutable globals per instance. Final recorder source
`c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`
was published in `0ca142f05` and released before this task's new read pins.
The recorder regression's eight checks and the source-only guest-clock checks
pass. No emulator or recorder fix is claimed at preparation.

The original was driven from boot through Play Demo, Predynastic Period,
the default name and Nubt briefing. I personally inspected the selected
screenshots. A player-directed road drag persisted after mouse-up and cost
52 deben (13,500 → 13,448). Housing placement cost another 120 (13,328).
Occupied huts, arriving people, population 0 → 6 → 11 and January → February
3500 BC establish visible simulation response. Some plots were reported too
far from the road; those are not claimed as occupied. No well, water supply,
house evolution, mission completion, audio, browser or touch claim is made.

Fresh S is batch 8873; the uninterrupted original also saved its endpoint
at 8923. Fresh A/C verification agrees on full memory
`05590a2f:dbc4d822`, 17,269 crossings, crossing digest
`da172cef:8281ee42`, all 19 host parts and byte-identical end PNGs.
S/A/R agree on every non-META snapshot chunk. A separate restored endpoint
E agrees with the uninterrupted endpoint on every non-META chunk, including
all four instances' 4,322 production mutable globals. The snapshot twin's
additional run-depth observer starts at zero; it is not part of the production
GLOB arrays. Recorder validation must separately check all 4,323 globals.

The uninterrupted live canvas and the restored endpoint's saved presenter
canvas agree on all 1,920,000 RGBA bytes. CLI `--png` instead decodes the
RGB565 surface using left shifts, while the live presenter scales to the full
0–255 range. That exact conversion accounts for every changed channel;
the two capture paths' PNG files are not byte-identical. This distinction is
retained in `verify/pixel-sources.json`; no maintained rendering fix is claimed.

Initial task-helper failures are preserved: a separately registered EXE was
missing from the first runtime guard's manifest-only inventory (exit 86,
zero instances/endpoints); a copied adapter had a foreign filename before
guest creation; a save was incorrectly requested at the CLI verifier's stop
batch (exit 3); and the driver then inspected the earlier scope's receipt
after a successful fresh A run. Each failed scope was closed. New scopes
used corrected helpers; retired endpoints were never contacted. A complete
GLOB-array length assertion was corrected from 4,323 to the actual 4,322
serialized production globals, preserving the extra observer distinction.

All compiler reads closed before another owner edited `src/12-wsprintf.wat`.
The module remains bound to compile anchor
`fd70ceb20e33a2b8773d162941e884c09c7566d4` plus `source.patch`, not later
source. Phase-specific Git patches and actual-read journals distinguish
post-compile source changes from runtime drift. `source-recovery.json`
documents recovery without retaining a source-tree or media archive.

The final recorder's two-batch calibration passes strict FULL replay: complete
END, all memory, every crossing and all 4,323 mutable globals on each of four
instances at both actual MARK boundaries. It covers 400 guest milliseconds
and correctly counts zero presentation events. The guest exited zero; its
parent helper exited one solely because it incorrectly required a positive
presentation count even for this tiny calibration. The unchanged WARP was
then verified in a fresh strict scope; that bookkeeping failure is retained.
The full window must still count positive actual presentations. Replayer
timing is disabled, with no loose mismatches, settings, promotions or flush.

The full window passes: MARK 8873 → 8923, 50 batches, 352 `run` calls,
10,000 actual guest milliseconds and **21 actual presentations**. The
all-instance counter ledger is main 2507 → 2528; T1/T2/T3 remain zero.
The presentation getter was independently decoded to global 3998 and checked
against S and the actual original boundary observations. MARKs are batch
boundaries, not frames; logical game frames remain unknown.

The complete WARP has 51 MARKs, 21,315 export and 17,051 import crossings,
four instances, balanced calls, END and no trailing data. Strict FULL replay
agrees on all memory (`05590a2f:dbc4d822`, also matching the ordinary restore
endpoint), every crossing and all 4,323 globals per instance at both actual
boundaries. It uses no loose mismatches, replay settings, promotions or flush.
Record and strict scopes close zero with no leaked processes; actual-read
and media after-checks have zero drift. Three unrelated pin changes, including
the released perf loader and task-only helpers, are disclosed separately.
The full recording's exit PNG is one later batch and is not END-pixel evidence;
aligned ordinary/A/C/E evidence supplies that proof.

The immutable capsule is
`scratch/perf-suite/pharaoh_demo/clean-record-20261202/`. Its canonical
`recipe.json` SHA-256 is
`61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2`.
Both `scratch/perf-suite/pharaoh_demo/quiet-batch-queue.json` and the run's
`quiet-batch-queue.json` queue this capture for a later decent quiet batch.
The published maintained loader's `loadRecipe` and `projectCapture` pass;
`loader-read-pins.json` binds its before/actual-executed/after bytes separately
from the earlier compile anchor. Capsule files are read-only and hash-pinned.
The historical recipe remains excluded text; none of its inputs was executed.

No maintained emulator or recorder change was needed or claimed. The recorder
and source-clock focused checks and locked full build pass. CPU is unmeasured:
no benchmark box was created, so box ID, state, expiry, creation/deletion times
and stop receipt are all null. This qualifies the retained guest route and
correctness capsule only; it does not promote browser performance, audio,
full-game compatibility or release readiness. All owned runtime scopes and
endpoints are closed before final evidence sealing and ownership release.
