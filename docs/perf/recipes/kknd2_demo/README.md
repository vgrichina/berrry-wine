# KKnD2: canonical 8032 gameplay recipe

The primary recipe resolves under `scratch/perf-suite/kknd2_demo/`.
It is a fresh canonical-source gameplay recording from Git
`b22598955f0ff3d171f1abd98084a10fc9f2b2d9`, with no source patch or foreign WIP.
Its SHA-256 is `66fc8f4c3aec6f8543c49e83171a5ba2cb775a4c3ac44a68210401357981a3dc`.
The authentic 7952 mission/input route and all 19 unchanged installed media
files were used once to earn a fresh compatible save. Later runs resume that
earned save. Selected infantry visibly obeyed an ordinary move command;
hostile damage remains unproven.

The 172 WAT/compiler inputs were also compared byte for byte with main
`bd7ca9da0c95d447154daf16b2a616b2affe54ff` during capture and were identical.
The runtime remains pinned to the original source commit above; later host/tool
changes were excluded and the capture revision was never relabeled.

The genuinely named base module is `abad298db70337d2a5f8d6fd7e4289831cedcb6c2f78bd6d62fe4c23afb9ce30` (7,002 globals,
5,150 mutable). Its exact compiler facts and Git/compiler input closure were
retained before another build. Maintained snapshot preparation adds only its
depth cell: 7,003 raw globals / 5,151 mutable globals. The prepared module is
`e523a3d22ee7e6356f37936c6d7a0701e298223c8968d9e0bf9847e7bd8b2e72`. Ordinary META binds the original named base; no
historical META or bytes were changed.

The earned active save at 90251 passed full maintained A/C/R: all 512 MiB,
all saved mutable globals, all 21 Host parts, continuation/import digest,
roundtrip bytes and PNG. The authentic contiguous WARP is 90251..90282,
31 run calls, 31,000,000 guest blocks,
21,480 guest API calls, 104 actual presentations
and 6,200,000 branch-clock virtual milliseconds.
Every import/export crossing was recorded without scan ranges or pure-export
exemptions. Exact replay proves every 512 MiB byte and all 7,003 raw globals;
all original START/MARK/END Host JSON/blob bytes and four scanner joins are
authenticated. Native scopes exit zero and actual Worker joins are retained.

## Lossless recovery

Use Node 24.18.1 with maintained snapshot/page-delta and
WARP gzip readers. `recovery.json` pins the recipe, all canonical corpus
artifacts, exact module/compiler facts, media identities and quiet receipts.
The compressed WARP and its transport remain in the task's capture directory;
the single materialized RAW is shared by hard links. No raw or media copies
were added. Snapshot storage-envelope hashes differ intentionally from their
original encoded hashes, recorded in recovery metadata. Retain the existing
7952 dictionary and all payload dependencies; it was a compression dictionary
only and was never imported as canonical guest state.

Git is the source archive. The task retains exact owned helper patches and
source-view pins, rather than a source-tree snapshot. Rebuild with the retained
compiler options and pinned Git source helper; compare the named module and
decoded facts hashes before using either. Use `perf-suite.js::loadRecipe`
and `projectCapture` on the scratch root for metadata admission.

## Quiet fixed-work CPU

Complete two-game batch, five fresh native processes per game/engine (20 total),
on `bx_cgbymd92`. CPU is wait4 user+system for the whole engine process,
including startup, compilation, restore and verification. Every KKnD2 repetition
also verifies all mutable globals and both full-memory endpoints.

| Game | Engine | Repetitions | Median CPU ms | CPU ms/presentation |
| --- | --- | ---: | ---: | ---: |
| kknd2_demo | v8 | 5 | 1734.948 | 16.682 |
| kknd2_demo | sm | 5 | 2069.668 | 19.901 |
| total_annihilation_demo | v8 | 5 | 1490.415 | 3.212 |
| total_annihilation_demo | sm | 5 | 1499.065 | 3.231 |

CPU model, core count, engine ELF/version/hash, module hashes and every sample
remain in the quiet receipts. The box is archived; its verified stop
receipt is retained, expiry `2026-12-18T14:50:53.665Z`, deletion time
`null`. Unique evidence was retrieved before stopping; the
independent finite watchdog also closed. These are fixed-work CPU baselines,
with no optimization gain or achieved gameplay FPS claim. Gate policy is unchanged.

## Preserved historical entry

`historical-8008.recipe.json`, `historical-8008.README.md` and
`historical-8008.recovery.json` preserve the prior tracked metadata exactly.
The original scratch recipe bytes are now
`scratch/perf-suite/kknd2_demo/historical-8008.recipe.json`; all other old
artifact paths and every byte remain unchanged. Apply that explicit recipe-path
relocation when checking the historical recovery inventory. Its F9B0 base has
7,009 globals / 5,157 mutable globals, unlike this canonical source. Its original
wrapper exit 1 stays failed and its separate read-only 8008 qualification stays
historical. The maintained importer/cross-build refusal documented in
[8024](../../../re-notes/kknd2-uopgate-8024-20261218.md) remains correct.

See [8032](../../../re-notes/kknd2-canonical-corpus-8032-20261218.md) for the
current run and [8008](../../../re-notes/kknd2-active-corpus-8008-20261218.md)
for the preserved historical recording.

## 2026-12-19 recorded-module rerun

Five exact repetitions per native engine now also have explicit USER CPU
baselines: V8 1604.125 ms and SpiderMonkey 1919.137 ms. These repeat the
recorded module, not current main. See the [dated evidence and scope](../../../re-notes/rts-recorded-user-cpu-baselines-20261219.md).
