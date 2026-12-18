# Settlers III original demo, worker 8440

UNREADY for gameplay, an owned action, normal Quit, gameplay WASNAP/WARP and restore proof. The generic EXE KERNEL32 import-identity repair has an authored baseline FAIL/fixed PASS and original progress, followed by a concrete decoder blocker.

The [investigation](../../../../re-notes/settlers3-copy-source-8440-20261218.md) identifies an address-identity mismatch that selects decompression of already-valid code. After repair, the original follows the other branch, preserves its handler and reaches ordinary decompression/import resolution. It then rejects `64 67 8f 06 00 00` (address16 POP FS:[0]) while decoding the block at `0x7b570c`. An authored literal reproduces that refusal; the equivalent address32 FS POP executes. No next repair or additional original is claimed.

Recover from the unchanged 81 source files (57,854,015 bytes), retained original ZIP and `source-assets.json`, Git, and the retained module/map/facts and run-local scripts in `scratch/runs/settlers3-copy-source-8440-20261218/`. Ordinary SETUP → default destination → FileConverter → s3Demo; normal Auto/clocks/quality. Three scopes closed under the coordinator's explicit revised cap: failed observer startup, corrected narrow baseline, tested repair postfix. No new media copy or source-tree snapshot.

Preparation: `scratch/perf-suite/settlers3-copy-source-8440/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-copy-source-8440`. Zero runnable entries, one UNREADY preparation; no performance measurement or external box. Box ID/state/expiry/stop receipt are null.
